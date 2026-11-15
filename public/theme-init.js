/* global URLSearchParams, window, document */
/** 在应用模块加载前初始化文档配色；模式、存储键及底色与主题 Store/CSS 保持一致。 */
(function initializeDocumentTheme() {
  const themes = new URLSearchParams(window.location.search).getAll("theme");
  let mode = "system";
  // 所有页面统一优先使用 URL 临时上下文，缺失时读取用户偏好。
  if (themes.length) {
    mode = themes.length === 1 ? themes[0] : "light";
  } else {
    try {
      mode = window.localStorage.getItem("shuqing-theme-mode") || "system";
    } catch {
      // 隐私策略禁用存储时仍可跟随系统完成首屏绘制。
      mode = "system";
    }
    if (!["light", "dark", "system"].includes(mode)) mode = "system";
  }
  const dark =
    mode === "dark" ||
    (mode === "system" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches);
  const root = document.documentElement;
  root.classList.toggle("theme-dark", dark);
  root.classList.toggle("theme-light", !dark);
})();
