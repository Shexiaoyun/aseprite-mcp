/**
 * 工具类型单元测试
 */

import { describe, it, expect } from "vitest";
import {
  isValidValue,
  isValidTool,
  SUPPORTED_TOOLS,
  INK_MODES,
  ColorDef,
  Point,
} from "../tools-proto.js";

describe("tools-proto", () => {
  describe("isValidValue", () => {
    it("应该验证值是否在白名单内", () => {
      const allowed = ["a", "b", "c"] as const;
      expect(isValidValue("a", allowed)).toBe(true);
      expect(isValidValue("b", allowed)).toBe(true);
      expect(isValidValue("d", allowed)).toBe(false);
    });

    it("应该拒绝非字符串值", () => {
      const allowed = ["a", "b"] as const;
      expect(isValidValue(123, allowed)).toBe(false);
      expect(isValidValue(null, allowed)).toBe(false);
      expect(isValidValue(undefined, allowed)).toBe(false);
      expect(isValidValue({}, allowed)).toBe(false);
    });

    it("应该正确处理 SUPPORTED_TOOLS", () => {
      expect(isValidValue("pencil", SUPPORTED_TOOLS)).toBe(true);
      expect(isValidValue("invalid_tool", SUPPORTED_TOOLS)).toBe(false);
    });

    it("应该正确处理 INK_MODES", () => {
      expect(isValidValue("simple", INK_MODES)).toBe(true);
      expect(isValidValue("alpha_compositing", INK_MODES)).toBe(true);
      expect(isValidValue("invalid_ink", INK_MODES)).toBe(false);
    });
  });

  describe("isValidTool", () => {
    it("应该识别有效的工具", () => {
      expect(isValidTool("pencil")).toBe(true);
      expect(isValidTool("eraser")).toBe(true);
      expect(isValidTool("paint_bucket")).toBe(true);
    });

    it("应该拒绝无效的工具", () => {
      expect(isValidTool("invalid")).toBe(false);
      expect(isValidTool("")).toBe(false);
    });
  });

  describe("ColorDef", () => {
    it("应该接受有效的颜色定义", () => {
      const color: ColorDef = { r: 255, g: 0, b: 0 };
      expect(color.r).toBe(255);
      expect(color.g).toBe(0);
      expect(color.b).toBe(0);
    });

    it("应该支持可选的 alpha 通道", () => {
      const color: ColorDef = { r: 255, g: 0, b: 0, a: 128 };
      expect(color.a).toBe(128);
    });
  });

  describe("Point", () => {
    it("应该接受有效的点坐标", () => {
      const point: Point = { x: 10, y: 20 };
      expect(point.x).toBe(10);
      expect(point.y).toBe(20);
    });
  });
});
