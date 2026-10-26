import { describe, expect, it } from "vitest";
import { hasPagePrd } from "./routes";

describe("PRD仅绑定已有业务地址", () => {
  it("登录别名和项目页面沿用原地址，未知页面不显示入口", () => {
    for (const path of [
      "/login",
      "/admin/login",
      "/login/",
      "/project-management",
      "/project-management/create",
      "/executive-dashboard",
    ])
      expect(hasPagePrd(path)).toBe(true);
    for (const path of [
      "/__page-prd/index.html",
      "/project-management/A/unknown",
      "/login-help",
    ])
      expect(hasPagePrd(path)).toBe(false);
  });
});
