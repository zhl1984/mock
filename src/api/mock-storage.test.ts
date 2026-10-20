import { beforeEach, describe, expect, it, vi } from "vitest";
import { readMockStorage, writeMockStorage } from "./mock-storage";

/** 测试业务记录校验，避免把损坏存储当有效数组。 */
function isNames(value: unknown): value is string[] {
  return (
    Array.isArray(value) && value.every((item) => typeof item === "string")
  );
}
beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.restoreAllMocks();
});
describe("mock 本地存储", () => {
  it("保存空集合后重开会话仍读取空集合", () => {
    writeMockStorage("test-mock", []);
    sessionStorage.clear();
    expect(readMockStorage("test-mock", isNames)).toEqual([]);
  });
  it("迁移旧会话记录，已有本地记录优先", () => {
    sessionStorage.setItem("test-mock", '["旧记录"]');
    expect(readMockStorage("test-mock", isNames)).toEqual(["旧记录"]);
    sessionStorage.clear();
    expect(readMockStorage("test-mock", isNames)).toEqual(["旧记录"]);
    sessionStorage.setItem("test-mock", '["过期记录"]');
    expect(readMockStorage("test-mock", isNames)).toEqual(["旧记录"]);
  });
  it("无记录返回空值，损坏及结构错误明确失败且不覆盖", () => {
    expect(readMockStorage("test-mock", isNames)).toBeNull();
    localStorage.setItem("test-mock", "{");
    expect(() => readMockStorage("test-mock", isNames)).toThrow();
    localStorage.setItem("test-mock", "{}");
    expect(() => readMockStorage("test-mock", isNames)).toThrow();
    expect(localStorage.getItem("test-mock")).toBe("{}");
  });
  it("写入失败不吞掉异常或覆盖之前的值", () => {
    writeMockStorage("test-mock", ["原值"]);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Full", "QuotaExceededError");
    });
    expect(() => writeMockStorage("test-mock", ["新值"])).toThrow();
    expect(readMockStorage("test-mock", isNames)).toEqual(["原值"]);
  });
});
