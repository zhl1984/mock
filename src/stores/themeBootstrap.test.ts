import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";

const bootstrapScriptPath = resolve("public/init/theme.js");

/** 运行入口主题脚本，返回初始化后的根节点状态。 */
function initializeTheme(
  path: string,
  search: string,
  savedTheme: string | null,
  systemDark: boolean,
) {
  const dom = new JSDOM(readFileSync("index.html", "utf8"), {
    url: `http://localhost${path}${search}`,
    runScripts: "outside-only",
  });
  const { window } = dom;
  // JSDOM 不自动请求外链样式，显式加载与入口一致的初始化 CSS。
  const bootstrapStyle = window.document.createElement("style");
  bootstrapStyle.textContent = readFileSync("public/init/base.css", "utf8");
  window.document.head.appendChild(bootstrapStyle);
  if (savedTheme) window.localStorage.setItem("shuqing-theme-mode", savedTheme);
  window.matchMedia = () => ({ matches: systemDark }) as MediaQueryList;
  window.eval(readFileSync(bootstrapScriptPath, "utf8"));
  const root = window.document.documentElement;
  const style = window.getComputedStyle(root);
  const state = {
    dark: root.classList.contains("theme-dark"),
    light: root.classList.contains("theme-light"),
    colorScheme: style.colorScheme,
    backgroundColor: style.backgroundColor,
    inlineStyle: root.getAttribute("style"),
  };
  window.close();
  return state;
}

describe("入口主题初始化", () => {
  it("普通路径的 URL 主题也优先于本地偏好", () => {
    expect(
      initializeTheme("/dashboard", "?theme=dark", "light", false).dark,
    ).toBe(true);
  });
  it("场景 URL 的 dark 覆盖已保存的浅色主题", () => {
    expect(
      initializeTheme("/scenario-iframe/2d/1/1", "?theme=dark", "light", false),
    ).toEqual({
      dark: true,
      light: false,
      colorScheme: "dark",
      backgroundColor: "rgb(0, 0, 0)",
      inlineStyle: null,
    });
  });

  it("普通页面遵循已保存的系统主题偏好", () => {
    expect(initializeTheme("/dashboard", "", "system", true)).toEqual({
      dark: true,
      light: false,
      colorScheme: "dark",
      backgroundColor: "rgb(0, 0, 0)",
      inlineStyle: null,
    });
  });

  it("重复 URL 主题回退浅色", () => {
    expect(
      initializeTheme(
        "/scenario-iframe/2d/1/1",
        "?theme=dark&theme=light",
        "dark",
        true,
      ),
    ).toEqual({
      dark: false,
      light: true,
      colorScheme: "light",
      backgroundColor: "rgb(245, 247, 251)",
      inlineStyle: null,
    });
  });
  it("所有路径缺失 URL 主题时均沿用本地偏好", () => {
    expect(
      initializeTheme("/scenario-iframe/2d/1/1", "", "dark", false).dark,
    ).toBe(true);
  });
});
