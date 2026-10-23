import { afterEach, describe, expect, it, vi } from "vitest";
import utils from "@/utils";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("createUUID", () => {
  it("支持原生 UUID 时沿用原生实现", () => {
    const id = "12345678-1234-4123-8123-123456789abc";
    const randomUUID = vi.fn(() => id);
    const getRandomValues = vi.fn();
    vi.stubGlobal("crypto", { randomUUID, getRandomValues });
    expect(utils.createUUID()).toBe(id);
    expect(randomUUID).toHaveBeenCalledOnce();
    expect(getRandomValues).not.toHaveBeenCalled();
  });

  it("普通 HTTP 缺少 randomUUID 时生成符合版本和变体要求的 UUID v4", () => {
    const getRandomValues = vi.fn((bytes: Uint8Array) => bytes.fill(255));
    vi.stubGlobal("crypto", { getRandomValues });
    expect(utils.createUUID()).toBe("ffffffff-ffff-4fff-bfff-ffffffffffff");
    expect(getRandomValues).toHaveBeenCalledOnce();
  });

  it("回退路径连续生成独立 UUID，并保持标准字符串格式", () => {
    const getRandomValues = crypto.getRandomValues.bind(crypto);
    vi.stubGlobal("crypto", { getRandomValues });
    const ids = Array.from({ length: 100 }, () => utils.createUUID());
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids)
      expect(id).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
      );
  });
});
