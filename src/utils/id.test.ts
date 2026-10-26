import { afterEach, describe, expect, it, vi } from "vitest";
import { generateId } from "./id";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("generateId", () => {
  // 原生 UUID 可用时不走随机字符串分支。
  it("prefers native UUID", () => {
    vi.stubGlobal("crypto", { randomUUID: () => "native-id" });
    expect(generateId()).toBe("native-id");
  });

  // 覆盖 crypto 整体缺失和仅 randomUUID 缺失的浏览器。
  it.each([undefined, {}])(
    "uses hexadecimal randomness without native UUID: %s",
    (crypto) => {
      vi.stubGlobal("crypto", crypto);
      vi.spyOn(Math, "random").mockReturnValue(0.5);
      expect(generateId()).toBe("8");
    },
  );

  // API 存在但调用受限时使用相同降级逻辑。
  it("uses hexadecimal randomness when native UUID throws", () => {
    vi.stubGlobal("crypto", {
      randomUUID: () => {
        throw new Error("restricted");
      },
    });
    vi.spyOn(Math, "random").mockReturnValue(0.75);
    expect(generateId()).toBe("c");
  });
});
