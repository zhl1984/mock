// @vitest-environment node
import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { JSDOM } from "jsdom";

describe("PRD表单说明自动保存", () => {
  it("四列可编辑，未结束编辑的改动切页、刷新及导出均保留", async () => {
    const source = await readFile("prototypes/数清标注平台/index.html", "utf8");
    const html = source.replace(
      /(<script id="page-prd-spec"[^>]*>)([\s\S]*?)(<\/script>)/,
      (_match, start: string, json: string, end: string) => {
        const spec = JSON.parse(json);
        spec.system.preview.mode = "mock";
        return start + JSON.stringify(spec) + end;
      },
    );
    let download: Blob | undefined;
    /** 以同源新文档模拟刷新，并恢复真实自动保存的localStorage草稿。 */
    function render(drafts: Record<string, string> = {}) {
      return new JSDOM(html, {
        url: "http://localhost/prototypes/platform/index.html",
        runScripts: "dangerously",
        beforeParse(window) {
          for (const [key, value] of Object.entries(drafts))
            window.localStorage.setItem(key, value);
          window.Blob = Blob;
          window.URL.createObjectURL = (blob: Blob) => {
            download = blob;
            return "blob:test";
          };
          window.URL.revokeObjectURL = () => {};
          window.HTMLAnchorElement.prototype.click = function () {};
        },
      });
    }
    const dom = render();
    let drafts: Record<string, string> = {};
    const values = {
      el: "项目显示名称",
      type: "单行文本",
      required: "否",
      rule: "最多60个字符",
    };
    let rowBase = "";
    let defaultValue = "";
    try {
      const d = dom.window.document;
      const spec = JSON.parse(d.querySelector("#page-prd-spec")!.textContent!);
      rowBase = `menus.${spec.menus.findIndex((page: { id: string }) => page.id === "project-create")}.spec.formFields.rows.0`;
      defaultValue = spec.menus.find(
        (page: { id: string }) => page.id === "project-create",
      ).spec.formFields.rows[0].default;
      d.querySelector<HTMLButtonElement>("#btn-toggle")!.click();
      d.querySelector<HTMLButtonElement>(
        '[data-prd-page="project-create"]',
      )!.click();
      d.querySelector<HTMLButtonElement>("#btn-edit")!.click();
      for (const [key, value] of Object.entries(values)) {
        const cell = d.querySelector<HTMLElement>(
          `[data-edit="${rowBase}.${key}"]`,
        );
        expect(cell, key).not.toBeNull();
        expect(cell!.getAttribute("contenteditable")).toBe("true");
        cell!.textContent = value;
        cell!.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
      }
      d.querySelector<HTMLButtonElement>(
        '[data-prd-page="project-tasks"]',
      )!.click();
      d.querySelector<HTMLButtonElement>(
        '[data-prd-page="project-create"]',
      )!.click();
      for (const [key, value] of Object.entries(values))
        expect(
          d.querySelector(`[data-edit="${rowBase}.${key}"]`)?.textContent,
        ).toBe(value);
      // 不点击完成编辑，直接取自动保存内容模拟页面刷新。
      drafts = Object.fromEntries(
        Array.from({ length: dom.window.localStorage.length }, (_, i) => {
          const key = dom.window.localStorage.key(i)!;
          return [key, dom.window.localStorage.getItem(key)!];
        }),
      );
    } finally {
      dom.window.close();
    }
    const refreshed = render(drafts);
    try {
      const d = refreshed.window.document;
      d.querySelector<HTMLButtonElement>("#btn-toggle")!.click();
      d.querySelector<HTMLButtonElement>(
        '[data-prd-page="project-create"]',
      )!.click();
      for (const [key, value] of Object.entries(values))
        expect(
          d.querySelector(`[data-edit="${rowBase}.${key}"]`)?.textContent,
        ).toBe(value);
      d.querySelector<HTMLButtonElement>("#btn-export")!.click();
      const exported = await download!.text();
      const spec = JSON.parse(
        exported.match(
          /<script id="page-prd-spec"[^>]*>([\s\S]*?)<\/script>/,
        )![1]!,
      );
      const row = spec.menus.find(
        (page: { id: string }) => page.id === "project-create",
      ).spec.formFields.rows[0];
      expect(row).toMatchObject(values);
      expect(row.default).toBe(defaultValue);
      d.querySelector<HTMLButtonElement>("#btn-md")!.click();
      const markdown = await download!.text();
      for (const value of Object.values(values))
        expect(markdown).toContain(value);
    } finally {
      refreshed.window.close();
    }
  });
});
