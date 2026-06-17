/**
 * selection MCP 工具定义
 * 选区操作（全选、反选、取消选择、边界、扩展、收缩）
 */

import { z } from "zod";
import { AsepriteRequest, AsepriteResponse } from "../protocol.js";
import { ToolRegistration } from "../tools-proto.js";

const ACTIONS = ["all", "invert", "deselect", "border", "expand", "contract"] as const;

export const SelectionDefinition = {
  name: "selection",
  description: `Perform selection operations on the current sprite.

Actions:
- all: Select the entire canvas
- invert: Invert the current selection
- deselect: Deselect everything
- border: Convert selection to a border outline (use quantity for thickness)
- expand: Expand selection by quantity pixels
- contract: Contract selection by quantity pixels

Examples:
{ "action": "all" }                    — Select all
{ "action": "invert" }                 — Invert selection
{ "action": "expand", "quantity": 2 }  — Expand by 2px`,
  inputSchema: {
    action: z.enum(ACTIONS).describe("Selection action"),
    quantity: z.number().int().min(1).max(100).optional().describe("Pixel quantity for border/expand/contract (default: 1)"),
  },
};

export interface SelectionParams {
  action: typeof ACTIONS[number];
  quantity?: number;
}

export function validateSelectionParams(params: unknown): { valid: boolean; params?: SelectionParams; error?: string } {
  if (typeof params !== "object" || params === null) return { valid: false, error: "Params must be an object" };
  const p = params as Record<string, unknown>;
  if (!ACTIONS.includes(p.action as typeof ACTIONS[number])) {
    return { valid: false, error: `'action' must be one of: ${ACTIONS.join(", ")}` };
  }
  const invalidActions = ["border", "expand", "contract"];
  if (invalidActions.includes(p.action as string) && p.quantity !== undefined && (typeof p.quantity !== "number" || p.quantity < 1)) {
    return { valid: false, error: "'quantity' must be a positive integer" };
  }
  return { valid: true, params: p as unknown as SelectionParams };
}

export function buildSelectionRequest(requestId: string, params: SelectionParams, traceId?: string): AsepriteRequest {
  const request: AsepriteRequest = { request_id: requestId, command: "selection", params: params as unknown as Record<string, unknown> };
  if (traceId) request.trace_id = traceId;
  return request;
}

export function mapSelectionResponse(response: AsepriteResponse): { content: Array<{ type: "text"; text: string }>; isError?: boolean } {
  switch (response.status) {
    case "completed": {
      const d = response.result?.data as { action?: string } | undefined;
      return { content: [{ type: "text" as const, text: `Selection action '${d?.action ?? "unknown"}' completed.` }] };
    }
    case "rejected":
      return { content: [{ type: "text" as const, text: `Request rejected: ${response.error?.code} - ${response.error?.message}` }], isError: true };
    case "failed":
      return { content: [{ type: "text" as const, text: `Selection failed: ${response.error?.message}` }], isError: true };
    default:
      return { content: [{ type: "text" as const, text: "Unknown response status" }], isError: true };
  }
}

export const SelectionRegistration: ToolRegistration<SelectionParams> = {
  name: SelectionDefinition.name,
  description: SelectionDefinition.description,
  inputSchema: SelectionDefinition.inputSchema,
  validateParams: validateSelectionParams,
  buildRequest: buildSelectionRequest,
  mapResponse: mapSelectionResponse,
};
