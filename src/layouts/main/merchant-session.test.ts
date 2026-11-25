import { describe, expect, it, vi } from "vitest";
import { reloadMerchantSession } from "./merchant-session";
import { BREADCRUMB_STORAGE_KEY } from "@/constants/storage";

describe("切换账号后完整重载", () => {
  it("先清除旧面包屑，再替换到站点根地址并完整加载", () => {
    const actions: string[] = [];
    const browser = {
      sessionStorage: { removeItem: vi.fn(() => actions.push("clear")) },
      location: {
        origin: "https://example.test",
        replace: vi.fn(() => actions.push("replace")),
      },
    };
    reloadMerchantSession(browser);
    expect(browser.sessionStorage.removeItem).toHaveBeenCalledWith(
      BREADCRUMB_STORAGE_KEY,
    );
    expect(browser.location.replace).toHaveBeenCalledExactlyOnceWith(
      "https://example.test",
    );
    expect(actions).toEqual(["clear", "replace"]);
  });
});
