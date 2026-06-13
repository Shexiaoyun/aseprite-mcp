/**
 * use_tool MCP 工具定义
 * 
 * 注册 use_tool 工具到 MCP Server，处理参数验证和响应映射
 */

import { AsepriteRequest, AsepriteResponse, ErrorCodes } from "../protocol.js";
import {
  UseToolParams,
  SUPPORTED_TOOLS,
  INK_MODES,
  isValidValue,
  InkType,
} from "../tools-proto.js";

/**
 * MCP Tool 定义（符合 MCP SDK 格式）
 */
export const UseToolDefinition = {
  name: "use_tool",
  description: `Execute a drawing tool in Aseprite at specified coordinates.

This tool allows AI to perform pixel art operations like drawing, erasing, filling, etc.
The tool simulates mouse/pen movements using a series of points.

Supported tools:
- Drawing: pencil, eraser, paint_bucket, line, rectangle, filled_rectangle, ellipse, filled_ellipse, contour, polygon, blur, jumble, spray
- Selection: rectangular_marquee, elliptical_marquee, lasso, polygonal_lasso, magic_wand
- Utility: eyedropper, zoom, hand, move, slice, gradient, curve

Examples:
1. Draw a red pixel at (10, 10):
   { "tool": "pencil", "points": [{"x": 10, "y": 10}], "color": {"r": 255, "g": 0, "b": 0} }

2. Draw a line from (0, 0) to (50, 50):
   { "tool": "line", "points": [{"x": 0, "y": 0}, {"x": 50, "y": 50}] }

3. Fill area at (20, 20) with blue:
   { "tool": "paint_bucket", "points": [{"x": 20, "y": 20}], "color": {"r": 0, "g": 0, "b": 255} }

Note: Requires an active sprite to be open in Aseprite.`,
  
  inputSchema: {
    type: "object" as const,
    properties: {
      tool: {
        type: "string",
        description: "Tool ID to use (e.g., 'pencil', 'eraser', 'paint_bucket'). Defaults to current tool if not specified.",
        enum: SUPPORTED_TOOLS,
      },
      points: {
        type: "array",
        description: "Array of coordinates defining the drawing path. Required.",
        items: {
          type: "object",
          properties: {
            x: { type: "number", description: "X coordinate" },
            y: { type: "number", description: "Y coordinate" },
          },
          required: ["x", "y"],
        },
      },
      color: {
        type: "object",
        description: "Foreground color (RGBA). Defaults to current foreground color.",
        properties: {
          r: { type: "number", minimum: 0, maximum: 255 },
          g: { type: "number", minimum: 0, maximum: 255 },
          b: { type: "number", minimum: 0, maximum: 255 },
          a: { type: "number", minimum: 0, maximum: 255, default: 255 },
        },
        required: ["r", "g", "b"],
      },
      bgColor: {
        type: "object",
        description: "Background color (RGBA). Defaults to current background color.",
        properties: {
          r: { type: "number", minimum: 0, maximum: 255 },
          g: { type: "number", minimum: 0, maximum: 255 },
          b: { type: "number", minimum: 0, maximum: 255 },
          a: { type: "number", minimum: 0, maximum: 255, default: 255 },
        },
        required: ["r", "g", "b"],
      },
      brush: {
        oneOf: [
          { type: "string", description: "Brush type name" },
          { type: "number", description: "Brush size" },
        ],
        description: "Brush type or size",
      },
      opacity: {
        type: "number",
        minimum: 0,
        maximum: 255,
        default: 255,
        description: "Opacity (0-255)",
      },
      tolerance: {
        type: "number",
        minimum: 0,
        maximum: 255,
        default: 0,
        description: "Tolerance for selection tools like magic_wand (0-255)",
      },
      contiguous: {
        type: "boolean",
        default: true,
        description: "Whether selection should be contiguous (for magic_wand)",
      },
      ink: {
        type: "string",
        enum: [...INK_MODES],
        description: "Ink blending mode: simple (0), alpha_compositing (1), copy_color (2), lock_alpha (3), shading (4)",
      },
    },
    required: ["points"],
  },
};

/**
 * 验证 use_tool 参数
 * @param params 原始参数
 * @returns 验证结果
 */
