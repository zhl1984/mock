// @vitest-environment node
import {
  mkdtemp,
  mkdir,
  readFile,
  writeFile,
  cp,
  rm,
  realpath,
  symlink,
  readdir,
} from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { build } from "vite";
import { describe, expect, it } from "vitest";
import { pagePrdIntegrationPlugin } from "./page-prd-integration";
import { readIterations } from "../designs/prd-review-v1/iterations.mjs";

describe("PRD附加资源不替换业务入口", () => {
  it("原index保持且子路径构建含只读文档、图片和按需引擎，不发布保存服务", async () => {
    const root = await realpath(await mkdtemp(join(tmpdir(), "prd-route-")));
    try {
      await mkdir(join(root, "designs"), { recursive: true });
      await cp("designs/prd-review-v1", join(root, "designs/prd-review-v1"), {
        recursive: true,
      });
      await symlink(
        join(process.cwd(), "node_modules"),
        join(root, "node_modules"),
        // Windows 目录联接不依赖创建符号链接的管理员权限。
        process.platform === "win32" ? "junction" : "dir",
      );
      await writeFile(
        join(root, "index.html"),
        "<html><body><h1>业务入口保持</h1></body></html>",
      );
      await build({
        root,
        base: "/review/",
        configFile: false,
        logLevel: "silent",
        plugins: [pagePrdIntegrationPlugin()],
        build: { outDir: "dist" },
      });
      expect(await readFile(join(root, "dist/index.html"), "utf8")).toContain(
        "业务入口保持",
      );
      const manifest = JSON.parse(
        await readFile(join(root, "dist/__page-prd/manifest.json"), "utf8"),
      );
      expect(manifest.runtime.editable).toBe(false);
      const sourceManifest = JSON.parse(
        await readFile("designs/prd-review-v1/manifest.json", "utf8"),
      );
      expect(manifest.pages).toHaveLength(sourceManifest.pages.length);
      expect(manifest.pages.map((page: { path: string }) => page.path)).toEqual(
        expect.arrayContaining([
          "/login",
          "/project-management",
          "/project-management/create",
          "/executive-dashboard",
          "/project-overview",
          "/workbench",
          "/project-management/:projectId/tasks/:taskId/review-records",
          "/dataset-management/:id",
          "/merchant-management/:id/edit",
          "/uitool/embodied-annotation",
          "/uitool/vla-annotation",
          "/task-management",
          "/task-management/:projectId/tasks/:taskId/review-records",
          "/scenario-config",
          "/scenario-config/create",
          "/scenario-config/:id",
          "/scenario-config/:id/assets",
          "/scenario-config/:id/workflows",
          "/scenario-config/:id/models",
          "/scenario-config/:id/evaluations",
          "/scenario-config/:id/projects",
          "/scenario-config/:id/tasks",
          "/scenario-config/:id/workflows/3d-detection-production",
        ]),
      );
      // 迭代归档随正文发布，后续筛选可追溯到本轮十页，不要求新增运行时界面。
      const scenarioPages = manifest.pages.filter(
        (page: { module: string }) => page.module === "场景列表",
      );
      expect(manifest.revisions["场景列表"]).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            version: "v0.9",
            pageIds: scenarioPages.map((page: { id: string }) => page.id),
          }),
        ]),
      );
      expect(
        manifest.pages.find(
          (page: { id: string }) => page.id === "project-image-workbench",
        ),
      ).toMatchObject({
        name: "2D图像标注",
        path: "/uitool/image-annotation",
        aliases: ["/uitool/image-annotation-quality"],
        parent: null,
        module: "2D图像标注",
      });
      expect(
        manifest.pages.find(
          (page: { id: string }) => page.id === "project-embodied-workbench",
        ),
      ).toMatchObject({ parent: null, module: "具身智能标注工作台" });
      expect(manifest.revisions["2D图像标注"]).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            version: "V0.9",
            pageIds: ["project-image-workbench"],
          }),
          expect.objectContaining({
            version: "V1.0",
            pageIds: ["project-image-workbench"],
          }),
        ]),
      );
      expect(manifest.revisions["具身智能标注工作台"]).toEqual(
        sourceManifest.revisions["具身智能标注工作台"],
      );
      for (const page of manifest.pages) {
        const file = JSON.parse(
          await readFile(
            join(root, `dist/__page-prd/documents/${page.id}.json`),
            "utf8",
          ),
        );
        for (const heading of ["功能说明", "交互逻辑", "规则与限制"])
          expect(file.content, page.id).toMatch(
            new RegExp("^#{2,3} " + heading + "$", "m"),
          );
        // 两份设计器已按来源章节迁入隐藏元数据，发布后仍能切换迭代。
        if (
          ["project-image-workbench", "project-point-cloud-workbench"].includes(
            page.id,
          )
        ) {
          expect(readIterations(file.content).iterations).toEqual(
            page.id === "project-image-workbench" ? ["V0.9", "V1.0"] : ["V0.9"],
          );
          continue;
        }
        // 未迁移页面的正文及已有版本文字必须原样发布，不替其推断版本。
        expect(file.content, page.id).toBe(
          await readFile(
            join(root, "designs/prd-review-v1", page.file),
            "utf8",
          ),
        );
      }
      const doc = JSON.parse(
        await readFile(
          join(root, "dist/__page-prd/documents/login.json"),
          "utf8",
        ),
      );
      expect(doc.content).toContain("999999");
      expect(doc.version).toMatch(/^[a-f0-9]{64}$/);
      const overview = JSON.parse(
        await readFile(
          join(root, "dist/__page-prd/documents/executive-dashboard.json"),
          "utf8",
        ),
      );
      expect(overview.content).toContain("数据总览 PRD");
      expect(overview.content).toContain("暂无数据");
      expect(manifest.revisions["数据总览"]).toEqual(
        sourceManifest.revisions["数据总览"],
      );
      expect(
        await readFile(
          join(root, "dist/__page-prd/vendor/mermaid.esm.min.js"),
          "utf8",
        ),
      ).toContain("export");
      // 发布产物应在未配置 mjs MIME 的服务器上加载，含图表引擎的传递依赖。
      const output = join(root, "dist/__page-prd");
      const files = await readdir(output, { recursive: true });
      expect(files.filter((file) => file.endsWith(".mjs"))).toEqual([]);
      const html = await readFile(join(output, "index.html"), "utf8");
      expect(html).toContain('src="./app.js"');
      for (const file of files.filter((name) => name.endsWith(".js"))) {
        const script = await readFile(join(output, file), "utf8");
        expect(script, file).not.toMatch(/\.mjs["']/);
        // 检查所有相对模块引用均有对应文件，避免仅改扩展名而断开依赖链。
        const imports = script.matchAll(
          /(?:from\s*|import\s*(?:\(\s*)?)["'](\.[^"']+)["']/g,
        );
        for (const match of imports) {
          await expect(
            readFile(join(output, file, "..", match[1]!)),
            `${file}: ${match[1]}`,
          ).resolves.toBeDefined();
        }
      }
      await expect(
        readFile(join(root, "dist/__page-prd/server.mjs")),
      ).rejects.toThrow();
      await expect(
        readFile(join(root, "dist/__page-prd/requirements.md")),
      ).rejects.toThrow();
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
