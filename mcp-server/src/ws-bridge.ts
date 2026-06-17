/**
 * WebSocket 桥接层
 *
 * 职责：
 * - 启动 ws.Server，监听可配置端口（默认 9876）
 * - 管理 Aseprite WebSocket 连接生命周期
 * - 维护请求-响应对应表（Map<request_id, PendingRequest>）
 * - 心跳检测（ping/pong）
 * - 所有错误通过 Promise resolve 传播（不抛出异常）
 */

import { EventEmitter } from "events";
import { WebSocketServer, WebSocket } from "ws";
import {
  AsepriteRequest,
  AsepriteResponse,
  ErrorCodes,
} from "./protocol.js";

/** 等待中的请求 */
interface PendingRequest {
  /** 解析 Promise，传递 AsepriteResponse */
  resolve: (response: AsepriteResponse) => void;
  /** 超时定时器 */
  timer: NodeJS.Timeout;
}

/** WebSocket 桥接配置选项 */
export interface WebSocketBridgeOptions {
  /** 监听端口，默认 9876 */
  port?: number;
  /** 单个请求超时（毫秒），默认 30000 */
  requestTimeoutMs?: number;
  /** 心跳检测间隔（毫秒），默认 30000 */
  heartbeatIntervalMs?: number;
}

/**
 * WebSocket 桥接类
 *
 * 封装 ws.Server，提供与 Aseprite 的双工通信能力。
 * 对外暴露 send() 方法，内部完成请求 ID 匹配、超时控制、心跳保活。
 *
 * @emits connection  Aseprite 连接成功
 * @emits disconnect  Aseprite 断开连接
 */
export class WebSocketBridge extends EventEmitter {
  private wss: WebSocketServer | null = null;
  private ws: WebSocket | null = null; // 当前活跃的 Aseprite 连接（v0.1 仅支持单连接）
  private pendingRequests = new Map<string, PendingRequest>();
  private heartbeatTimer: NodeJS.Timeout | null = null;

  private readonly port: number;
  private readonly requestTimeoutMs: number;
  private readonly heartbeatIntervalMs: number;

  constructor(options: WebSocketBridgeOptions = {}) {
    super();
    this.port = options.port ?? 9876;
    this.requestTimeoutMs = options.requestTimeoutMs ?? 30000;
    this.heartbeatIntervalMs = options.heartbeatIntervalMs ?? 30000;
  }

  // ── 生命周期 ──

  /**
   * 启动 WebSocket Server，开始监听端口
   */
  start(): Promise<void> {
    return new Promise((resolve, reject) => {
      if (this.wss) {
        resolve();
        return;
      }

      this.wss = new WebSocketServer({ port: this.port });

      this.wss.on("error", (err) => {
        console.error("[ws-bridge] Server error:", err);
        reject(err);
      });

      this.wss.on("listening", () => {
        console.log(
          `[ws-bridge] WebSocket server listening on ws://127.0.0.1:${this.port}`
        );
        this.setupHeartbeat();
        resolve();
      });

      this.wss.on("connection", (ws, req) => {
        // v0.1 仅支持单连接：如有旧连接，强制断开
        if (this.ws && this.ws !== ws && this.ws.readyState === WebSocket.OPEN) {
          console.log("[ws-bridge] New connection detected, terminating old connection");
          this.terminateConnection(this.ws);
        }

        this.ws = ws;
        console.log(
          `[ws-bridge] Aseprite connected from ${req.socket.remoteAddress}:${req.socket.remotePort}`
        );
        this.emit("connection");

        // 标记连接存活
        (ws as any).isAlive = true;

        ws.on("pong", () => {
          (ws as any).isAlive = true;
        });

        ws.on("message", (data) => {
          this.handleMessage(data);
        });

        ws.on("close", (code, reason) => {
          console.log(
            `[ws-bridge] Aseprite disconnected (code=${code}, reason=${reason.toString()})`
          );
          if (this.ws === ws) {
            this.onConnectionClose();
          }
        });

        ws.on("error", (err) => {
          console.error("[ws-bridge] WebSocket error:", err);
          if (this.ws === ws) {
            this.onConnectionClose();
          }
        });
      });
    });
  }

  /**
   * 关闭 WebSocket Server，清理所有资源
   */
  async stop(): Promise<void> {
    console.log("[ws-bridge] Shutting down...");

    // 拒绝所有待处理请求
    this.rejectAllPending({
      status: "failed",
      error: {
        code: ErrorCodes.NOT_CONNECTED,
        message: "Server is shutting down",
        type: "transient",
        retryable: true,
      },
    });

    // 终止当前连接
    if (this.ws) {
      this.terminateConnection(this.ws);
      this.ws = null;
    }

    // 停止心跳
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }

