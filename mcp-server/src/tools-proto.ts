/**
 * 工具类型定义
 *
 * 职责：定义 Aseprite 工具的通用类型和常量
 * 可被多个具体工具实现复用
 */

import { z } from "zod";
import { AsepriteRequest, AsepriteResponse } from "./protocol.js";

// ── MCP 结果类型 ──

/**
 * MCP CallToolResult 内容格式
 * 所有工具响应映射的目标类型
 */
export interface McpResult {
  [x: string]: unknown;
  content: Array<{ type: "text"; text: string }>;
  isError?: boolean;
}

// ── 通用类型 ──

/**
 * RGBA 颜色定义
 * 对应 Aseprite Color 构造参数
 */
export interface ColorDef {
  r: number;  // 0-255
  g: number;  // 0-255
  b: number;  // 0-255
  a?: number; // 0-255，默认 255
}

/**
 * 2D 坐标点
 * 对应 Aseprite Point 构造参数
 */
export interface Point {
  x: number;
  y: number;
}

// ── 墨水模式类型 ──

/**
 * 墨水模式类型
 * 对应 Ink 类型: 0, 1, 2, 3, 4
 */
export type InkType = "simple" | "alpha_compositing" | "copy_color" | "lock_alpha" | "shading";

/**
 * 墨水模式白名单
 */
export const INK_MODES: readonly InkType[] = [
  "simple",
  "alpha_compositing",
  "copy_color",
  "lock_alpha",
  "shading",
] as const;

// ── 通用验证工具 ──

/**
 * 通用有效值验证函数
 * 用于验证值是否在允许的白名单内
 * 
 * @param value 待验证的值
 * @param allowed 允许的值数组（readonly 数组）
 * @returns 是否为有效值（类型守卫）
 * 
 * @example
 * const MODES = ["a", "b", "c"] as const;
 * if (isValidValue(value, MODES)) { ... }
 */
export function isValidValue<T extends string>(
  value: unknown,
  allowed: readonly T[]
): value is T {
  return typeof value === "string" && allowed.includes(value as T);
}

// ── 工具名称白名单 ──

/**
 * 支持的 Aseprite 工具 ID 列表
 * 用于 TS 层前置校验和 MCP schema 枚举
 * 
 * 来源: api/app.md
 */
export const SUPPORTED_TOOLS = [
  // 绘图工具
  "pencil",
  "eraser",
  "paint_bucket",
  "line",
  "rectangle",
  "filled_rectangle",
  "ellipse",
  "filled_ellipse",
  "contour",
  "polygon",
  "blur",
  "jumble",
  "spray",
  // 选择工具
  "rectangular_marquee",
  "elliptical_marquee",
  "lasso",
  "polygonal_lasso",
  "magic_wand",
  // 辅助工具
  "eyedropper",
  "zoom",
  "hand",
  "move",
  "slice",
  "gradient",
  "curve",
] as const;

export type SupportedTool = (typeof SUPPORTED_TOOLS)[number];

/**
 * 检查工具 ID 是否有效
 * @deprecated 使用 isValidValue(p.tool, SUPPORTED_TOOLS) 替代
 */
export function isValidTool(tool: string): tool is SupportedTool {
  return SUPPORTED_TOOLS.includes(tool as SupportedTool);
}

// ── 通用工具注册接口 ──

/**
 * Aseprite 工具注册配置
 * 用于统一注册连接到 Aseprite 的 MCP 工具
 * 
 * @typeParam TParams - 验证后的参数类型
 */
export interface ToolRegistration<TParams> {
  /** 工具名称（MCP 工具 ID） */
  name: string;
  /** 工具描述（显示给 AI Client） */
  description: string;
  /**
   * 输入 Schema — Zod raw shape（ZodRawShapeCompat），
   * 例如 { name: z.string(), age: z.number().optional() }。
   * MCP SDK 会将其转为 z.object() 进行验证与 JSON Schema 生成。
   */
  inputSchema: Record<string, z.ZodTypeAny>;
  /** 参数验证函数 */
  validateParams: (params: unknown) => {
    valid: boolean;
    params?: TParams;
    error?: string;
  };
  /**
   * 构造 Aseprite 请求
   * 支持同步和异步两种模式（异步用于 URL 下载等场景）
   */
  buildRequest: (requestId: string, params: TParams, traceId?: string) => AsepriteRequest | Promise<AsepriteRequest>;
  /** 将 Aseprite 响应映射为 MCP 结果 */
  mapResponse: (response: AsepriteResponse) => McpResult;
}

// ── 通用工具处理器工厂 ──

