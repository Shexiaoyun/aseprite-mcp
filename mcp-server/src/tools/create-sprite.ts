/**
 * create_sprite MCP 工具定义
 * 
 * 注册 create_sprite 工具到 MCP Server，让 AI 能在 Aseprite 中创建新 sprite
 */

import { z } from "zod";
import { AsepriteRequest, AsepriteResponse } from "../protocol.js";
import { CreateSpriteParams, ToolRegistration } from "../tools-proto.js";

const COLOR_MODES = ["RGB", "INDEXED", "GRAYSCALE"] as const;

/**
 * MCP Tool 定义
 */
export const CreateSpriteDefinition = {
  name: "create_sprite",
  description: `Create a new sprite in Aseprite with specified dimensions and color mode.

This tool allows AI to create a blank canvas before drawing.
After creation, the new sprite becomes the active sprite and subsequent use_tool calls will draw on it.

Parameters:
- width: Sprite width in pixels (1-8192)
- height: Sprite height in pixels (1-8192)
- colorMode: Optional color mode - "RGB" (default), "INDEXED", or "GRAYSCALE"

Example:
{ "width": 32, "height": 32, "colorMode": "RGB" }`,

  inputSchema: {
    width: z.number().min(1).max(8192).int().describe("Sprite width in pixels (1-8192)"),
    height: z.number().min(1).max(8192).int().describe("Sprite height in pixels (1-8192)"),
    colorMode: z.enum(COLOR_MODES).optional().describe("Color mode: RGB (default), INDEXED, or GRAYSCALE"),
    name: z.string().optional().describe("Sprite name/filename. If provided, creates silently without dialog. If omitted, shows Aseprite's New File dialog for user confirmation."),
  },
};

/**
 * 验证 create_sprite 参数
 */
export function validateCreateSpriteParams(params: unknown): {
  valid: boolean;
  params?: CreateSpriteParams;
  error?: string;
} {
  if (typeof params !== "object" || params === null) {
    return { valid: false, error: "Params must be an object" };
  }

  const p = params as Record<string, unknown>;

  // 验证 width
  if (typeof p.width !== "number" || p.width < 1 || p.width > 8192 || !Number.isInteger(p.width)) {
    return { valid: false, error: "'width' must be an integer between 1 and 8192" };
  }

  // 验证 height
  if (typeof p.height !== "number" || p.height < 1 || p.height > 8192 || !Number.isInteger(p.height)) {
    return { valid: false, error: "'height' must be an integer between 1 and 8192" };
  }

  // 验证 colorMode（可选）
  const validModes = ["RGB", "INDEXED", "GRAYSCALE"] as const;
  if (p.colorMode !== undefined && !validModes.includes(p.colorMode as typeof validModes[number])) {
    return { valid: false, error: "'colorMode' must be one of: RGB, INDEXED, GRAYSCALE" };
  }

  const validatedParams: CreateSpriteParams = {
    width: p.width,
    height: p.height,
  };

  if (p.colorMode) {
    validatedParams.colorMode = p.colorMode as CreateSpriteParams["colorMode"];
  }

  if (p.name !== undefined) {
    if (typeof p.name !== "string" || p.name.trim() === "") {
      return { valid: false, error: "'name' must be a non-empty string" };
    }
    validatedParams.name = p.name.trim();
  }

  return { valid: true, params: validatedParams };
}

/**
 * 构造 Aseprite 请求
 */
export function buildCreateSpriteRequest(
  requestId: string,
  params: CreateSpriteParams,
  traceId?: string
): AsepriteRequest {
  const request: AsepriteRequest = {
    request_id: requestId,
    command: "create_sprite",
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
export function mapCreateSpriteResponse(response: AsepriteResponse): {
  content: Array<{ type: "text"; text: string }>;
  isError?: boolean;
} {
  switch (response.status) {
    case "completed":
      if (response.result?.success) {
        const data = response.result.data as {
          width: number;
          height: number;
          colorMode: string;
          filename?: string;
          silentMode?: boolean;
        };
        const modeText = data.silentMode ? "(silent mode)" : "(user confirmation mode)";
        return {
          content: [
            {
              type: "text" as const,
              text: `Sprite created successfully ${modeText}: ${data.width}x${data.height} ${data.colorMode}${data.filename ? ` (${data.filename})` : ""}`,
            },
          ],
        };
      }
      return {
        content: [
          {
            type: "text" as const,
            text: `Sprite creation failed: ${response.error?.message || "Unknown error"}`,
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
 * create_sprite 的通用注册配置
 * 符合 ToolRegistration<CreateSpriteParams> 接口
 */
export const CreateSpriteRegistration: ToolRegistration<CreateSpriteParams> = {
  name: CreateSpriteDefinition.name,
  description: CreateSpriteDefinition.description,
  inputSchema: CreateSpriteDefinition.inputSchema,
  validateParams: validateCreateSpriteParams,
  buildRequest: buildCreateSpriteRequest,
  mapResponse: mapCreateSpriteResponse,
};
