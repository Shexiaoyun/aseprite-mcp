/**
 * export_png MCP 工具定义
 * 将当前 sprite 导出为 PNG 文件
 *
 * 基于 Aseprite API: api/sprite.md → Sprite:saveCopyAs()
 *                   api/app_fs.md → app.fs.tempPath
 */

import { z } from "zod";
import { AsepriteRequest, AsepriteResponse } from "../protocol.js";
import { ToolRegistration } from "../tools-proto.js";
import { setCachedExport } from "../export-cache.js";

export const ExportPngDefinition = {
  name: "export_png",
  description: `Export the current sprite as a PNG image file.

This tool exports the sprite to a PNG file on disk. The exported image can then be
viewed by the AI's multimodal vision capabilities or read by other tools.

Parameters:
- path (optional): Full file path to save the PNG. If omitted, saves to system temp directory
  with an auto-generated filename.

Example:
{ "path": "" }  — Export to temp directory (auto-generated name)

Note: Uses sprite:saveCopyAs() which does NOT change the saved state of the sprite.`,
  inputSchema: {
    path: z.string().optional().describe("Optional full file path for the PNG export. If omitted, saves to system temp directory."),
  },
};

export interface ExportPngParams {
  path?: string;
}

export function validateExportPngParams(params: unknown): { valid: boolean; params?: ExportPngParams; error?: string } {
  if (typeof params !== "object" || params === null) return { valid: false, error: "Params must be an object" };
  const p = params as Record<string, unknown>;
  return { valid: true, params: {} };
}

export function buildExportPngRequest(requestId: string, params: ExportPngParams, traceId?: string): AsepriteRequest {
  const request: AsepriteRequest = { request_id: requestId, command: "export_png", params: params as unknown as Record<string, unknown> };
  if (traceId) request.trace_id = traceId;
  return request;
}

export function mapExportPngResponse(response: AsepriteResponse): { content: Array<{ type: "text"; text: string }>; isError?: boolean } {
  switch (response.status) {
    case "completed": {
      const data = response.result?.data as { path: string; width: number; height: number; uri: string } | undefined;
      if (data) {
        // 🆕 v0.4: 缓存导出路径供 MCP Resource 读取
        setCachedExport(data.path, data.width, data.height);
        return {
          content: [{
            type: "text" as const,
            text: `PNG exported: ${data.path}\nDimensions: ${data.width}x${data.height}\nURI: ${data.uri}\nResource: aseprite://export/latest`,
          }],
        };
      }
      return { content: [{ type: "text" as const, text: "PNG exported." }] };
    }
    case "rejected":
      return { content: [{ type: "text" as const, text: `Request rejected: ${response.error?.code} - ${response.error?.message}` }], isError: true };
    case "failed":
      return { content: [{ type: "text" as const, text: `Export failed: ${response.error?.message}` }], isError: true };
    default:
      return { content: [{ type: "text" as const, text: "Unknown response status" }], isError: true };
  }
}

export const ExportPngRegistration: ToolRegistration<ExportPngParams> = {
  name: ExportPngDefinition.name,
  description: ExportPngDefinition.description,
  inputSchema: ExportPngDefinition.inputSchema,
  validateParams: validateExportPngParams,
  buildRequest: buildExportPngRequest,
  mapResponse: mapExportPngResponse,
};
