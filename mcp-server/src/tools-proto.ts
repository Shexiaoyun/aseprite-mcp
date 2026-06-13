/**
 * 工具类型定义
 *
 * 职责：定义 Aseprite 工具的通用类型和常量
 * 可被多个具体工具实现复用
 */

// ── 通用类型 ──

/**
 * RGBA 颜色定义
 * 对应 Aseprite Color 构造参数
 */
export interface ColorDef {
  r: number;  // 0-255
  g: number;  // 0-255
  b: number;  // 0-255
  a?: number; // 0-255，默认 255
}

/**
 * 2D 坐标点
 * 对应 Aseprite Point 构造参数
 */
export interface Point {
  x: number;
  y: number;
}

// ── 墨水模式类型 ──

/**
 * 墨水模式类型
 * 对应 Ink 类型: 0, 1, 2, 3, 4
 */
export type InkType = "simple" | "alpha_compositing" | "copy_color" | "lock_alpha" | "shading";

/**
 * 墨水模式白名单
 */
export const INK_MODES: readonly InkType[] = [
  "simple",
  "alpha_compositing",
  "copy_color",
  "lock_alpha",
  "shading",
] as const;

// ── 通用验证工具 ──

/**
 * 通用有效值验证函数
 * 用于验证值是否在允许的白名单内
 * 
 * @param value 待验证的值
 * @param allowed 允许的值数组（readonly 数组）
 * @returns 是否为有效值（类型守卫）
 * 
 * @example
 * const MODES = ["a", "b", "c"] as const;
 * if (isValidValue(value, MODES)) { ... }
 */
export function isValidValue<T extends string>(
  value: unknown,
  allowed: readonly T[]
): value is T {
  return typeof value === "string" && allowed.includes(value as T);
}

// ── 工具名称白名单 ──

/**
 * 支持的 Aseprite 工具 ID 列表
 * 用于 TS 层前置校验和 MCP schema 枚举
 * 
 * 来源: api/app.md
 */
export const SUPPORTED_TOOLS = [
  // 绘图工具
  "pencil",
  "eraser",
  "paint_bucket",
  "line",
  "rectangle",
  "filled_rectangle",
  "ellipse",
  "filled_ellipse",
  "contour",
  "polygon",
  "blur",
  "jumble",
  "spray",
  // 选择工具
  "rectangular_marquee",
  "elliptical_marquee",
  "lasso",
  "polygonal_lasso",
  "magic_wand",
  // 辅助工具
  "eyedropper",
  "zoom",
  "hand",
  "move",
  "slice",
  "gradient",
  "curve",
] as const;

export type SupportedTool = (typeof SUPPORTED_TOOLS)[number];

/**
 * 检查工具 ID 是否有效
 * @deprecated 使用 isValidValue(p.tool, SUPPORTED_TOOLS) 替代
 */
export function isValidTool(tool: string): tool is SupportedTool {
  return SUPPORTED_TOOLS.includes(tool as SupportedTool);
}

// ── use_tool 参数定义 ──

/**
 * use_tool 命令参数
 * 
 * 对应 Aseprite API: app.useTool(options)
 * 文档: https://github.com/aseprite/api/blob/main/api/app.md#appusetool
 */
export interface UseToolParams {
  /** 
   * 工具 ID 字符串
   * 默认取当前 app.tool
   */
  tool?: SupportedTool;
  
  /**
   * 绘图轨迹点数组，必填
   * 模拟鼠标/画笔移动轨迹
   */
  points: Point[];
  
  /**
   * 前景色，默认取 app.fgColor
   */
  color?: ColorDef;
  
  /**
   * 背景色，默认取 app.bgColor
   */
  bgColor?: ColorDef;
  
  /**
   * 笔刷类型或大小
   * 可以是笔刷名称字符串或笔刷大小数字
   */
  brush?: string | number;
  
  /**
   * 不透明度，0-255，默认 255
   */
  opacity?: number;
  
  /**
   * 容差值，0-255，默认 0
   * 主要用于 magic_wand 等选择工具
   */
  tolerance?: number;
  
  /**
   * 是否连续选择，默认 true
   * 用于 magic_wand 等工具
   */
  contiguous?: boolean;
  
  /**
   * 墨水模式
   * 可选值: "simple", "alpha_compositing", "copy_color", "lock_alpha", "shading"
   */
  ink?: InkType;
}
