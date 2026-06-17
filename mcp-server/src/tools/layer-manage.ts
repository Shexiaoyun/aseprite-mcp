/**
 * layer_manage MCP 工具定义
 * 图层管理操作（新建、复制、删除、合并、可见性切换、属性设置等）
 *
 * 基于 Aseprite API:
 * - app.command.NewLayer: https://github.com/aseprite/api/blob/main/api/command/NewLayer.md
 * - Layer object: https://github.com/aseprite/api/blob/main/api/layer.md
 */

import { z } from "zod";
import { AsepriteRequest, AsepriteResponse } from "../protocol.js";
import { ToolRegistration } from "../tools-proto.js";

const ACTIONS = [
  "new", "new_group", "duplicate", "remove", "merge",
  "toggle_visibility", "lock_toggle",
  "set_name", "set_opacity", "set_blend_mode",
  "flatten", "layer_from_bg",
] as const;

const BLEND_MODES = [
  "NORMAL", "MULTIPLY", "SCREEN", "OVERLAY",
  "DARKEN", "LIGHTEN", "COLOR_DODGE", "COLOR_BURN",
  "HARD_LIGHT", "SOFT_LIGHT", "DIFFERENCE", "EXCLUSION",
  "HSL_HUE", "HSL_SATURATION", "HSL_COLOR", "HSL_LUMINOSITY",
  "ADDITION", "SUBTRACT", "DIVIDE",
] as const;

export const LayerManageDefinition = {
  name: "layer_manage",
  description: `Manage layers in the current sprite.

Actions:
- new: Create a new layer (supports additional params: name, group, reference, tilemap, top, before)
- new_group: Create a new group layer
- duplicate: Duplicate the current layer
- remove: Remove the current layer
- merge: Merge current layer down
- toggle_visibility: Toggle visibility of the current layer
- lock_toggle: Toggle lock state of the current layer
- set_name: Set the name of the current layer (requires: name)
- set_opacity: Set opacity of the current layer (requires: opacity, 0-255)
- set_blend_mode: Set blend mode of the current layer (requires: blendMode)
- flatten: Flatten all layers into one
- layer_from_bg: Convert background layer to regular layer

Examples:
{ "action": "new", "name": "my-layer" }
{ "action": "new", "group": true, "name": "group-layer" }
{ "action": "set_name", "name": "renamed-layer" }
{ "action": "set_opacity", "opacity": 128 }
{ "action": "set_blend_mode", "blendMode": "MULTIPLY" }`,
  inputSchema: {
    action: z.enum(ACTIONS).describe("Layer action"),
    name: z.string().optional().describe("Layer name (for: new, set_name)"),
    opacity: z.number().int().min(0).max(255).optional().describe("Layer opacity 0-255 (for: set_opacity)"),
    blendMode: z.enum(BLEND_MODES).optional().describe("Blend mode (for: set_blend_mode, new)"),
    group: z.boolean().optional().describe("Create as group layer (for: new)"),
    reference: z.boolean().optional().describe("Create as reference layer (for: new)"),
    tilemap: z.boolean().optional().describe("Create as tilemap layer (for: new)"),
    top: z.boolean().optional().describe("Place layer at top of stack (for: new)"),
    before: z.boolean().optional().describe("Place before current layer (for: new)"),
  },
};

export interface LayerManageParams {
  action: typeof ACTIONS[number];
  name?: string;
  opacity?: number;
  blendMode?: typeof BLEND_MODES[number];
  group?: boolean;
  reference?: boolean;
  tilemap?: boolean;
  top?: boolean;
  before?: boolean;
}

export function validateLayerManageParams(params: unknown): { valid: boolean; params?: LayerManageParams; error?: string } {
  if (typeof params !== "object" || params === null) return { valid: false, error: "Params must be an object" };
  const p = params as Record<string, unknown>;
  if (!ACTIONS.includes(p.action as typeof ACTIONS[number])) {
    return { valid: false, error: `'action' must be one of: ${ACTIONS.join(", ")}` };
  }
  return { valid: true, params: p as unknown as LayerManageParams };
}

export function buildLayerManageRequest(requestId: string, params: LayerManageParams, traceId?: string): AsepriteRequest {
  const request: AsepriteRequest = { request_id: requestId, command: "layer_manage", params: params as unknown as Record<string, unknown> };
  if (traceId) request.trace_id = traceId;
  return request;
}

export function mapLayerManageResponse(response: AsepriteResponse): { content: Array<{ type: "text"; text: string }>; isError?: boolean } {
  switch (response.status) {
    case "completed": {
      const d = response.result?.data as { action?: string; currentLayer?: Record<string, unknown> } | undefined;
      const layerJson = d?.currentLayer ? ` ${JSON.stringify(d.currentLayer)}` : "";
      return { content: [{ type: "text" as const, text: `Layer '${d?.action ?? "unknown"}' completed.${layerJson}` }] };
    }
    case "rejected":
      return { content: [{ type: "text" as const, text: `Request rejected: ${response.error?.code} - ${response.error?.message}` }], isError: true };
    case "failed":
      return { content: [{ type: "text" as const, text: `Layer action failed: ${response.error?.message}` }], isError: true };
    default:
      return { content: [{ type: "text" as const, text: "Unknown response status" }], isError: true };
  }
}

export const LayerManageRegistration: ToolRegistration<LayerManageParams> = {
  name: LayerManageDefinition.name,
  description: LayerManageDefinition.description,
  inputSchema: LayerManageDefinition.inputSchema,
  validateParams: validateLayerManageParams,
  buildRequest: buildLayerManageRequest,
  mapResponse: mapLayerManageResponse,
};
