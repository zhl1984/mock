import { describe, expect, it } from "vitest";
import { findPage } from "../../../designs/prd-review-v1/state.mjs";
import manifest from "../../../designs/prd-review-v1/manifest.json";
import { hasPagePrd } from "./routes";

describe("设计器页面 PRD 绑定", () => {
  it("2D 标注和审核共用正文，3D 独立绑定并保留任务参数", () => {
    for (const path of [
      "/uitool/image-annotation?taskId=T1&itemId=S1",
      "/uitool/image-annotation-quality?taskId=T1#review",
    ]) {
      expect(hasPagePrd(path)).toBe(true);
      expect(findPage(manifest.pages, path)?.id).toBe(
        "project-image-workbench",
      );
    }
    const path =
      "/uitool/point-cloud-designer?projectId=P1&taskId=T1&itemId=S1";
    expect(hasPagePrd(path)).toBe(true);
    expect(findPage(manifest.pages, path)?.id).toBe(
      "project-point-cloud-workbench",
    );
    expect(findPage(manifest.pages, path)?.module).toBe("点云设计器");
  });

  it("未登记的设计器路径不借用其他文档", () => {
    for (const path of [
      "/uitool/point-cloud-designer/unknown",
      "/uitool/image-annotation/unknown",
    ])
      expect(hasPagePrd(path)).toBe(false);
  });
});
