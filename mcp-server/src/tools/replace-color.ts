/**
 * replace_color MCP 工具定义
 * 替换 sprite 中的指定颜色为另一种颜色
 */

import { z } from "zod";
import { AsepriteRequest, AsepriteResponse } from "../protocol.js";
import { ToolRegistration } from "../tools-proto.js";

const RgbSchema = z.object({
  r: z.number().min(0).max(255),
  g: z.number().min(0).max(255),
  b: z.number().min(0).max(255),
});

export const ReplaceColorDefinition = {
  name: "replace_color",
  description: `Replace one color with another in the current sprite.

Parameters:
- from: { r, g, b } — Source color to replace
- to: { r, g, b } — Target color to apply

Example:
Replace all red pixels with blue:
{ "from": { "r": 255, "g": 0, "b": 0 }, "to": { "r": 0, "g": 0, "b": 255 } }`,
  inputSchema: {
    from: RgbSchema.describe("Source color to replace"),
    to: RgbSchema.describe("Target color to apply"),
  },
};

export interface ReplaceColorParams {
  from: { r: number; g: number; b: number };
  to: { r: number; g: number; b: number };
}

export function validateReplaceColorParams(params: unknown): { valid: boolean; params?: ReplaceColorParams; error?: string } {
  if (typeof params !== "object" || params === null) return { valid: false, error: "Params must be an object" };
  const p = params as Record<string, unknown>;
  if (!p.from || typeof p.from !== "object") return { valid: false, error: "'from' color object is required" };
  if (!p.to || typeof p.to !== "object") return { valid: false, error: "'to' color object is required" };
  const f = p.from as Record<string, unknown>;
  const t = p.to as Record<string, unknown>;
  if (typeof f.r !== "number" || typeof f.g !== "number" || typeof f.b !== "number") return { valid: false, error: "'from' must have r, g, b numbers" };
  if (typeof t.r !== "number" || typeof t.g !== "number" || typeof t.b !== "number") return { valid: false, error: "'to' must have r, g, b numbers" };
  return { valid: true, params: { from: { r: f.r, g: f.g, b: f.b }, to: { r: t.r, g: t.g, b: t.b } } };
}

export function buildReplaceColorRequest(requestId: string, params: ReplaceColorParams, traceId?: string): AsepriteRequest {
  const request: AsepriteRequest = { request_id: requestId, command: "replace_color", params: params as unknown as Record<string, unknown> };
  if (traceId) request.trace_id = traceId;
  return request;
}

export function mapReplaceColorResponse(response: AsepriteResponse): { content: Array<{ type: "text"; text: string }>; isError?: boolean } {
  switch (response.status) {
    case "completed": {
      const d = response.result?.data as { from?: { r: number; g: number; b: number }; to?: { r: number; g: number; b: number } } | undefined;
      if (d?.from && d?.to) {
        return { content: [{ type: "text" as const, text: `Color replaced: rgb(${d.from.r},${d.from.g},${d.from.b}) → rgb(${d.to.r},${d.to.g},${d.to.b})` }] };
      }
      return { content: [{ type: "text" as const, text: "Replace color completed." }] };
    }
    case "rejected":
      return { content: [{ type: "text" as const, text: `Request rejected: ${response.error?.code} - ${response.error?.message}` }], isError: true };
    case "failed":
      return { content: [{ type: "text" as const, text: `Replace color failed: ${response.error?.message}` }], isError: true };
    default:
      return { content: [{ type: "text" as const, text: "Unknown response status" }], isError: true };
  }
}

export const ReplaceColorRegistration: ToolRegistration<ReplaceColorParams> = {
  name: ReplaceColorDefinition.name,
  description: ReplaceColorDefinition.description,
  inputSchema: ReplaceColorDefinition.inputSchema,
  validateParams: validateReplaceColorParams,
  buildRequest: buildReplaceColorRequest,
  mapResponse: mapReplaceColorResponse,
};