    // 关闭 server
    if (this.wss) {
      await new Promise<void>((resolve) => {
        this.wss!.close(() => {
          console.log("[ws-bridge] Server closed");
          resolve();
        });
      });
      this.wss = null;
    }
  }

  // ── 发送请求 ──

  /**
   * 向 Aseprite 发送请求并等待响应
   *
   * 如果 Aseprite 未连接，立即返回 NOT_CONNECTED 响应（不进入 pending）。
   * 如果发送成功，注册到 pending Map，等待响应或超时。
   *
   * @param request AsepriteRequest
   * @returns 总是 resolve AsepriteResponse（绝不 reject Promise）
   */
  send(request: AsepriteRequest): Promise<AsepriteResponse> {
    return new Promise((resolve) => {
      // 记录 trace_id 用于链路追踪
      const traceId = request.trace_id;
      const tracePrefix = traceId ? `[${traceId.substring(0, 8)}] ` : "";

      // 检查连接状态
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
        console.warn(`[ws-bridge] ${tracePrefix}Aseprite not connected, returning error`);
        resolve({
          request_id: request.request_id,
          trace_id: traceId,
          status: "failed",
          error: {
            code: ErrorCodes.NOT_CONNECTED,
            message: "Aseprite is not connected",
            type: "transient",
            retryable: true,
          },
        });
        return;
      }

      // 设置请求超时定时器
      const timer = setTimeout(() => {
        this.pendingRequests.delete(request.request_id);
        console.warn(`[ws-bridge] ${tracePrefix}Request timed out after ${this.requestTimeoutMs}ms`);
        resolve({
          request_id: request.request_id,
          trace_id: traceId,
          status: "failed",
          error: {
            code: ErrorCodes.TIMEOUT,
            message: `Request timed out after ${this.requestTimeoutMs}ms`,
            type: "transient",
            retryable: true,
            retry_after_seconds: Math.ceil(this.requestTimeoutMs / 1000),
          },
        });
      }, this.requestTimeoutMs);

      // 注册 pending
      this.pendingRequests.set(request.request_id, { resolve, timer });

      // 发送 JSON
      try {
        const payload = JSON.stringify(request);
        this.ws.send(payload);
      } catch (err) {
        // 发送失败（极少发生，如连接突然断开）
        clearTimeout(timer);
        this.pendingRequests.delete(request.request_id);
        console.error(`[ws-bridge] ${tracePrefix}Failed to send request:`, err);
        resolve({
          request_id: request.request_id,
          trace_id: traceId,
          status: "failed",
          error: {
            code: ErrorCodes.CONNECTION_LOST,
            message: `Failed to send request: ${err}`,
            type: "transient",
            retryable: true,
          },
        });
      }
    });
  }

  /**
   * 检查 Aseprite 是否已连接
   */
  isConnected(): boolean {
    return this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }

  // ── 私有方法 ──

  /** 设置心跳定时器 */
  private setupHeartbeat(): void {
    if (this.heartbeatTimer) return;

    this.heartbeatTimer = setInterval(() => {
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;

      if (!(this.ws as any).isAlive) {
        console.log("[ws-bridge] Heartbeat missed, terminating connection");
        this.ws.terminate();
        return;
      }

      (this.ws as any).isAlive = false;
      this.ws.ping();
    }, this.heartbeatIntervalMs);
  }

  /** 处理 Aseprite 发来的消息 */
  private handleMessage(data: WebSocket.RawData): void {
    let response: AsepriteResponse;

    // JSON 解析
    try {
      response = JSON.parse(data.toString()) as AsepriteResponse;
    } catch (err) {
      console.warn("[ws-bridge] Failed to parse message:", err);
      return;
    }

    // 检查 request_id
    if (!response.request_id) {
      console.warn("[ws-bridge] Message missing request_id:", response);
      return;
    }

    // 记录 trace_id（如果存在）用于链路追踪
    const respTraceId = response.trace_id;
    if (respTraceId) {
      console.log(`[ws-bridge] [${respTraceId.substring(0, 8)}] Received response for ${response.request_id} with status: ${response.status}`);
    }

    // 匹配 pending
    const pending = this.pendingRequests.get(response.request_id);
    if (!pending) {
      console.warn(
        "[ws-bridge] No pending request for id:",
        response.request_id
      );
      return;
    }

    // 清理并返回响应
    clearTimeout(pending.timer);
    this.pendingRequests.delete(response.request_id);
    pending.resolve(response);
  }

  /** 连接断开时的统一清理 */
  private onConnectionClose(): void {
    this.ws = null;
    this.emit("disconnect");

    // 所有 pending 请求标记为连接丢失
    this.rejectAllPending({
      status: "failed",
      error: {
        code: ErrorCodes.CONNECTION_LOST,
        message: "WebSocket connection closed",
        type: "transient",
        retryable: true,
      },
    });
  }

  /** 终止指定 WebSocket 连接 */
  private terminateConnection(ws: WebSocket): void {
    try {
      ws.terminate();
    } catch {
      // ignore
    }
  }

  /** 统一清理所有 pending 请求 */
  private rejectAllPending(partialResponse: Omit<AsepriteResponse, "request_id">): void {
    for (const [id, pending] of this.pendingRequests) {
      clearTimeout(pending.timer);
      pending.resolve({
        request_id: id,
        ...partialResponse,
      } as AsepriteResponse);
    }
    this.pendingRequests.clear();
  }
}
