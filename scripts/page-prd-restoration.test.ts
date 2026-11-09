// @vitest-environment node
import { readFile } from "node:fs/promises";
import {
  readIterations,
  requirementUnits,
} from "../designs/prd-review-v1/iterations.mjs";
import { describe, expect, it } from "vitest";

/** 去掉Markdown排版空白后核对已确认正文，避免格式化造成误报。 */
function text(value: unknown): string {
  return String(value ?? "")
    .replace(/\\\|/g, "|")
    .replace(/<br>/g, "")
    .replace(/\s+/g, "");
}

describe("项目管理完整确认内容恢复", () => {
  it("原9页绑定及完整历史保留，当前正文按迭代归属而非锁死过期措辞", async () => {
    const html = await readFile("prototypes/数清标注平台/index.html", "utf8");
    const original = JSON.parse(
      html.match(/<script id="page-prd-spec"[^>]*>([\s\S]*?)<\/script>/)![1]!,
    );
    const manifest = JSON.parse(
      await readFile("designs/prd-review-v1/manifest.json", "utf8"),
    );
    const sourcePages = original.menus.filter(
      (page: { moduleId: string }) => page.moduleId === "project-management",
    );
    expect(sourcePages).toHaveLength(9);
    expect(
      manifest.pages.filter(
        (page: { module: string }) => page.module === "项目管理",
      ),
    ).toHaveLength(sourcePages.length + 1);
    for (const page of sourcePages) {
      const binding = manifest.pages.find(
        (item: { id: string }) => item.id === page.id,
      );
      expect(binding.path).toBe(page.path);
      expect(binding.parent ?? undefined).toBe(page.parentId);
      const markdown = text(
        await readFile("designs/prd-review-v1/" + binding.file, "utf8"),
      );
      expect(markdown).toContain(text(page.spec.overview.goal));
      const content = readIterations(
        await readFile("designs/prd-review-v1/" + binding.file, "utf8"),
      );
      const units = requirementUnits(content.body);
      expect(units.length, page.id).toBeGreaterThan(0);
      for (const unit of units)
        expect(content.iterations, page.id).toContain(content.owners[unit.key]);
      expect(content.body, page.id).not.toMatch(/迭代归属|【v0\.[89]/);
    }
    const module = original.modules.find(
      (item: { id: string }) => item.id === "project-management",
    );
    // 新增迭代归属修订后，原有确认历史仍完整保留在记录开头。
    expect(
      manifest.revisions["项目管理"].slice(0, module.revisions.length),
    ).toEqual(module.revisions);
    const rootText = text(
      await readFile("designs/prd-review-v1/documents/project-list.md", "utf8"),
    );
    for (const row of [
      ...module.prd.nonFunctional,
      ...module.prd.tracking,
      ...module.prd.risks,
    ])
      for (const value of Object.values(row))
        expect(rootText).toContain(text(value));
  });
});
