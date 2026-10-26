import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { findPage } from "../../../designs/prd-review-v1/state.mjs";
import manifest from "../../../designs/prd-review-v1/manifest.json";
import { hasPagePrd } from "./routes";

describe("具身智能工作台页面PRD", () => {
  it("沿用带上下文的原地址，并归属项目标注任务详情的四级目录", () => {
    const path =
      "/uitool/embodied-annotation?projectId=PJLOCAL9008&taskId=project-task-1&itemId=project-sample-1&entry=project-management";
    expect(hasPagePrd(path)).toBe(true);
    const page = findPage(manifest.pages, path);
    expect(page?.id).toBe("project-embodied-workbench");
    expect(page?.name).toBe("具身智能标注工作台");
    expect(page?.parent).toBe("project-annotation");
    expect(page?.module).toBe("项目管理");
    const parent = manifest.pages.find((item) => item.id === page?.parent);
    expect(parent?.parent).toBe("project-tasks");
    expect(
      manifest.pages.find((item) => item.id === parent?.parent)?.parent,
    ).toBe("project-list");
    expect(hasPagePrd("/uitool/embodied-annotation/unknown")).toBe(false);
  });

  it("正式正文独立存储，覆盖模板、时间轴、确认与存储边界", async () => {
    const content = await readFile(
      "designs/prd-review-v1/documents/project-embodied-workbench.md",
      "utf8",
    );
    expect(content.match(/^## .+$/gm)).toEqual([
      "## 功能说明",
      "## 交互逻辑",
      "## 规则与限制",
    ]);
    for (const text of [
      "PJLOCAL9008",
      "操作片段",
      "整段语义",
      "关键帧",
      "是否多选",
      "必填",
      "恢复暂存",
      "确认片段并继续",
      "检查已通过，预览本次标注",
      "保存并离开",
      "刷新恢复",
      "非真实后端",
      "未完整覆盖",
    ])
      expect(content).toContain(text);
  });
});
