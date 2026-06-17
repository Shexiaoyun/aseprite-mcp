/**
 * outline MCP 工具定义
 * 对当前选区应用描边效果
 *
 * 基于 Aseprite API: api/command/Outline.md
 * app.command.Outline { ui, channels, place, matrix, color, bgColor, tiledMode }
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

export const OutlineDefinition = {
  name: "outline",
  description: `Outline (stroke) the current selection with the foreground color.

Requires an active selection. Use rectangular_marquee, magic_wand, etc. first to create a selection.

Parameters:
- color: Outline color (optional, uses current foreground if omitted)
- bgColor: Background color (optional, for the transparent/background area)
- place: "inside" | "outside" — where to place the outline relative to the selection edge (default: 'inside')
- matrix: "circle" | "square" | "horizontal" | "vertical" — the shape/pattern of the outline brush (default: 'circle')
- tiledMode: "none" | "x" | "y" | "both" — tiled repetition mode (default: 'none')

Examples:
{ "color": { "r": 255, "g": 255, "b": 255 } }  — Outline with white
{ "color": { "r": 255, "g": 0, "b": 0 }, "place": "outside", "matrix": "square" }`,
  inputSchema: {
    color: ColorSchema.optional().describe("Outline color. Uses current foreground color if omitted."),
    bgColor: ColorSchema.optional().describe("Background color for the outline."),
    place: z.enum(["inside", "outside"]).optional().describe("Outline position: inside or outside the selection edge (default: inside)"),
    matrix: z.enum(["circle", "square", "horizontal", "vertical"]).optional().describe("Shape of the outline brush (default: circle)"),
    tiledMode: z.enum(["none", "x", "y", "both"]).optional().describe("Tiled repetition mode (default: none)"),
  },
};

export interface OutlineParams {
  color?: { r: number; g: number; b: number; a?: number };
  bgColor?: { r: number; g: number; b: number; a?: number };
  place?: "inside" | "outside";
  matrix?: "circle" | "square" | "horizontal" | "vertical";
  tiledMode?: "none" | "x" | "y" | "both";
}

export function validateOutlineParams(params: unknown): { valid: boolean; params?: OutlineParams; error?: string } {
  if (typeof params !== "object" || params === null) return { valid: false, error: "Params must be an object" };
  const p = params as Record<string, unknown>;

  const validPlaces = ["inside", "outside"];
  const validMatrices = ["circle", "square", "horizontal", "vertical"];
  const validTiledModes = ["none", "x", "y", "both"];

  if (p.place !== undefined && !validPlaces.includes(p.place as string)) {
    return { valid: false, error: "'place' must be 'inside' or 'outside'" };
  }
  if (p.matrix !== undefined && !validMatrices.includes(p.matrix as string)) {
    return { valid: false, error: "'matrix' must be 'circle', 'square', 'horizontal', or 'vertical'" };
  }
  if (p.tiledMode !== undefined && !validTiledModes.includes(p.tiledMode as string)) {
    return { valid: false, error: "'tiledMode' must be 'none', 'x', 'y', or 'both'" };
  }

  return { valid: true, params: p as unknown as OutlineParams };
}

export function buildOutlineRequest(requestId: string, params: OutlineParams, traceId?: string): AsepriteRequest {
  const request: AsepriteRequest = { request_id: requestId, command: "outline", params: params as unknown as Record<string, unknown> };
  if (traceId) request.trace_id = traceId;
  return request;
}

export function mapOutlineResponse(response: AsepriteResponse): { content: Array<{ type: "text"; text: string }>; isError?: boolean } {
  switch (response.status) {
    case "completed": {
      const d = response.result?.data as { place?: string; matrix?: string } | undefined;
      const details = d?.place && d?.matrix ? ` (place: ${d.place}, matrix: ${d.matrix})` : "";
      return { content: [{ type: "text" as const, text: `Outline completed.${details}` }] };
    }
    case "rejected":
      return { content: [{ type: "text" as const, text: `Request rejected: ${response.error?.code} - ${response.error?.message}` }], isError: true };
    case "failed":
      return { content: [{ type: "text" as const, text: `Outline failed: ${response.error?.message}` }], isError: true };
    default:
      return { content: [{ type: "text" as const, text: "Unknown response status" }], isError: true };
  }
}

export const OutlineRegistration: ToolRegistration<OutlineParams> = {
  name: OutlineDefinition.name,
  description: OutlineDefinition.description,
  inputSchema: OutlineDefinition.inputSchema,
  validateParams: validateOutlineParams,
  buildRequest: buildOutlineRequest,
  mapResponse: mapOutlineResponse,
};
