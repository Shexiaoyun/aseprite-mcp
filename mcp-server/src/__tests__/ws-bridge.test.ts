/**
 * WebSocket 桥接集成测试
 */

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { WebSocketBridge } from "../ws-bridge.js";
import WebSocket from "ws";

describe("WebSocketBridge", () => {
  let bridge: WebSocketBridge;
  const TEST_PORT = 19876; // 使用非标准端口避免冲突

  beforeEach(async () => {
    bridge = new WebSocketBridge({ port: TEST_PORT });
    await bridge.start();
  });

  afterEach(async () => {
    await bridge.stop();
  });

  describe("服务器启动/停止", () => {
    it("应该成功启动并监听端口", () => {
      expect(bridge).toBeDefined();
    });

    it("isConnected 在未连接时返回 false", () => {
      expect(bridge.isConnected()).toBe(false);
    });
  });

  describe("连接管理", () => {
    it("应该在 WebSocket 连接时触发 connection 事件", async () => {
      let connected = false;
      bridge.on("connection", () => {
        connected = true;
      });

      // 创建测试客户端
      const client = new WebSocket(`ws://127.0.0.1:${TEST_PORT}`);
      await new Promise<void>((resolve, reject) => {
        client.on("open", resolve);
        client.on("error", reject);
        setTimeout(() => reject(new Error("Timeout")), 1000);
      });

      // 给事件处理一点时间
      await new Promise((resolve) => setTimeout(resolve, 50));

      expect(connected).toBe(true);
      expect(bridge.isConnected()).toBe(true);

      client.close();
    });

    it("应该在断开时触发 disconnect 事件", async () => {
      let disconnected = false;
      bridge.on("disconnect", () => {
        disconnected = true;
      });

      // 连接然后断开
      const client = new WebSocket(`ws://127.0.0.1:${TEST_PORT}`);
      await new Promise<void>((resolve) => {
        client.on("open", resolve);
      });

      client.close();

      // 等待断开事件
      await new Promise((resolve) => setTimeout(resolve, 50));

      expect(disconnected).toBe(true);
      expect(bridge.isConnected()).toBe(false);
    });
  });

  describe("请求-响应", () => {
    it("应该在未连接时返回 NOT_CONNECTED", async () => {
      const request = {
        request_id: "test-1",
        command: "use_tool",
        params: { points: [{ x: 0, y: 0 }] },
      };

      const response = await bridge.send(request);
      expect(response.status).toBe("failed");
      expect(response.error?.code).toBe("NOT_CONNECTED");
    });
  });
});
