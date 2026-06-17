/**
 * rotate MCP 工具定义
 * 旋转当前 sprite 或选区
 *
 * 基于 Aseprite API: api/command/Rotate.md
 * app.command.Rotate { ui=bool, target=string, angle=string }
 *
 * ⚠️ Aseprite API 限制:
 *   Rotate{ target="mask" } 在 UI 模式外调用会导致 Aseprite 崩溃
 *   解决：脚本中调用后需紧跟 app.command.Cancel() 应用变换
 *   详见: https://github.com/aseprite/api/blob/main/api/command/Rotate.md
 */

import { z } from "zod";
import { AsepriteRequest, AsepriteResponse } from "../protocol.js";
import { ToolRegistration } from "../tools-proto.js";

export const RotateDefinition = {
  name: "rotate",
  description: `Rotate the current sprite or selection.

Parameters:
- angle: number — Rotation angle in degrees (clockwise). Any numeric value accepted (e.g., 90, 45, -90, 180).
- target: "default" | "mask" (optional, default: "mask") — What to rotate.
  - "mask" (default): Rotate only the current selection/mask. Requires a selection to exist first,
    but is safer and doesn't resize the canvas. The tool handles Cancel() internally.
  - "default": Rotate the entire sprite canvas. Use when you want to rotate the whole image.

Usage notes:
- Default is "mask". If the user doesn't specify, mask is used by default.
- Use target="default" explicitly to rotate the entire canvas.

Examples:
{ "angle": 90 }              — Rotate clockwise 90 degrees (uses mask if selection exists, otherwise full sprite)
{ "angle": 45 }              — Rotate clockwise 45 degrees
{ "angle": -90 }             — Rotate counter-clockwise 90 degrees
{ "angle": 90, "target": "default" }  — Force rotate the entire canvas`,
  inputSchema: {
    angle: z.number().describe("Rotation angle in degrees (clockwise). Any numeric value accepted (e.g., 90, 45, -90, 180)."),
    target: z.enum(["default", "mask"]).optional().describe("What to rotate. 'default' (entire sprite) or 'mask' (selection only). Default: 'mask'. Use target='default' explicitly to rotate entire canvas."),
  },
};

export interface RotateParams {
  angle: number;
  target?: "default" | "mask";
}

export function validateRotateParams(params: unknown): { valid: boolean; params?: RotateParams; error?: string } {
  if (typeof params !== "object" || params === null) return { valid: false, error: "Params must be an object" };
  const p = params as Record<string, unknown>;
  if (typeof p.angle !== "number") return { valid: false, error: "'angle' must be a number" };
  if (p.target !== undefined && p.target !== "default" && p.target !== "mask") {
    return { valid: false, error: "'target' must be 'default' or 'mask'" };
  }
  return { valid: true, params: { angle: p.angle, target: (p.target as RotateParams["target"]) ?? "mask" } };
}

export function buildRotateRequest(requestId: string, params: RotateParams, traceId?: string): AsepriteRequest {
  const request: AsepriteRequest = { request_id: requestId, command: "rotate", params: params as unknown as Record<string, unknown> };
  if (traceId) request.trace_id = traceId;
  return request;
}

export function mapRotateResponse(response: AsepriteResponse): { content: Array<{ type: "text"; text: string }>; isError?: boolean } {
  switch (response.status) {
    case "completed": {
      const d = response.result?.data as { angle?: number; target?: string } | undefined;
      const targetInfo = d?.target ? ` (target: ${d.target})` : "";
      return { content: [{ type: "text" as const, text: `Rotated ${d?.angle ?? "?"} degrees clockwise${targetInfo}` }] };
    }
    case "rejected":
      return { content: [{ type: "text" as const, text: `Request rejected: ${response.error?.code} - ${response.error?.message}` }], isError: true };
    case "failed":
      return { content: [{ type: "text" as const, text: `Rotate failed: ${response.error?.message}` }], isError: true };
    default:
      return { content: [{ type: "text" as const, text: "Unknown response status" }], isError: true };
  }
}

export const RotateRegistration: ToolRegistration<RotateParams> = {
  name: RotateDefinition.name,
  description: RotateDefinition.description,
  inputSchema: RotateDefinition.inputSchema,
  validateParams: validateRotateParams,
  buildRequest: buildRotateRequest,
  mapResponse: mapRotateResponse,
};
