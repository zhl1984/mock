import { describe, expect, it } from "vitest";
import { hasPagePrd } from "./routes";
import {
  directoryFor,
  findPage,
} from "../../../designs/prd-review-v1/state.mjs";
import manifest from "../../../designs/prd-review-v1/manifest.json";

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

  it("VLA原地址带任务参数匹配工作台说明，并归属实际任务入口", () => {
    const path =
      "/uitool/vla-annotation?projectId=PJLOCAL9009&taskId=project-task-1&itemId=project-sample-1";
    expect(hasPagePrd(path)).toBe(true);
    const page = findPage(manifest.pages, path);
    expect(page?.id).toBe("project-vla-workbench");
    expect(page?.parent).toBe("project-annotation");
    expect(page?.module).toBe("项目管理");
    const entry = directoryFor(manifest.pages, page!.id).find(
      (item) => item.page.id === page!.id,
    );
    expect(entry?.depth).toBe(3);
    expect(hasPagePrd("/uitool/vla-annotation/unknown")).toBe(false);
  });
});
