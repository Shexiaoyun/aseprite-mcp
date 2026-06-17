/**
 * import_image MCP 工具定义
 * 
 * 从 URL 或本地文件路径导入图像到 Aseprite，作为新的 sprite。
 * 使用 app.open() API，支持更多格式自动推导。
 *
 * URL 处理：自动下载到临时目录，然后传递给 Lua 端。
 * 本地文件：直接传递路径。
 *
 * 与 open_file 的区别:
 *   open_file 使用 Sprite{ fromFile }（纯内存操作）
 *   import_image 使用 app.open()（添加到最近文件列表，超集）
 */

import { z } from "zod";
import { AsepriteRequest, AsepriteResponse } from "../protocol.js";
import { ToolRegistration } from "../tools-proto.js";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import * as os from "node:os";

/**
 * MCP Tool 定义
 */
export const ImportImageDefinition = {
  name: "import_image",
  description: `Import an image into Aseprite from a URL or local file path.

Opens the image as a new sprite using app.open(). Supports PNG, JPG, GIF,
and other formats supported by Aseprite.

- If source starts with http:// or https://, the file is downloaded to a
  temporary directory first, then opened in Aseprite.
- Local file paths are opened directly.

This is the super-set of open_file — it supports both local files and
remote URLs. Use this when you have an image URL or a local file path.

Parameters:
- source: string (required) — Local file path or http(s):// URL

Examples:
1. Open a local PNG: { "source": "C:/images/character.png" }
2. Open from URL:    { "source": "https://example.com/sprite.png" }`,

  inputSchema: {
    source: z.string().min(1).describe("Local file path or http(s):// URL to import"),
  },
};

/**
 * import_image 参数类型
 */
export interface ImportImageParams {
  /** 本地文件路径或 URL */
  source: string;
  /** TS 侧处理后传入 Lua 的本地文件路径 */
  path: string;
  /** 是否是 URL 下载 */
  isUrl: boolean;
}

/**
 * 验证 import_image 参数
 */
export function validateImportImageParams(params: unknown): {
  valid: boolean;
  params?: ImportImageParams;
  error?: string;
} {
  if (typeof params !== "object" || params === null) {
    return { valid: false, error: "Params must be an object" };
  }

  const p = params as Record<string, unknown>;

  if (typeof p.source !== "string" || p.source.trim() === "") {
    return { valid: false, error: "'source' is required and must be a non-empty string" };
  }

  // 路径构造：先设 source 为默认 path，buildRequest 中会处理 URL 下载
  return {
    valid: true,
    params: {
      source: p.source.trim(),
      path: p.source.trim(),
      isUrl: p.source.trim().startsWith("http://") || p.source.trim().startsWith("https://"),
    },
  };
}

/**
 * 从 URL 下载图片到临时文件
 */
async function downloadImage(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${response.statusText}`);
  }

  const contentType = response.headers.get("content-type") || "";
  const buffer = Buffer.from(await response.arrayBuffer());

  // 根据 content-type 推断扩展名
  let ext = ".png";
  if (contentType.includes("jpeg") || contentType.includes("jpg")) {
    ext = ".jpg";
  } else if (contentType.includes("gif")) {
    ext = ".gif";
  } else if (contentType.includes("bmp")) {
    ext = ".bmp";
  } else if (contentType.includes("webp")) {
    ext = ".webp";
  }

  const tempPath = path.join(os.tmpdir(), `mcp-import-${Date.now()}${ext}`);
  await fs.writeFile(tempPath, buffer);
  return tempPath;
}

/**
 * 构造 Aseprite 请求
 * 如果是 URL，先下载再传本地路径给 Lua
 */
export async function buildImportImageRequest(
  requestId: string,
  params: ImportImageParams,
  traceId?: string
): Promise<AsepriteRequest> {
  let localPath = params.path;

  // URL 下载
  if (params.isUrl) {
    try {
      localPath = await downloadImage(params.source);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      throw new Error(`Failed to download image from URL: ${message}`);
    }
  }

  const request: AsepriteRequest = {
    request_id: requestId,
    command: "import_image",
    params: { path: localPath },
  };
  if (traceId) {
    request.trace_id = traceId;
  }
  return request;
}

/**
 * 将 Aseprite 响应映射为 MCP 结果
 */
export function mapImportImageResponse(response: AsepriteResponse): {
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
              text: `Image imported successfully: #${data.sprite_id} "${data.filename}" — ${data.width}x${data.height} ${data.colorMode}`,
            },
          ],
        };
      }
      return {
        content: [
          {
            type: "text" as const,
            text: `Import failed: ${response.error?.message || "Unknown error"}`,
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
 * import_image 的同步 buildRequest 包装（适配 ToolRegistration 接口）
 * 注意：实际异步构建在 buildImportImageRequest 中处理
 */
export function buildImportImageRequestSync(
  requestId: string,
  params: ImportImageParams,
  traceId?: string
): AsepriteRequest {
  // 同步版本 — 仅处理本地文件路径
  const request: AsepriteRequest = {
    request_id: requestId,
    command: "import_image",
    params: { path: params.path },
  };
  if (traceId) {
    request.trace_id = traceId;
  }
  return request;
}

/**
 * import_image 的通用注册配置
 */
export const ImportImageRegistration: ToolRegistration<ImportImageParams> = {
  name: ImportImageDefinition.name,
  description: ImportImageDefinition.description,
  inputSchema: ImportImageDefinition.inputSchema,
  validateParams: validateImportImageParams,
  buildRequest: buildImportImageRequest,     // async — handles URL download
  mapResponse: mapImportImageResponse,
};
