/**
 * frame_manage MCP 工具定义
 * 帧管理操作（新建、删除、跳转、反转）
 */

import { z } from "zod";
import { AsepriteRequest, AsepriteResponse } from "../protocol.js";
import { ToolRegistration } from "../tools-proto.js";

const ACTIONS = ["new", "remove", "goto_next", "goto_prev", "goto_first", "goto_last", "reverse"] as const;

export const FrameManageDefinition = {
  name: "frame_manage",
  description: `Manage animation frames in the current sprite.

Actions:
- new: Create a new frame
- remove: Remove the current frame
- goto_next: Go to the next frame
- goto_prev: Go to the previous frame
- goto_first: Go to the first frame
- goto_last: Go to the last frame
- reverse: Reverse the order of all frames

Examples:
{ "action": "new" }         — Create a new frame
{ "action": "goto_next" }   — Move to next frame
{ "action": "reverse" }     — Reverse all frames`,
  inputSchema: {
    action: z.enum(ACTIONS).describe("Frame action"),
  },
};

export interface FrameManageParams {
  action: typeof ACTIONS[number];
}

export function validateFrameManageParams(params: unknown): { valid: boolean; params?: FrameManageParams; error?: string } {
  if (typeof params !== "object" || params === null) return { valid: false, error: "Params must be an object" };
  const p = params as Record<string, unknown>;
  if (!ACTIONS.includes(p.action as typeof ACTIONS[number])) {
    return { valid: false, error: `'action' must be one of: ${ACTIONS.join(", ")}` };
  }
  return { valid: true, params: { action: p.action as FrameManageParams["action"] } };
}

export function buildFrameManageRequest(requestId: string, params: FrameManageParams, traceId?: string): AsepriteRequest {
  const request: AsepriteRequest = { request_id: requestId, command: "frame_manage", params: params as unknown as Record<string, unknown> };
  if (traceId) request.trace_id = traceId;
  return request;
}

export function mapFrameManageResponse(response: AsepriteResponse): { content: Array<{ type: "text"; text: string }>; isError?: boolean } {
  switch (response.status) {
    case "completed": {
      const d = response.result?.data as { action?: string; frame?: { frameNumber: number; frameCount: number } } | undefined;
      const frameInfo = d?.frame ? ` (frame ${d.frame.frameNumber}/${d.frame.frameCount})` : "";
      return { content: [{ type: "text" as const, text: `Frame '${d?.action ?? "unknown"}' completed.${frameInfo}` }] };
    }
    case "rejected":
      return { content: [{ type: "text" as const, text: `Request rejected: ${response.error?.code} - ${response.error?.message}` }], isError: true };
    case "failed":
      return { content: [{ type: "text" as const, text: `Frame action failed: ${response.error?.message}` }], isError: true };
    default:
      return { content: [{ type: "text" as const, text: "Unknown response status" }], isError: true };
  }
}

export const FrameManageRegistration: ToolRegistration<FrameManageParams> = {
  name: FrameManageDefinition.name,
  description: FrameManageDefinition.description,
  inputSchema: FrameManageDefinition.inputSchema,
  validateParams: validateFrameManageParams,
  buildRequest: buildFrameManageRequest,
  mapResponse: mapFrameManageResponse,
};
