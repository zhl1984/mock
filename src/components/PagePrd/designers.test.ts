import { describe, expect, it } from "vitest";
import {
  findPage,
  directoryFor,
} from "../../../designs/prd-review-v1/state.mjs";
import manifest from "../../../designs/prd-review-v1/manifest.json";
import { hasPagePrd } from "./routes";

describe("设计器页面恢复独立 PRD", () => {
  it("2D、审核及3D带参数地址恢复入口与独立目录，未知子路径不匹配", () => {
    for (const path of [
      "/uitool/image-annotation?taskId=T1&itemId=S1",
      "/uitool/image-annotation-quality?taskId=T1#review",
      "/uitool/point-cloud-designer?projectId=P1&taskId=T1&itemId=S1",
    ]) {
      expect(hasPagePrd(path)).toBe(true);
      expect(findPage(manifest.pages, path)?.parent).toBeNull();
    }
    for (const id of [
      "project-image-workbench",
      "project-point-cloud-workbench",
    ]) {
      const directory = directoryFor(manifest.pages, id);
      expect(directory).toHaveLength(1);
      expect(directory[0]).toMatchObject({
        page: { id },
        number: "1",
        depth: 0,
      });
      expect(
        directoryFor(manifest.pages, "project-list").some(
          (row) => row.page.id === id,
        ),
      ).toBe(false);
    }
    expect(hasPagePrd("/uitool/image-annotation/unknown")).toBe(false);
    expect(hasPagePrd("/uitool/point-cloud-designer/unknown")).toBe(false);
    expect(
      findPage(manifest.pages, "/uitool/image-annotation-quality")?.id,
    ).toBe("project-image-workbench");
    expect(hasPagePrd("/login")).toBe(true);
    expect(hasPagePrd("/uitool/embodied-annotation")).toBe(true);
  });
});
