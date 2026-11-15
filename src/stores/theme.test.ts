import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";

import { useThemeStore } from "./theme";

describe("theme store", () => {
  afterEach(() => {
    window.history.replaceState(null, "", "/");
    vi.restoreAllMocks();
  });
  beforeEach(() => {
    vi.stubGlobal("matchMedia", () => ({
      matches: false,
      addEventListener: vi.fn(),
    }));
    setActivePinia(createPinia());
  });

  it("keeps URL theme during App initialization without persisting it", () => {
    window.localStorage.setItem("shuqing-theme-mode", "light");
    window.history.replaceState(null, "", "/?theme=dark");
    const store = useThemeStore();
    store.initializeTheme();
    expect(store.themeMode).toBe("dark");
    expect(document.documentElement.classList.contains("theme-dark")).toBe(
      true,
    );
    expect(window.localStorage.getItem("shuqing-theme-mode")).toBe("light");
  });

  it("keeps the existing persistent behavior for setThemeMode", () => {
    window.localStorage.removeItem("shuqing-theme-mode");
    const store = useThemeStore();

    store.setThemeMode("dark");

    expect(store.themeMode).toBe("dark");
    expect(window.localStorage.getItem("shuqing-theme-mode")).toBe("dark");
  });

  it("updates runtime theme without persisting it", () => {
    window.localStorage.removeItem("shuqing-theme-mode");
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    const store = useThemeStore();

    store.setRuntimeThemeMode("dark");

    expect(store.themeMode).toBe("dark");
    expect(setItem).not.toHaveBeenCalled();
    setItem.mockRestore();
  });

  it("falls back to light for an invalid theme mode", () => {
    const store = useThemeStore();

    store.setThemeMode("unknown" as never);

    expect(store.themeMode).toBe("light");
  });

  it("updates the document theme class when the mode changes", () => {
    const store = useThemeStore();

    store.setThemeMode("dark", { persist: false });
    expect(document.documentElement.classList.contains("theme-dark")).toBe(
      true,
    );
    expect(document.documentElement.classList.contains("theme-light")).toBe(
      false,
    );

    store.setThemeMode("light", { persist: false });
    expect(document.documentElement.classList.contains("theme-light")).toBe(
      true,
    );
  });
});
