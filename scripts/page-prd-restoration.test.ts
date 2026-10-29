// @vitest-environment node
import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

/** 去掉Markdown排版空白后核对已确认正文，避免格式化造成误报。 */
function text(value: unknown): string {
  return String(value ?? "")
    .replace(/\\\|/g, "|")
    .replace(/<br>/g, "")
    .replace(/\s+/g, "");
}

describe("项目管理完整确认内容恢复", () => {
  it("原9页父子关系、功能、规则、字段及备注均不丢失，旧历史保持", async () => {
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
    ).toHaveLength(11);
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
      for (const value of page.spec.rules || [])
        expect(markdown, page.id).toContain(text(value));
      for (const feature of page.spec.features) {
        for (const value of [
          feature.name,
          feature.desc,
          ...(feature.interactions || []),
          ...(feature.rules || []),
        ])
          if (value) expect(markdown, page.id).toContain(text(value));
      }
      for (const row of [
        ...(page.spec.formFields?.rows || []),
        ...(page.spec.listFields || []),
        ...(page.spec.displayRules || []),
        ...(page.spec.auxiliary || []),
        ...(page.spec.permissions || []),
      ]) {
        for (const key of [
          "el",
          "type",
          "required",
          "rule",
          "default",
          "note",
          "field",
          "logic",
          "label",
          "content",
          "example",
          "desc",
          "op",
          "data",
        ])
          if (row[key])
            expect(markdown, page.id + ":" + key).toContain(text(row[key]));
      }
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
