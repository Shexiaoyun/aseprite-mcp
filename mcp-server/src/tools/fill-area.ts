/**
 * fill_area MCP 工具定义
 * 用前景色填充当前选区
 */

import { z } from "zod";
import { AsepriteRequest, AsepriteResponse } from "../protocol.js";
import { ToolRegistration } from "../tools-proto.js";

const ColorSchema = z.object({
  r: z.number().min(0).max(255),
  g: z.number().min(0).max(255),
  b: z.number().min(0).max(255),
  a: z.number().min(0).max(255).optional(),
});

export const FillAreaDefinition = {
  name: "fill_area",
  description: `Fill the current selection with the foreground color.

Fills all selected pixels at once — much faster than paint_bucket for large areas.
Requires an active selection (use rectangular_marquee, magic_wand, etc. first via use_tool).

Parameters:
- color (optional): RGBA color to fill with. If omitted, uses current foreground color.

Example:
{ "color": { "r": 255, "g": 0, "b": 0 } }`,
  inputSchema: {
    color: ColorSchema.optional().describe("RGBA color. Uses current foreground color if omitted."),
  },
};

export interface FillAreaParams {
  color?: { r: number; g: number; b: number; a?: number };
}

export function validateFillAreaParams(params: unknown): { valid: boolean; params?: FillAreaParams; error?: string } {
  if (typeof params !== "object" || params === null) {
    return { valid: false, error: "Params must be an object" };
  }
  const p = params as Record<string, unknown>;
  if (p.color !== undefined) {
    if (typeof p.color !== "object" || p.color === null) return { valid: false, error: "'color' must be an object" };
    const c = p.color as Record<string, unknown>;
    if (typeof c.r !== "number" || typeof c.g !== "number" || typeof c.b !== "number") return { valid: false, error: "'color' must have r, g, b numbers" };
    return { valid: true, params: { color: { r: c.r, g: c.g, b: c.b, a: c.a as number | undefined } } };
  }
  return { valid: true, params: {} };
}

export function buildFillAreaRequest(requestId: string, params: FillAreaParams, traceId?: string): AsepriteRequest {
  const request: AsepriteRequest = { request_id: requestId, command: "fill_area", params: params as unknown as Record<string, unknown> };
  if (traceId) request.trace_id = traceId;
  return request;
}

export function mapFillAreaResponse(response: AsepriteResponse): { content: Array<{ type: "text"; text: string }>; isError?: boolean } {
  switch (response.status) {
    case "completed":
      return { content: [{ type: "text" as const, text: "Fill completed successfully." }] };
    case "rejected":
      return { content: [{ type: "text" as const, text: `Request rejected: ${response.error?.code} - ${response.error?.message}` }], isError: true };
    case "failed":
      return { content: [{ type: "text" as const, text: `Fill failed: ${response.error?.message}` }], isError: true };
    default:
      return { content: [{ type: "text" as const, text: "Unknown response status" }], isError: true };
  }
}

export const FillAreaRegistration: ToolRegistration<FillAreaParams> = {
  name: FillAreaDefinition.name,
  description: FillAreaDefinition.description,
  inputSchema: FillAreaDefinition.inputSchema,
  validateParams: validateFillAreaParams,
  buildRequest: buildFillAreaRequest,
  mapResponse: mapFillAreaResponse,
};
