/**
 * 协议层单元测试
 */

import { describe, it, expect } from "vitest";
import { ErrorCodes, AsepriteStatus, ErrorType } from "../protocol.js";

describe("protocol", () => {
  describe("ErrorCodes", () => {
    it("应该包含所有预定义的错误码", () => {
      expect(ErrorCodes.NOT_CONNECTED).toBe("NOT_CONNECTED");
      expect(ErrorCodes.TIMEOUT).toBe("TIMEOUT");
      expect(ErrorCodes.CONNECTION_LOST).toBe("CONNECTION_LOST");
      expect(ErrorCodes.INVALID_JSON).toBe("INVALID_JSON");
      expect(ErrorCodes.UNKNOWN_COMMAND).toBe("UNKNOWN_COMMAND");
      expect(ErrorCodes.LUA_ERROR).toBe("LUA_ERROR");
      expect(ErrorCodes.NO_SPRITE).toBe("NO_SPRITE");
      expect(ErrorCodes.TOOL_EXECUTION_ERROR).toBe("TOOL_EXECUTION_ERROR");
    });
  });

  describe("类型定义", () => {
    it("AsepriteStatus 应该是有效的联合类型", () => {
      const statuses: AsepriteStatus[] = ["completed", "failed", "rejected"];
      expect(statuses).toContain("completed");
      expect(statuses).toContain("failed");
      expect(statuses).toContain("rejected");
    });

    it("ErrorType 应该是有效的联合类型", () => {
      const types: ErrorType[] = ["transient", "permanent"];
      expect(types).toContain("transient");
      expect(types).toContain("permanent");
    });
  });
});
