/**
 * flip MCP 工具定义
 * 翻转/镜像当前 sprite 或选区
 */

import { z } from "zod";
import { AsepriteRequest, AsepriteResponse } from "../protocol.js";
import { ToolRegistration } from "../tools-proto.js";

export const FlipDefinition = {
  name: "flip",
  description: `Flip (mirror) the current sprite or selection.

Parameters:
- direction: "horizontal" | "vertical"

Examples:
{ "direction": "horizontal" }  — Flip left-to-right
{ "direction": "vertical" }    — Flip top-to-bottom`,
  inputSchema: {
    direction: z.enum(["horizontal", "vertical"]).describe("Flip direction"),
  },
};

export interface FlipParams {
  direction: "horizontal" | "vertical";
}

export function validateFlipParams(params: unknown): { valid: boolean; params?: FlipParams; error?: string } {
  if (typeof params !== "object" || params === null) return { valid: false, error: "Params must be an object" };
  const p = params as Record<string, unknown>;
  if (p.direction !== "horizontal" && p.direction !== "vertical") return { valid: false, error: "'direction' must be 'horizontal' or 'vertical'" };
  return { valid: true, params: { direction: p.direction } };
}

export function buildFlipRequest(requestId: string, params: FlipParams, traceId?: string): AsepriteRequest {
  const request: AsepriteRequest = { request_id: requestId, command: "flip", params: params as unknown as Record<string, unknown> };
  if (traceId) request.trace_id = traceId;
  return request;
}

export function mapFlipResponse(response: AsepriteResponse): { content: Array<{ type: "text"; text: string }>; isError?: boolean } {
  switch (response.status) {
    case "completed": {
      const dir = (response.result?.data as { direction?: string })?.direction ?? "unknown";
      return { content: [{ type: "text" as const, text: `Flip completed: ${dir}` }] };
    }
    case "rejected":
      return { content: [{ type: "text" as const, text: `Request rejected: ${response.error?.code} - ${response.error?.message}` }], isError: true };
    case "failed":
      return { content: [{ type: "text" as const, text: `Flip failed: ${response.error?.message}` }], isError: true };
    default:
      return { content: [{ type: "text" as const, text: "Unknown response status" }], isError: true };
  }
}

export const FlipRegistration: ToolRegistration<FlipParams> = {
  name: FlipDefinition.name,
  description: FlipDefinition.description,
  inputSchema: FlipDefinition.inputSchema,
  validateParams: validateFlipParams,
  buildRequest: buildFlipRequest,
  mapResponse: mapFlipResponse,
};
