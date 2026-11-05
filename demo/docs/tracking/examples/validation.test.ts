import { describe, expect, it } from "vitest";
import { parseProperties, validateInterval } from "./validation";

describe("Tracking 示例输入", () => {
  it("拒绝数组、空值和非法 JSON，避免开始心跳后才发现参数无效", () => {
    for (const value of ["[]", "null", "1", "{", '"text"']) {
      expect(() => parseProperties(value)).toThrow();
    }
    expect(parseProperties('{"taskId":1,"nested":{"valid":true}}')).toEqual({
      taskId: 1,
      nested: { valid: true },
    });
  });

  it("拒绝缺省、非有限、非正数和溢出间隔，允许合法的 SDK 边界", () => {
    for (const value of [null, 0, -1, NaN, Infinity, 2147483648]) {
      expect(() => validateInterval(value)).toThrow();
    }
    expect(validateInterval(1)).toBe(1);
    expect(validateInterval(2147483647)).toBe(2147483647);
  });
});
