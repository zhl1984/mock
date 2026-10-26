// @vitest-environment node
import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { JSDOM } from "jsdom";
import messages from "../src/locales/messages/zh-CN";

type PageSpec = {
  id: string;
  name: string;
  moduleId: string;
  parentId?: string;
  path: string;
};

describe("项目管理 PRD 与页面关系", () => {
  it("各级页名称与实际路由文案一致，切换目录可完整展示三节说明", async () => {
    const source = await readFile("prototypes/数清标注平台/index.html", "utf8");
    const html = source.replace(
      /(<script id="page-prd-spec"[^>]*>)([\s\S]*?)(<\/script>)/,
      (_match, start: string, text: string, end: string) => {
        const spec = JSON.parse(text);
        // 运行真实渲染器的 mock 预览，不请求登录接口或改动项目数据。
        spec.system.preview.mode = "mock";
        return start + JSON.stringify(spec) + end;
      },
    );
    const dom = new JSDOM(html, {
      url: "http://localhost/prototypes/platform/index.html",
      runScripts: "dangerously",
    });
    try {
      const document = dom.window.document;
      const spec = JSON.parse(
        document.querySelector("#page-prd-spec")!.textContent!,
      );
      const pages: PageSpec[] = spec.menus;
      const names = new Map(pages.map((page) => [page.id, page.name]));
      expect(names.get("project-edit")).toBe(
        messages.navigation.pages.projectDetail,
      );
      expect(names.get("project-tasks")).toBe(
        messages.navigation.pages.projectTasks,
      );
      expect(names.get("project-records")).toBe(
        messages.projectManagement.saltRecords.title,
      );
      expect(names.get("project-annotation")).toBe(
        messages.navigation.pages.annotationTaskDetail,
      );
      expect(names.get("project-review")).toBe(
        messages.navigation.pages.reviewTaskDetail,
      );
      expect(names.get("project-review-records")).toBe(
        messages.navigation.pages.reviewRecords,
      );
      expect(
        pages.find((page) => page.id === "project-review-records")?.parentId,
      ).toBe("project-annotation");
      expect(
        pages.find((page) => page.id === "project-visualization")?.parentId,
      ).toBe("project-records");
      document.querySelector<HTMLButtonElement>("#btn-toggle")!.click();
      const revisionEntry = document.querySelector<HTMLButtonElement>(
        "[data-prd-section=revisions]",
      );
      expect(revisionEntry).not.toBeNull();
      expect(document.querySelector("#spec-body .prd-revisions")).toBeNull();
      revisionEntry!.click();
      expect(document.querySelector("#spec-body h3")?.textContent).toBe(
        "修订记录",
      );
      expect(
        document.querySelector("#spec-body .prd-revisions tbody")?.children
          .length,
      ).toBe(spec.modules[0].revisions.length);
      expect(document.querySelector("#spec-body .prd-summary")).toBeNull();
      expect(
        document.querySelector<HTMLButtonElement>("#btn-edit")?.disabled,
      ).toBe(true);
      expect(
        document
          .querySelector("[data-prd-section=revisions]")
          ?.getAttribute("aria-current"),
      ).toBe("page");
      for (const page of pages.filter(
        (item) => item.moduleId === "project-management",
      )) {
        // 切换右栏目录不会执行左侧导航。
        const entry = document.querySelector<HTMLButtonElement>(
          `[data-prd-page="${page.id}"]`,
        );
        expect(entry, page.id).not.toBeNull();
        entry!.click();
        const body = document.querySelector("#spec-body")!;
        expect(body.querySelector(".prd-revisions")).toBeNull();
        expect(
          document
            .querySelector("[data-prd-section=revisions]")
            ?.hasAttribute("aria-current"),
        ).toBe(false);
        expect(
          document.querySelector<HTMLButtonElement>("#btn-edit")?.disabled,
        ).toBe(false);
        expect(
          [...body.querySelectorAll("h5")].map((heading) =>
            heading.textContent?.split(" ").at(-1),
          ),
        ).toEqual(["功能说明", "交互逻辑", "规则与限制"]);
        expect(
          body.querySelector(".prd-summary")?.textContent?.length,
        ).toBeGreaterThan(20);
        expect(body.querySelectorAll(".spec-table").length).toBeGreaterThan(0);
        if (["project-create", "project-edit"].includes(page.id)) {
          // 开发可直接从规则表核对页面真实提示，而非看到概括说明。
          for (const copy of [
            messages.projectManagement.createPage.preAnnotationHint,
            messages.projectManagement.createPage.modelIterationHint,
          ]) {
            const row = [...body.querySelectorAll(".spec-table tbody tr")].find(
              (item) => item.textContent?.includes(copy),
            );
            expect(row, `${page.id}: ${copy}`).toBeDefined();
            expect(row!.textContent).toContain("悬停");
          }
        }
        if (page.id === "project-tasks")
          expect(body.textContent).toContain(
            messages.taskManagement.projectTasks.production.rule,
          );
        // 运行渲染器确认蓝色圆底中的字符没有再嵌套自带圈的序号。
        const numbers = [...body.querySelectorAll(".feature-head .num")].map(
          (badge) => badge.textContent,
        );
        expect(numbers.length).toBeGreaterThan(0);
        expect(numbers).toEqual(
          numbers.map((_number, index) => String(index + 1)),
        );
        expect(
          document
            .querySelector("[aria-current=page]")
            ?.getAttribute("data-prd-page"),
        ).toBe(page.id);
      }
      expect(document.querySelector("#prd-title")?.textContent).toBe(
        "项目管理 PRD",
      );
      // 从记录视图切换实际平台菜单，应恢复新模块的页面正文。
      revisionEntry!.click();
      document
        .querySelector<HTMLButtonElement>('[data-menu="dataset-list"]')!
        .click();
      expect(document.querySelector("#prd-title")?.textContent).toBe(
        "数据集管理 PRD",
      );
      expect(document.querySelector("#spec-body .prd-revisions")).toBeNull();
      document
        .querySelector<HTMLButtonElement>('[data-prd-section="revisions"]')!
        .click();
      expect(
        document.querySelector("#spec-body .prd-revisions tbody")?.children
          .length,
      ).toBe(spec.modules[1].revisions.length);
      expect(document.querySelector("#spec-body")?.textContent).not.toContain(
        "新建项目配置说明",
      );
    } finally {
      dom.window.close();
    }
  });
});