// 延迟导入 WebSocketBridge 以避免循环依赖（实际使用时再 require）
import type { WebSocketBridge } from "./ws-bridge.js";

/**
 * 创建 Aseprite 工具处理器（通用工厂函数）
 * 
 * 封装了所有 Aseprite 工具的通用调用流程：
 * 1. 参数验证 → 2. 连接检查 → 3. 生成 IDs → 4. 构造请求 → 5. 发送 → 6. 记录 trace_id → 7. 映射响应
 * 
 * @param bridge WebSocket 桥接实例
 * @param tool 工具注册配置
 * @returns MCP 工具处理函数，可直接传给 server.registerTool()
 * 
 * @example
 * server.registerTool(
 *   tool.name,
 *   { description: tool.description, inputSchema: tool.inputSchema },
 *   createAsepriteToolHandler(bridge, tool)
 * );
 */
export function createAsepriteToolHandler<TParams>(
  bridge: WebSocketBridge,
  tool: ToolRegistration<TParams>
): (rawParams: unknown) => Promise<McpResult> {
  return async (rawParams: unknown) => {
    // 1. 参数验证
    const validation = tool.validateParams(rawParams);
    if (!validation.valid) {
      return {
        content: [
          {
            type: "text" as const,
            text: `Parameter validation failed: ${validation.error}`,
          },
        ],
        isError: true,
      };
    }

    // 2. 检查 Aseprite 连接状态
    if (!bridge.isConnected()) {
      return {
        content: [
          {
            type: "text" as const,
            text: "Aseprite is not connected. Please ensure the Aseprite MCP extension is installed and running.",
          },
        ],
        isError: true,
      };
    }

    // 3. 生成 requestId 和 traceId
    const requestId = crypto.randomUUID();
    const traceId = crypto.randomUUID();

    // 4. 构造请求（支持异步，如 URL 下载）
    const request = await tool.buildRequest(requestId, validation.params!, traceId);
    console.log(`[mcp-server] [${traceId.substring(0, 8)}] Sending ${tool.name} request`);

    // 5. 发送请求
    const response = await bridge.send(request);

    // 6. 记录 trace_id 用于跨端排查
    if (response.trace_id) {
      console.log(`[mcp-server] [${response.trace_id.substring(0, 8)}] Received response with status: ${response.status}`);
    }

    // 7. 映射响应为 MCP 格式
    return tool.mapResponse(response);
  };
}

// ── create_sprite 参数定义 ──

/**
 * create_sprite 命令参数
 * 
 * 对应 Aseprite API: app.command.NewFile(options)
 * 文档: https://github.com/aseprite/api/blob/main/api/command/NewFile.md
 */
export interface CreateSpriteParams {
  /** 宽度（像素），范围 1-8192 */
  width: number;
  /** 高度（像素），范围 1-8192 */
  height: number;
  /** 色彩模式，默认 RGB */
  colorMode?: "RGB" | "INDEXED" | "GRAYSCALE";
  /** 
   * Sprite 名称（可选）
   * 如果提供，将使用静默模式创建（不弹对话框），并设置文件名
   * 如果未提供，将弹出 Aseprite 的 New File 对话框等待用户确认
   */
  name?: string;
}

// ── use_tool 参数定义 ──

/**
 * use_tool 命令参数
 * 
 * 对应 Aseprite API: app.useTool(options)
 * 文档: https://github.com/aseprite/api/blob/main/api/app.md#appusetool
 */
export interface UseToolParams {
  /** 
   * 工具 ID 字符串
   * 默认取当前 app.tool
   */
  tool?: SupportedTool;
  
  /**
   * 绘图轨迹点数组，必填
   * 模拟鼠标/画笔移动轨迹
   */
  points: Point[];
  
  /**
   * 前景色，默认取 app.fgColor
   */
  color?: ColorDef;
  
  /**
   * 背景色，默认取 app.bgColor
   */
  bgColor?: ColorDef;
  
  /**
   * 笔刷类型或大小
   * 可以是笔刷名称字符串或笔刷大小数字
   */
  brush?: string | number;
  
  /**
   * 不透明度，0-255，默认 255
   */
  opacity?: number;
  
  /**
   * 容差值，0-255，默认 0
   * 主要用于 magic_wand 等选择工具
   */
  tolerance?: number;
  
  /**
   * 是否连续选择，默认 true
   * 用于 magic_wand 等工具
   */
  contiguous?: boolean;
  
  /**
   * 墨水模式
   * 可选值: "simple", "alpha_compositing", "copy_color", "lock_alpha", "shading"
   */
  ink?: InkType;
}
