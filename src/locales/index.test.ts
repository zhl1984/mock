import { describe, expect, it } from "vitest";

import { i18n, setLocale } from "./index";

describe("locale runtime API", () => {
  it("sets a supported locale and falls back for unsupported values", () => {
    expect(setLocale("zh-CN")).toBe("zh-CN");
    expect(i18n.global.locale.value).toBe("zh-CN");
    expect(setLocale("en-US")).toBe("zh-CN");
    expect(i18n.global.locale.value).toBe("zh-CN");
  });
});
