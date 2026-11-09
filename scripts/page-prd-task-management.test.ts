// @vitest-environment node
import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

describe("任务管理正式PRD完整性", () => {
  it("五页使用原路径、按实际入口分级，保留操作员规则与差异", async () => {
    const manifest = JSON.parse(
      await readFile("designs/prd-review-v1/manifest.json", "utf8"),
    );
    const pages = manifest.pages.filter(
      (page: { module: string }) => page.module === "任务管理",
    );
    expect(pages).toHaveLength(5);
    expect(
      pages.map((page: { id: string; parent: string | null }) => [
        page.id,
        page.parent,
      ]),
    ).toEqual([
      ["task-list", null],
      ["task-project", "task-list"],
      ["task-annotation", "task-project"],
      ["task-review", "task-project"],
      ["task-review-records", "task-annotation"],
    ]);
    for (const page of pages) {
      const content = await readFile(
        "designs/prd-review-v1/" + page.file,
        "utf8",
      );
      expect(content.match(/^## /gm)).toHaveLength(3);
      expect(page.path).toMatch(/^\/task-management/);
    }
    const project = await readFile(
      "designs/prd-review-v1/documents/task-project.md",
      "utf8",
    );
    for (const term of [
      "是否确认领取该任务，领取任务后，该任务无法被其他人领取？",
      "角色",
      "互斥",
      "全部样本",
      "返修",
      "未绑定当前用户",
      "当前待开始按钮可直接点",
    ])
      expect(project).toContain(term);
    const annotation = await readFile(
      "designs/prd-review-v1/documents/task-annotation.md",
      "utf8",
    );
    expect(annotation).toContain("标注任务已提交并完成");
    expect(annotation).toContain("已提交/未提交");
    const review = await readFile(
      "designs/prd-review-v1/documents/task-review.md",
      "utf8",
    );
    expect(review).toContain("审核已驳回，标注任务已恢复进行中");
    expect(review).toContain("未可靠关联审核任务");
    // 标识本次确认的需求归属，具身入口不会把整套任务管理升为 v0.9。
    expect(
      manifest.revisions["任务管理"].filter(
        (row: { id?: string }) => row.id !== "prd-iterations-2026-11-08",
      ),
    ).toEqual([
      expect.objectContaining({
        version: "v0.8",
        pageIds: pages.map((page: { id: string }) => page.id),
      }),
      expect.objectContaining({
        version: "v0.9",
        pageIds: ["task-annotation", "task-review"],
      }),
    ]);
  });
});
