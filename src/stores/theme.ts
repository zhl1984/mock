import { computed, ref } from "vue";

import { defineStore } from "pinia";

export type ThemeMode = "light" | "dark" | "system";

const THEME_STORAGE_KEY = "shuqing-theme-mode";

/** 判断本地存储值是否为有效主题模式。 */
function isThemeMode(value: unknown): value is ThemeMode {
  return value === "light" || value === "dark" || value === "system";
}

/** 与首屏脚本保持一致：URL 优先，其次本地偏好，最后跟随系统。 */
function getInitialThemeMode(): ThemeMode {
  const themes = new URLSearchParams(window.location.search).getAll("theme");
  // 显式但非法或重复的上下文回退浅色，避免误用用户保存的主题。
  if (themes.length) {
    return themes.length === 1 && isThemeMode(themes[0]) ? themes[0] : "light";
  }
  try {
    const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
    return isThemeMode(savedTheme) ? savedTheme : "system";
  } catch {
    // 存储不可访问时仍使用默认主题，不阻止页面启动。
    return "system";
  }
}

export const useThemeStore = defineStore("theme", () => {
  const themeMode = ref<ThemeMode>(getInitialThemeMode());
  const systemPrefersDark = ref(
    window.matchMedia("(prefers-color-scheme: dark)").matches,
  );

  const isDark = computed(() =>
    themeMode.value === "system"
      ? systemPrefersDark.value
      : themeMode.value === "dark",
  );

  /** 根据当前主题状态同步根节点 class，供 CSS 和组件主题共同使用。 */
  function applyThemeClass() {
    document.documentElement.classList.toggle("theme-dark", isDark.value);
    document.documentElement.classList.toggle("theme-light", !isDark.value);
  }

  /** 设置并持久化用户选择的主题模式。 */
  function setThemeMode(mode: string, options: { persist?: boolean } = {}) {
    const nextMode = isThemeMode(mode) ? mode : "light";
    themeMode.value = nextMode;
    applyThemeClass();
    if (options.persist !== false) {
      localStorage.setItem(THEME_STORAGE_KEY, nextMode);
    }
  }

  /** 设置仅对当前运行时生效的主题，不修改 localStorage。 */
  function setRuntimeThemeMode(mode: string) {
    setThemeMode(mode, { persist: false });
  }

  /** 初始化系统主题监听，使跟随系统模式能够实时更新。 */
  function initializeTheme() {
    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    systemPrefersDark.value = mediaQuery.matches;
    applyThemeClass();
    mediaQuery.addEventListener("change", (event) => {
      systemPrefersDark.value = event.matches;
      applyThemeClass();
    });
  }

  return {
    initializeTheme,
    isDark,
    setThemeMode,
    setRuntimeThemeMode,
    themeMode,
  };
});
