/**
 * Aseprite MCP Server - 消息协议定义
 * 
 * 职责：定义 MCP Server 与 Aseprite 扩展之间的通用通信协议
 * 遵循三态响应模型: completed / failed / rejected
 * 
 * 注意：工具特定的类型定义在 tools.ts 中
 */

// ── MCP → Aseprite 请求 ──

/**
 * 发送到 Aseprite 的请求消息
 * MCP Server 生成 request_id，Aseprite 回显以配对响应
 */
export interface AsepriteRequest {
  /** 请求唯一标识符，使用 crypto.randomUUID() 生成 */
  request_id: string;
  /** 可选，链路追踪 ID，由 MCP Server 生成用于日志关联 */
  trace_id?: string;
  /** 命令名称，如 "use_tool" */
  command: string;
  /** 命令参数 */
  params: Record<string, unknown>;
}

// ── Aseprite → MCP 响应（三态模型）──

/**
 * 响应状态类型
 * - completed: 命令被 Aseprite 执行完毕（业务结果见 result）
 * - failed: 执行中发生系统错误（崩溃、Lua 异常）
 * - rejected: 请求被拒绝（命令不存在、参数校验失败）——从未执行
 */
export type AsepriteStatus = "completed" | "failed" | "rejected";

/**
 * 错误类型，决定重试策略
 * - transient: 临时错误，可以重试
 * - permanent: 永久错误，重试无效
 */
export type ErrorType = "transient" | "permanent";

/**
 * 业务成功结果
 */
export interface AsepriteSuccessResult {
  success: true;
  /** 业务成功时的数据 */
  data?: unknown;
}

/**
 * 业务失败结果
 */
export interface AsepriteBusinessError {
  success: false;
  /** 业务失败时的语义化错误 */
  business_error: {
    /** 错误代码，如 "NO_SPRITE" */
    code: string;
    /** 错误描述 */
    message: string;
  };
}

/**
 * 系统/请求错误
 */
export interface AsepriteError {
  /** 错误代码，如 "TIMEOUT", "INVALID_COMMAND", "NO_SPRITE" */
  code: string;
  /** 错误描述 */
  message: string;
  /** 错误类型，决定重试策略 */
  type: ErrorType;
  /** 是否可重试 */
  retryable: boolean;
  /** 建议重试等待时间（秒） */
  retry_after_seconds?: number;
}

/**
 * Aseprite 返回的响应消息
 */
export interface AsepriteResponse {
  /** 回显请求 ID，用于匹配 pending Promise */
  request_id: string;
  /** 可选，Aseprite 内部追踪 ID（日志关联） */
  trace_id?: string;
  /** 响应状态 */
  status: AsepriteStatus;
  /** 
   * status = "completed" 时填充
   * v0.1 简化：只包含 success 标志，不包含复杂的 business_error
   */
  result?: AsepriteSuccessResult;
  /** 
   * status = "failed" 或 "rejected" 时填充
   */
  error?: AsepriteError;
}

// ── 错误代码常量 ──

export const ErrorCodes = {
  // 连接层错误
  NOT_CONNECTED: "NOT_CONNECTED",
  TIMEOUT: "TIMEOUT",
  CONNECTION_LOST: "CONNECTION_LOST",
  
  // 协议层错误
  INVALID_JSON: "INVALID_JSON",
  INVALID_REQUEST: "INVALID_REQUEST",
  UNKNOWN_COMMAND: "UNKNOWN_COMMAND",
  
  // Lua 层错误
  LUA_ERROR: "LUA_ERROR",
  
  // 业务层错误
  NO_SPRITE: "NO_SPRITE",
  NO_SPRITES: "NO_SPRITES",
  NO_IMAGE: "NO_IMAGE",
  SPRITE_NOT_FOUND: "SPRITE_NOT_FOUND",
  FOCUS_FAILED: "FOCUS_FAILED",
  FILL_FAILED: "FILL_FAILED",
  PIXEL_EDIT_ERROR: "PIXEL_EDIT_ERROR",
  FLIP_FAILED: "FLIP_FAILED",
  REPLACE_COLOR_FAILED: "REPLACE_COLOR_FAILED",
  FILTER_FAILED: "FILTER_FAILED",
  ROTATE_FAILED: "ROTATE_FAILED",
  OUTLINE_FAILED: "OUTLINE_FAILED",
  SELECTION_FAILED: "SELECTION_FAILED",
  LAYER_MANAGE_FAILED: "LAYER_MANAGE_FAILED",
  FRAME_MANAGE_FAILED: "FRAME_MANAGE_FAILED",
  EXPORT_FAILED: "EXPORT_FAILED",
  READ_PIXELS_FAILED: "READ_PIXELS_FAILED",
  FILE_NOT_FOUND: "FILE_NOT_FOUND",
  OPEN_FAILED: "OPEN_FAILED",
  TOOL_EXECUTION_ERROR: "TOOL_EXECUTION_ERROR",
  INVALID_TOOL: "INVALID_TOOL",
  INVALID_PARAMS: "INVALID_PARAMS",
  
  // execute_script 工具错误
  SCRIPT_SYNTAX_ERROR: "SCRIPT_SYNTAX_ERROR",
  SCRIPT_RUNTIME_ERROR: "SCRIPT_RUNTIME_ERROR",
} as const;
