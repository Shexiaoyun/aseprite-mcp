/**
 * read_pixels MCP 工具定义
 * 读取当前 sprite 的像素数据
 *
 * 基于 Aseprite API: api/image.md → Image:pixels()
 *                   api/pixelcolor.md → app.pixelColor.rgba(), rgbaR/G/B/A()
 */

import { z } from "zod";
import { AsepriteRequest, AsepriteResponse } from "../protocol.js";
import { ToolRegistration } from "../tools-proto.js";

const RegionSchema = z.object({
  x: z.number().int().describe("Region start X"),
  y: z.number().int().describe("Region start Y"),
  width: z.number().int().positive().describe("Region width"),
  height: z.number().int().positive().describe("Region height"),
});

export const ReadPixelsDefinition = {
  name: "read_pixels",
  description: `Read pixel data from the current sprite.

Reads pixel colors from the active sprite's image. Returns structured row data with optional RLE compression.

Parameters:
- region (optional): { x, y, width, height } — Area of the sprite to read. If omitted, reads the entire canvas.
- sampling (optional): 1 | 2 | 4 — Pixel sampling interval (default: 4). Higher values reduce data size.
- format (optional): "rgba" | "hex" — Color format (default: "rgba").
  - "rgba": Returns "rgba(r,g,b,a)" strings
  - "hex": Returns "#RRGGBBAA" strings
- rle (optional): boolean — Enable run-length encoding compression (default: true).
  Consecutive same-color pixels merge into { count, color } objects.

Examples:
{ "sampling": 1 }                           — Read all pixels (use for small sprites < 32x32)
{ "region": { "x": 0, "y": 0, "width": 16, "height": 16 }, "sampling": 1 }  — Read 16x16 region at origin
{ "format": "hex", "rle": false }           — Read with hex colors, no compression`,
  inputSchema: {
    region: RegionSchema.optional().describe("Optional region bounds to read. Defaults to the entire sprite."),
    sampling: z.union([z.literal(1), z.literal(2), z.literal(4)]).optional().describe("Pixel sampling interval: 1=every pixel, 2=every other, 4=every fourth (default: 4)"),
    format: z.enum(["rgba", "hex"]).optional().describe("Color format: 'rgba' (default) or 'hex'"),
    rle: z.boolean().optional().describe("Enable RLE compression (default: true)"),
  },
};

export interface ReadPixelsParams {
  region?: { x: number; y: number; width: number; height: number };
  sampling?: 1 | 2 | 4;
  format?: "rgba" | "hex";
  rle?: boolean;
}

export function validateReadPixelsParams(params: unknown): { valid: boolean; params?: ReadPixelsParams; error?: string } {
  if (typeof params !== "object" || params === null) return { valid: false, error: "Params must be an object" };
  const p = params as Record<string, unknown>;
  // region is validated by Lua side
  // sampling, format, rle are optional
  return { valid: true, params: p as unknown as ReadPixelsParams };
}

export function buildReadPixelsRequest(requestId: string, params: ReadPixelsParams, traceId?: string): AsepriteRequest {
  const request: AsepriteRequest = { request_id: requestId, command: "read_pixels", params: params as unknown as Record<string, unknown> };
  if (traceId) request.trace_id = traceId;
  return request;
}

export function mapReadPixelsResponse(response: AsepriteResponse): { content: Array<{ type: "text"; text: string }>; isError?: boolean } {
  switch (response.status) {
    case "completed": {
      const data = response.result?.data as {
        width: number;
        height: number;
        colorMode: string;
        sampling: number;
        format: string;
        region: { x: number; y: number; width: number; height: number };
        rle: boolean;
        rows: unknown[];
      } | undefined;

      if (!data) {
        return { content: [{ type: "text" as const, text: "No pixel data returned." }] };
      }

      const summary = [
        `Sprite: ${data.width}x${data.height} (${data.colorMode})`,
        `Reading region: (${data.region.x},${data.region.y}) ${data.region.width}x${data.region.height}`,
        `Sampling: ${data.sampling}, RLE: ${data.rle ? "on" : "off"}, Format: ${data.format}`,
        `Total rows: ${data.rows?.length ?? 0}`,
        "---",
      ];

      if (data.rows && data.rows.length > 0) {
        // Show first 3 rows as preview
        for (let i = 0; i < Math.min(3, data.rows.length); i++) {
          const row = data.rows[i] as { row: number; rle?: boolean; packed?: Array<{ count: number; color: string }>; pixels?: string[] };
          if (data.rle && row.rle && row.packed) {
            const segments = row.packed.map((s: { count: number; color: string }) => `${s.count}x${s.color}`).join(", ");
            summary.push(`Row ${row.row}: ${segments}`);
          } else if (row.pixels) {
            summary.push(`Row ${row.row}: ${row.pixels.join(", ")}`);
          }
        }

        if (data.rows.length > 3) {
          summary.push(`... and ${data.rows.length - 3} more rows`);
        }
      } else {
        summary.push("(no pixel data — region may be empty)");
      }

      return { content: [{ type: "text" as const, text: summary.join("\n") }] };
    }
    case "rejected":
      return { content: [{ type: "text" as const, text: `Request rejected: ${response.error?.code} - ${response.error?.message}` }], isError: true };
    case "failed":
      return { content: [{ type: "text" as const, text: `Read pixels failed: ${response.error?.message}` }], isError: true };
    default:
      return { content: [{ type: "text" as const, text: "Unknown response status" }], isError: true };
  }
}

export const ReadPixelsRegistration: ToolRegistration<ReadPixelsParams> = {
  name: ReadPixelsDefinition.name,
  description: ReadPixelsDefinition.description,
  inputSchema: ReadPixelsDefinition.inputSchema,
  validateParams: validateReadPixelsParams,
  buildRequest: buildReadPixelsRequest,
  mapResponse: mapReadPixelsResponse,
};
