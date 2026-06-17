/**
 * pixel_edit MCP 工具定义
 * 直接像素操作，绕过 app.useTool() 事件模拟链
 * Token 消耗比 use_tool 低一个数量级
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

const OperationSchema = z.object({
  op: z.enum(["set", "clear"]).describe("Operation type: 'set' to draw, 'clear' to erase"),
  x: z.number().int().describe("X coordinate"),
  y: z.number().int().describe("Y coordinate"),
  color: ColorSchema.optional().describe("Color (required for 'set' operation)"),
});

export const PixelEditDefinition = {
  name: "pixel_edit",
  description: `Direct pixel manipulation — bypasses app.useTool() event simulation.

This is the most token-efficient way to draw. Use for:
- Setting individual pixels to specific colors
- Batch pixel operations (multiple points in one call)
- Precise pixel-level editing where use_tool's simulation is overkill

Parameters:
- operations: Array of { op: "set"|"clear", x, y, color? }

Example:
Set a red pixel at (10,10) and a blue pixel at (20,20):
{ "operations": [
  { "op": "set", "x": 10, "y": 10, "color": { "r": 255, "g": 0, "b": 0 } },
  { "op": "set", "x": 20, "y": 20, "color": { "r": 0, "g": 0, "b": 255 } }
] }`,
  inputSchema: {
    operations: z.array(OperationSchema).min(1).describe("Array of pixel operations"),
  },
};

export interface PixelEditParams {
  operations: Array<{
    op: "set" | "clear";
    x: number;
    y: number;
    color?: { r: number; g: number; b: number; a?: number };
  }>;
}

export function validatePixelEditParams(params: unknown): { valid: boolean; params?: PixelEditParams; error?: string } {
  if (typeof params !== "object" || params === null) return { valid: false, error: "Params must be an object" };
  const p = params as Record<string, unknown>;

  // [DEBUG] Log raw params shape for troubleshooting
  console.log("[pixel_edit] rawParams keys:", Object.keys(p));
  console.log("[pixel_edit] operations type:", typeof p.operations);
  if (Array.isArray(p.operations)) {
    console.log("[pixel_edit] operations length:", p.operations.length);
  } else if (p.operations !== undefined) {
    // 如果不是数组但存在，尝试取 object.values 兼容
    console.log("[pixel_edit] operations value:", JSON.stringify(p.operations).substring(0, 200));
  }

  if (!Array.isArray(p.operations) || p.operations.length === 0) {
    return { valid: false, error: "'operations' must be a non-empty array" };
  }

  for (let i = 0; i < p.operations.length; i++) {
    const op = p.operations[i];
    if (typeof op !== "object" || op === null) return { valid: false, error: `operations[${i}] must be an object` };
    const o = op as Record<string, unknown>;
    if (o.op !== "set" && o.op !== "clear") return { valid: false, error: `operations[${i}].op must be 'set' or 'clear'` };
    if (typeof o.x !== "number" || typeof o.y !== "number") return { valid: false, error: `operations[${i}].x and .y must be numbers` };
    if (o.op === "set" && (!o.color || typeof o.color !== "object")) return { valid: false, error: `operations[${i}] requires 'color' for 'set' operation` };
  }

  return { valid: true, params: p as unknown as PixelEditParams };
}

export function buildPixelEditRequest(requestId: string, params: PixelEditParams, traceId?: string): AsepriteRequest {
  const request: AsepriteRequest = { request_id: requestId, command: "pixel_edit", params: params as unknown as Record<string, unknown> };
  if (traceId) request.trace_id = traceId;
  return request;
}

export function mapPixelEditResponse(response: AsepriteResponse): { content: Array<{ type: "text"; text: string }>; isError?: boolean } {
  switch (response.status) {
    case "completed": {
      const count = (response.result?.data as { operationCount?: number })?.operationCount ?? 0;
      return { content: [{ type: "text" as const, text: `Pixel edit completed: ${count} operation(s) applied.` }] };
    }
    case "rejected":
      return { content: [{ type: "text" as const, text: `Request rejected: ${response.error?.code} - ${response.error?.message}` }], isError: true };
    case "failed":
      return { content: [{ type: "text" as const, text: `Pixel edit failed: ${response.error?.message}` }], isError: true };
    default:
      return { content: [{ type: "text" as const, text: "Unknown response status" }], isError: true };
  }
}

export const PixelEditRegistration: ToolRegistration<PixelEditParams> = {
  name: PixelEditDefinition.name,
  description: PixelEditDefinition.description,
  inputSchema: PixelEditDefinition.inputSchema,
  validateParams: validatePixelEditParams,
  buildRequest: buildPixelEditRequest,
  mapResponse: mapPixelEditResponse,
};
