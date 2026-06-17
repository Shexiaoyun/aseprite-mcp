/**
 * focus_sprite MCP 工具定义
 * 
 * 注册 focus_sprite 工具到 MCP Server，让 AI 能在多个打开的 sprite 之间切换
 */

import { z } from "zod";
import { AsepriteRequest, AsepriteResponse } from "../protocol.js";
import { ToolRegistration } from "../tools-proto.js";

/**
 * MCP Tool 定义
 */
export const FocusSpriteDefinition = {
  name: "focus_sprite",
  description: `Switch the active sprite to another open sprite in Aseprite.

Allows AI to switch between multiple open sprites by specifying one of:
- sprite_id: The numeric ID of the target sprite (sprite.id)
- filename: Full path or filename suffix of the target sprite
- index: The 1-based index in app.sprites

Useful for multi-sprite workflows: create one sprite, draw, then create another,
switch back, etc. Use with create_sprite / resources/list to discover available sprites.

Examples:
1. Switch to the first sprite: { "index": 1 }
2. Switch by sprite ID: { "sprite_id": 123 }
3. Switch by filename: { "filename": "my-sprite.aseprite" }`,

  inputSchema: {
    sprite_id: z.number().int().optional().describe("Target sprite ID (from resources/list or create_sprite result)"),
    filename: z.string().optional().describe("Target sprite filename (full path or tail of path)"),
    index: z.number().int().min(1).optional().describe("1-based index in app.sprites"),
  },
};

/**
 * focus_sprite 参数类型
 */
export interface FocusSpriteParams {
  sprite_id?: number;
  filename?: string;
  index?: number;
}

/**
 * 验证 focus_sprite 参数
 * 必须且只能提供一种查找方式（sprite_id XOR filename XOR index）
 */
export function validateFocusSpriteParams(params: unknown): {
  valid: boolean;
  params?: FocusSpriteParams;
  error?: string;
} {
  if (typeof params !== "object" || params === null) {
    return { valid: false, error: "Params must be an object" };
  }

  const p = params as Record<string, unknown>;

  // 统计提供的查找方式数量
  let provided = 0;
  if (p.sprite_id !== undefined) provided++;
  if (p.filename !== undefined) provided++;
  if (p.index !== undefined) provided++;

  if (provided === 0) {
    return { valid: false, error: "Exactly one of 'sprite_id', 'filename', or 'index' must be provided (none given)" };
  }

  if (provided > 1) {
    return { valid: false, error: "Exactly one of 'sprite_id', 'filename', or 'index' must be provided (multiple given)" };
  }

  // 验证具体参数类型
  if (p.sprite_id !== undefined) {
    if (typeof p.sprite_id !== "number" || !Number.isInteger(p.sprite_id)) {
      return { valid: false, error: "'sprite_id' must be an integer" };
    }
    return { valid: true, params: { sprite_id: p.sprite_id } };
  }

  if (p.filename !== undefined) {
    if (typeof p.filename !== "string" || p.filename.trim() === "") {
      return { valid: false, error: "'filename' must be a non-empty string" };
    }
    return { valid: true, params: { filename: p.filename.trim() } };
  }

  if (p.index !== undefined) {
    if (typeof p.index !== "number" || !Number.isInteger(p.index) || p.index < 1) {
      return { valid: false, error: "'index' must be a positive integer" };
    }
    return { valid: true, params: { index: p.index } };
  }

  // 不应到达这里
  return { valid: false, error: "Unexpected validation error" };
}

/**
 * 构造 Aseprite 请求
 */
export function buildFocusSpriteRequest(
  requestId: string,
  params: FocusSpriteParams,
  traceId?: string
): AsepriteRequest {
  const request: AsepriteRequest = {
    request_id: requestId,
    command: "focus_sprite",
    params: params as unknown as Record<string, unknown>,
  };
  if (traceId) {
    request.trace_id = traceId;
  }
  return request;
}

/**
 * 将 Aseprite 响应映射为 MCP 结果
 */
export function mapFocusSpriteResponse(response: AsepriteResponse): {
  content: Array<{ type: "text"; text: string }>;
  isError?: boolean;
} {
  switch (response.status) {
    case "completed":
      if (response.result?.success) {
        const data = response.result.data as {
          switched: boolean;
          already_active: boolean;
          sprite: {
            id: number;
            filename: string;
            width: number;
            height: number;
            colorMode: string;
          } | null;
        };

        if (data.already_active) {
          return {
            content: [
              {
                type: "text" as const,
                text: `Already focused on sprite #${data.sprite?.id ?? "?"} (${data.sprite?.filename ?? "unnamed"}). No switch needed.`,
              },
            ],
          };
        }

        if (data.switched && data.sprite) {
          return {
            content: [
              {
                type: "text" as const,
                text: `Switched to sprite #${data.sprite.id}: ${data.sprite.filename ?? "unnamed"} (${data.sprite.width}x${data.sprite.height}, ${data.sprite.colorMode})`,
              },
            ],
          };
        }

        return {
          content: [
            {
              type: "text" as const,
              text: `Sprite focus changed: ${JSON.stringify(data)}`,
            },
          ],
        };
      }
      return {
        content: [
          {
            type: "text" as const,
            text: `Focus sprite failed: ${response.error?.message || "Unknown error"}`,
          },
        ],
        isError: true,
      };

    case "rejected":
      return {
        content: [
          {
            type: "text" as const,
            text: `Request rejected: ${response.error?.code || "UNKNOWN"} - ${response.error?.message || "No additional information"}`,
          },
        ],
        isError: true,
      };

    case "failed":
      return {
        content: [
          {
            type: "text" as const,
            text: `Execution failed: ${response.error?.code || "UNKNOWN"} - ${response.error?.message || "No additional information"}`,
          },
        ],
        isError: true,
      };

    default:
      return {
        content: [
          {
            type: "text" as const,
            text: `Unknown response status: ${(response as { status: string }).status}`,
          },
        ],
        isError: true,
      };
  }
}

/**
 * focus_sprite 的通用注册配置
 * 符合 ToolRegistration<FocusSpriteParams> 接口
 */
export const FocusSpriteRegistration: ToolRegistration<FocusSpriteParams> = {
  name: FocusSpriteDefinition.name,
  description: FocusSpriteDefinition.description,
  inputSchema: FocusSpriteDefinition.inputSchema,
  validateParams: validateFocusSpriteParams,
  buildRequest: buildFocusSpriteRequest,
  mapResponse: mapFocusSpriteResponse,
};
