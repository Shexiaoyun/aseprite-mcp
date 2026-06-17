/**
 * image_filter MCP 工具定义
 * 对当前 sprite/选区应用滤镜效果
 */

import { z } from "zod";
import { AsepriteRequest, AsepriteResponse } from "../protocol.js";
import { ToolRegistration } from "../tools-proto.js";

const FILTER_TYPES = ["blur", "sharpen", "brightness", "hue", "invert"] as const;

export const ImageFilterDefinition = {
  name: "image_filter",
  description: `Apply image filters to the current sprite or selection.

Supported filter types:
- blur: Gaussian blur (intensity: 1=light, 2+=strong)
- sharpen: Edge sharpening
- brightness: Adjust brightness/contrast (brightness: -100~100, contrast: -100~100)
- hue: Adjust hue/saturation (hue: -180~180, saturation: -100~100)
- invert: Invert all colors

Examples:
{ "type": "blur", "intensity": 1 }
{ "type": "brightness", "brightness": 30 }
{ "type": "invert" }`,
  inputSchema: {
    type: z.enum(FILTER_TYPES).describe("Filter type"),
    intensity: z.number().int().min(1).max(10).optional().describe("Blur/sharpen intensity (1=light, default: 1)"),
    brightness: z.number().min(-100).max(100).optional().describe("Brightness adjustment (-100~100)"),
    contrast: z.number().min(-100).max(100).optional().describe("Contrast adjustment (-100~100)"),
    saturation: z.number().min(-100).max(100).optional().describe("Saturation adjustment (-100~100)"),
    hue: z.number().min(-180).max(180).optional().describe("Hue shift (-180~180 degrees)"),
    lightness: z.number().min(-100).max(100).optional().describe("Lightness adjustment (-100~100)"),
  },
};

export interface ImageFilterParams {
  type: typeof FILTER_TYPES[number];
  intensity?: number;
  brightness?: number;
  contrast?: number;
  saturation?: number;
  hue?: number;
  lightness?: number;
}

export function validateImageFilterParams(params: unknown): { valid: boolean; params?: ImageFilterParams; error?: string } {
  if (typeof params !== "object" || params === null) return { valid: false, error: "Params must be an object" };
  const p = params as Record<string, unknown>;
  if (!FILTER_TYPES.includes(p.type as typeof FILTER_TYPES[number])) {
    return { valid: false, error: `'type' must be one of: ${FILTER_TYPES.join(", ")}` };
  }
  return { valid: true, params: p as unknown as ImageFilterParams };
}

export function buildImageFilterRequest(requestId: string, params: ImageFilterParams, traceId?: string): AsepriteRequest {
  const request: AsepriteRequest = { request_id: requestId, command: "image_filter", params: params as unknown as Record<string, unknown> };
  if (traceId) request.trace_id = traceId;
  return request;
}

export function mapImageFilterResponse(response: AsepriteResponse): { content: Array<{ type: "text"; text: string }>; isError?: boolean } {
  switch (response.status) {
    case "completed": {
      const d = response.result?.data as { type?: string } | undefined;
      return { content: [{ type: "text" as const, text: `Filter applied: ${d?.type ?? "unknown"}` }] };
    }
    case "rejected":
      return { content: [{ type: "text" as const, text: `Request rejected: ${response.error?.code} - ${response.error?.message}` }], isError: true };
    case "failed":
      return { content: [{ type: "text" as const, text: `Filter failed: ${response.error?.message}` }], isError: true };
    default:
      return { content: [{ type: "text" as const, text: "Unknown response status" }], isError: true };
  }
}

export const ImageFilterRegistration: ToolRegistration<ImageFilterParams> = {
  name: ImageFilterDefinition.name,
  description: ImageFilterDefinition.description,
  inputSchema: ImageFilterDefinition.inputSchema,
  validateParams: validateImageFilterParams,
  buildRequest: buildImageFilterRequest,
  mapResponse: mapImageFilterResponse,
};
