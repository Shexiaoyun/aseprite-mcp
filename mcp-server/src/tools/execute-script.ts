/**
 * execute_script MCP 工具定义
 * 在 Aseprite 中执行任意 Lua 脚本（静默运行，不弹 UI）
 *
 * 用途：为任何无法通过现有 MCP 工具覆盖的操作提供逃生舱（escape hatch）。
 * 用户可编写自定义 Lua 脚本获得最大灵活性。
 *
 * 关键特性：
 * - 完整报错反馈：语法错误含行号，运行时异常含堆栈
 * - 静默执行：不弹对话框、不显示 UI
 * - 参数传递：通过 args 对象传入脚本
 * - 返回值捕获：脚本的第一个返回值 + 执行耗时
 *
 * 安全注意事项：
 * - 脚本在 Aseprite Lua 沙箱内运行，受限于 Aseprite 的 API 权限
 * - load("t") 仅加载合法语法，pcall 捕获运行时异常
 * - 无限循环不会阻塞 MCP Server（但会阻塞 Aseprite 的 Lua VM）
 *
 * 基于 Aseprite API: api/app.md → app.useTool()
 */

import { z } from "zod";
import { AsepriteRequest, AsepriteResponse } from "../protocol.js";
import { ToolRegistration } from "../tools-proto.js";

export const ExecuteScriptDefinition = {
  name: "execute_script",
  description: `Execute arbitrary Lua script in Aseprite silently (no UI dialogs).

This is the ultimate escape hatch — for any operation not covered by existing MCP tools,
you can write raw Lua code and execute it directly in Aseprite's Lua environment.

Parameters:
- script (required): Lua code string to execute
- args (optional): Object to pass as argument to the script (accessible via the first arg)

Returns:
- returned: The script's first return value (wrapped in array for JSON safety)
- execution_time_ms: Execution duration in milliseconds

Error codes:
- SCRIPT_SYNTAX_ERROR: Lua syntax error (includes line number)
- SCRIPT_RUNTIME_ERROR: Runtime exception during execution

Security: Scripts run inside Aseprite's Lua sandbox, limited by Aseprite's API permissions.

Examples:
Tool call: { "script": "local args = ...; return args.x + args.y", "args": { "x": 1, "y": 2 } }
Response:  { "returned": [3], "execution_time_ms": 0 }

Tool call: { "script": "return app.sprite.width" }
Response:  { "returned": [64], "execution_time_ms": 0 }`,
  inputSchema: {
    script: z.string().min(1).describe(
      "Lua code to execute in Aseprite. Must be valid Lua syntax."
    ),
    args: z.record(z.string(), z.unknown()).optional().describe(
      "Optional arguments to pass to the script. The script receives them as the first argument (... or the function parameter)."
    ),
  },
};

export interface ExecuteScriptParams {
  script: string;
  args?: Record<string, unknown>;
}

export function validateExecuteScriptParams(params: unknown): { valid: boolean; params?: ExecuteScriptParams; error?: string } {
  if (typeof params !== "object" || params === null) {
    return { valid: false, error: "Params must be an object" };
  }

  const p = params as Record<string, unknown>;

  if (typeof p.script !== "string" || p.script.trim() === "") {
    return { valid: false, error: "script is required and must be a non-empty string" };
  }

  if (p.args !== undefined && (typeof p.args !== "object" || p.args === null || Array.isArray(p.args))) {
    return { valid: false, error: "args must be a plain object if provided" };
  }

  return { valid: true, params: { script: p.script, args: p.args as Record<string, unknown> | undefined } };
}

export function buildExecuteScriptRequest(requestId: string, params: ExecuteScriptParams, traceId?: string): AsepriteRequest {
  const request: AsepriteRequest = {
    request_id: requestId,
    command: "execute_script",
    params: {
      script: params.script,
      ...(params.args !== undefined ? { args: params.args } : {}),
    },
  };
  if (traceId) request.trace_id = traceId;
  return request;
}

export function mapExecuteScriptResponse(response: AsepriteResponse): { content: Array<{ type: "text"; text: string }>; isError?: boolean } {
  switch (response.status) {
    case "completed": {
      const data = response.result?.data as { returned?: unknown[]; execution_time_ms?: number } | undefined;
      if (data) {
        const parts: string[] = [];
        parts.push(`Execution time: ${data.execution_time_ms ?? 0}ms`);
        if (data.returned !== undefined && data.returned.length > 0) {
          parts.push(`Return value: ${JSON.stringify(data.returned[0])}`);
        } else {
          parts.push("Return value: nil (no return value)");
        }
        return {
          content: [{ type: "text" as const, text: parts.join("\n") }],
        };
      }
      return { content: [{ type: "text" as const, text: "Script executed successfully." }] };
    }
    case "rejected":
      return { content: [{ type: "text" as const, text: `Script rejected: ${response.error?.code} - ${response.error?.message}` }], isError: true };
    case "failed":
      return { content: [{ type: "text" as const, text: `Script error: ${response.error?.code} - ${response.error?.message}` }], isError: true };
    default:
      return { content: [{ type: "text" as const, text: "Unknown response status" }], isError: true };
  }
}

export const ExecuteScriptRegistration: ToolRegistration<ExecuteScriptParams> = {
  name: ExecuteScriptDefinition.name,
  description: ExecuteScriptDefinition.description,
  inputSchema: ExecuteScriptDefinition.inputSchema,
  validateParams: validateExecuteScriptParams,
  buildRequest: buildExecuteScriptRequest,
  mapResponse: mapExecuteScriptResponse,
};