export function validateUseToolParams(params: unknown): {
  valid: boolean;
  params?: UseToolParams;
  error?: string;
} {
  if (typeof params !== "object" || params === null) {
    return { valid: false, error: "Params must be an object" };
  }

  const p = params as Record<string, unknown>;

  // 验证 points（必填）
  if (!p.points) {
    return { valid: false, error: "'points' is required" };
  }

  if (!Array.isArray(p.points) || p.points.length === 0) {
    return { valid: false, error: "'points' must be a non-empty array" };
  }

  // 验证每个 point
  for (let i = 0; i < p.points.length; i++) {
    const pt = p.points[i];
    if (typeof pt !== "object" || pt === null) {
      return { valid: false, error: `Point at index ${i} must be an object` };
    }
    const point = pt as Record<string, unknown>;
    if (typeof point.x !== "number" || typeof point.y !== "number") {
      return { valid: false, error: `Point at index ${i} must have numeric x and y coordinates` };
    }
  }

  // 验证 tool（如果提供）
  if (p.tool !== undefined && !isValidValue(p.tool, SUPPORTED_TOOLS)) {
    return {
      valid: false,
      error: `Invalid tool '${p.tool}'. Supported: ${SUPPORTED_TOOLS.join(", ")}`,
    };
  }

  // 验证 color（如果提供）
  if (p.color !== undefined) {
    const colorValid = validateColor(p.color, "color");
    if (colorValid.error) {
      return colorValid;
    }
  }

  // 验证 bgColor（如果提供）
  if (p.bgColor !== undefined) {
    const bgColorValid = validateColor(p.bgColor, "bgColor");
    if (bgColorValid.error) {
      return bgColorValid;
    }
  }

  // 验证数值范围
  if (p.opacity !== undefined && (typeof p.opacity !== "number" || p.opacity < 0 || p.opacity > 255)) {
    return { valid: false, error: "'opacity' must be a number between 0 and 255" };
  }

  if (p.tolerance !== undefined && (typeof p.tolerance !== "number" || p.tolerance < 0 || p.tolerance > 255)) {
    return { valid: false, error: "'tolerance' must be a number between 0 and 255" };
  }

  // 参数验证通过，构造最终参数对象
  const validatedParams: UseToolParams = {
    points: p.points as UseToolParams["points"],
  };

  if (p.tool) validatedParams.tool = p.tool;
  if (p.color) validatedParams.color = p.color as UseToolParams["color"];
  if (p.bgColor) validatedParams.bgColor = p.bgColor as UseToolParams["bgColor"];
  if (p.brush !== undefined) validatedParams.brush = p.brush as UseToolParams["brush"];
  if (p.opacity !== undefined) validatedParams.opacity = p.opacity;
  if (p.tolerance !== undefined) validatedParams.tolerance = p.tolerance;

  // 验证 contiguous（如果提供）
  if (p.contiguous !== undefined) {
    if (typeof p.contiguous !== "boolean") {
      return { valid: false, error: "'contiguous' must be a boolean" };
    }
    validatedParams.contiguous = p.contiguous;
  }

  // 验证 ink（如果提供）
  if (p.ink !== undefined && !isValidValue(p.ink, INK_MODES)) {
    return {
      valid: false,
      error: `'ink' must be one of: ${INK_MODES.join(", ")}`,
    };
  }
  if (p.ink) {
    validatedParams.ink = p.ink;
  }

  return { valid: true, params: validatedParams };
}

/**
 * 验证颜色对象
 */
function validateColor(color: unknown, fieldName: string): { valid: boolean; error?: string } {
  if (typeof color !== "object" || color === null) {
    return { valid: false, error: `'${fieldName}' must be an object` };
  }

  const c = color as Record<string, unknown>;

  if (typeof c.r !== "number" || c.r < 0 || c.r > 255) {
    return { valid: false, error: `'${fieldName}.r' must be a number between 0 and 255` };
  }
  if (typeof c.g !== "number" || c.g < 0 || c.g > 255) {
    return { valid: false, error: `'${fieldName}.g' must be a number between 0 and 255` };
  }
  if (typeof c.b !== "number" || c.b < 0 || c.b > 255) {
    return { valid: false, error: `'${fieldName}.b' must be a number between 0 and 255` };
  }
  if (c.a !== undefined && (typeof c.a !== "number" || c.a < 0 || c.a > 255)) {
    return { valid: false, error: `'${fieldName}.a' must be a number between 0 and 255` };
  }

  return { valid: true };
}

/**
 * 将 AsepriteResponse 映射为 MCP CallToolResult 内容
 * @param response Aseprite 响应
 * @returns MCP 工具结果
 */
export function mapResponseToMcpResult(response: AsepriteResponse): {
  content: Array<{ type: "text"; text: string }>;
  isError?: boolean;
} {
  switch (response.status) {
    case "completed":
      if (response.result?.success) {
        return {
          content: [
            {
              type: "text" as const,
              text: `Tool executed successfully.${response.result.data ? ` Data: ${JSON.stringify(response.result.data)}` : ""}`,
            },
          ],
        };
      }
      // 业务失败（理论上 v0.1 不会走到这里，因为业务错误会返回 rejected）
      return {
        content: [
          {
            type: "text" as const,
            text: `Tool execution failed: ${response.error?.message || "Unknown business error"}`,
          },
        ],
        isError: true,
      };

    case "rejected":
      return {
        content: [
          {
            type: "text" as const,
            text: `Request rejected: ${response.error?.code || "UNKNOWN"} - ${response.error?.message || "No additional information"}`,
          },
        ],
        isError: true,
      };

    case "failed":
      return {
        content: [
          {
            type: "text" as const,
            text: `Execution failed: ${response.error?.code || "UNKNOWN"} - ${response.error?.message || "No additional information"}${response.error?.retryable ? ` (Retryable after ${response.error?.retry_after_seconds || 0}s)` : ""}`,
          },
        ],
        isError: true,
      };

    default:
      return {
        content: [
          {
            type: "text" as const,
            text: `Unknown response status: ${(response as { status: string }).status}`,
          },
        ],
        isError: true,
      };
  }
}

/**
 * 构造 Aseprite 请求
 * @param requestId 请求 ID
 * @param params 验证后的参数
 * @returns AsepriteRequest
 */
export function buildAsepriteRequest(
  requestId: string,
  params: UseToolParams
): AsepriteRequest {
  return {
    request_id: requestId,
    command: "use_tool",
    params: params as unknown as Record<string, unknown>,
  };
}
