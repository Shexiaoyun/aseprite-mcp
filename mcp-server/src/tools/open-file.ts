/**
 * open_file MCP 工具定义
 * 
 * 注册 open_file 工具到 MCP Server，让 AI 能在 Aseprite 中打开外部图片文件
 * 使用 Sprite{ fromFile } API 加载图片，不影响已保存状态
 */

import { z } from "zod";
import { AsepriteRequest, AsepriteResponse } from "../protocol.js";
import { ToolRegistration } from "../tools-proto.js";

/**
 * MCP Tool 定义
 */
export const OpenFileDefinition = {
  name: "open_file",
  description: `Open an external image file in Aseprite as a new sprite.

Loads an image file (PNG, JPG, GIF, etc.) from the filesystem into Aseprite
using Sprite{ fromFile }. The opened image becomes the active sprite and can
be inspected with read_pixels, drawn on, or used as reference.

This is the entry point for the image-to-sprite pipeline — load a PNG, then
use read_pixels / export_png to analyze the image, then recreate it with
proper layer separation for animation.

Parameters:
- path: string (required) — Full file path to the image file

Examples:
1. Open a local PNG: { "path": "C:/images/character.png" }
2. Open a file in current directory: { "path": "./reference.png" }`,

  inputSchema: {
    path: z.string().min(1).describe("Full file path to the image file (PNG, JPG, GIF, etc.)"),
  },
};

/**
 * open_file 参数类型
 */
export interface OpenFileParams {
  path: string;
}

/**
 * 验证 open_file 参数
 */
export function validateOpenFileParams(params: unknown): {
  valid: boolean;
  params?: OpenFileParams;
  error?: string;
} {
  if (typeof params !== "object" || params === null) {
    return { valid: false, error: "Params must be an object" };
  }

  const p = params as Record<string, unknown>;

  if (typeof p.path !== "string" || p.path.trim() === "") {
    return { valid: false, error: "'path' is required and must be a non-empty string" };
  }

  return { valid: true, params: { path: p.path.trim() } };
}

/**
 * 构造 Aseprite 请求
 */
export function buildOpenFileRequest(
  requestId: string,
  params: OpenFileParams,
  traceId?: string
): AsepriteRequest {
  const request: AsepriteRequest = {
    request_id: requestId,
    command: "open_file",
    params: { path: params.path },
  };
  if (traceId) {
    request.trace_id = traceId;
  }
  return request;
}

/**
 * 将 Aseprite 响应映射为 MCP 结果
 */
export function mapOpenFileResponse(response: AsepriteResponse): {
  content: Array<{ type: "text"; text: string }>;
  isError?: boolean;
} {
  switch (response.status) {
    case "completed":
      if (response.result?.success) {
        const data = response.result.data as {
          sprite_id: number;
          filename: string;
          width: number;
          height: number;
          colorMode: string;
        };
        return {
          content: [
            {
              type: "text" as const,
              text: `File opened successfully: #${data.sprite_id} "${data.filename}" — ${data.width}x${data.height} ${data.colorMode}`,
            },
          ],
        };
      }
      return {
        content: [
          {
            type: "text" as const,
            text: `Open file failed: ${response.error?.message || "Unknown error"}`,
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
 * open_file 的通用注册配置
 */
export const OpenFileRegistration: ToolRegistration<OpenFileParams> = {
  name: OpenFileDefinition.name,
  description: OpenFileDefinition.description,
  inputSchema: OpenFileDefinition.inputSchema,
  validateParams: validateOpenFileParams,
  buildRequest: buildOpenFileRequest,
  mapResponse: mapOpenFileResponse,
};
