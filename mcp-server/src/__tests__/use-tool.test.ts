/**
 * use_tool 逻辑单元测试
 */

import { describe, it, expect } from "vitest";
import {
  validateUseToolParams,
  mapResponseToMcpResult,
  buildAsepriteRequest,
} from "../tools/use-tool.js";
import { AsepriteResponse } from "../protocol.js";

describe("use-tool", () => {
  describe("validateUseToolParams", () => {
    it("应该验证 points 必填", () => {
      const result = validateUseToolParams({});
      expect(result.valid).toBe(false);
      expect(result.error).toContain("points");
    });

    it("应该验证 points 非空数组", () => {
      const result = validateUseToolParams({ points: [] });
      expect(result.valid).toBe(false);
      expect(result.error).toContain("non-empty");
    });

    it("应该验证每个 point 有 x 和 y", () => {
      const result = validateUseToolParams({
        points: [{ x: 0, y: 0 }, { x: "invalid" }],
      });
      expect(result.valid).toBe(false);
      expect(result.error).toContain("index 1");
    });

    it("应该接受有效的参数", () => {
      const result = validateUseToolParams({
        points: [{ x: 0, y: 0 }],
        tool: "pencil",
        color: { r: 255, g: 0, b: 0 },
      });
      expect(result.valid).toBe(true);
      expect(result.params).toBeDefined();
      expect(result.params!.tool).toBe("pencil");
    });

    it("应该验证 tool 有效性", () => {
      const result = validateUseToolParams({
        points: [{ x: 0, y: 0 }],
        tool: "invalid_tool",
      });
      expect(result.valid).toBe(false);
      expect(result.error).toContain("Invalid tool");
    });

    it("应该验证 color RGB 范围", () => {
      const result = validateUseToolParams({
        points: [{ x: 0, y: 0 }],
        color: { r: 300, g: 0, b: 0 },
      });
      expect(result.valid).toBe(false);
      expect(result.error).toContain("r");
    });

    it("应该验证 ink 有效性", () => {
      const result = validateUseToolParams({
        points: [{ x: 0, y: 0 }],
        ink: "invalid_ink",
      });
      expect(result.valid).toBe(false);
      expect(result.error).toContain("ink");
    });

    it("应该验证 contiguous 是 boolean", () => {
      const result = validateUseToolParams({
        points: [{ x: 0, y: 0 }],
        contiguous: "true",
      });
      expect(result.valid).toBe(false);
      expect(result.error).toContain("contiguous");
    });

    it("应该接受有效的 ink 值", () => {
      const result = validateUseToolParams({
        points: [{ x: 0, y: 0 }],
        ink: "alpha_compositing",
      });
      expect(result.valid).toBe(true);
      expect(result.params!.ink).toBe("alpha_compositing");
    });
  });

  describe("mapResponseToMcpResult", () => {
    it("应该映射 completed 成功响应", () => {
      const response: AsepriteResponse = {
        request_id: "test-1",
        status: "completed",
        result: { success: true, data: { pixel: "drawn" } },
      };
      const result = mapResponseToMcpResult(response);
      expect(result.isError).toBeUndefined();
      expect(result.content[0].text).toContain("successfully");
    });

    it("应该映射 rejected 响应为错误", () => {
      const response: AsepriteResponse = {
        request_id: "test-2",
        status: "rejected",
        error: {
          code: "NO_SPRITE",
          message: "No active sprite",
          type: "permanent",
          retryable: false,
        },
      };
      const result = mapResponseToMcpResult(response);
      expect(result.isError).toBe(true);
      expect(result.content[0].text).toContain("rejected");
    });

    it("应该映射 failed 响应为错误", () => {
      const response: AsepriteResponse = {
        request_id: "test-3",
        status: "failed",
        error: {
          code: "TIMEOUT",
          message: "Request timeout",
          type: "transient",
          retryable: true,
          retry_after_seconds: 5,
        },
      };
      const result = mapResponseToMcpResult(response);
      expect(result.isError).toBe(true);
      expect(result.content[0].text).toContain("Retryable");
    });
  });

  describe("buildAsepriteRequest", () => {
    it("应该构造有效的请求对象", () => {
      const params = {
        points: [{ x: 10, y: 20 }],
        tool: "pencil" as const,
      };
      const request = buildAsepriteRequest("req-123", params);
      expect(request.request_id).toBe("req-123");
      expect(request.command).toBe("use_tool");
      expect(request.params.points).toEqual([{ x: 10, y: 20 }]);
    });
  });
});
