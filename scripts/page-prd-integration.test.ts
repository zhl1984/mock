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
import {
  readIterations,
  requirementUnits,
} from "../designs/prd-review-v1/iterations.mjs";
import { pagePrdIntegrationPlugin } from "./page-prd-integration";
import { staticHtml } from "../designs/prd-review-v1/static-html.mjs";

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
      // 附件中的 .mjs 文字不是模块入口，发布必须逐字保留隔离文件。
      const attachmentName = "a".repeat(64) + ".html";
      const attachment =
        '<meta http-equiv="Content-Security-Policy" content="script-src none"><iframe sandbox="" srcdoc="example.mjs"></iframe>';
      const attachmentDirectory = join(
        root,
        "designs/prd-review-v1/documents/assets/html",
      );
      await mkdir(attachmentDirectory, { recursive: true });
      await writeFile(join(attachmentDirectory, attachmentName), attachment);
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
      expect(
        await readFile(
          join(root, "dist/__page-prd/assets/html", attachmentName),
          "utf8",
        ),
      ).toBe(attachment);
      expect(
        await readFile(join(root, "dist/__page-prd/attachments.js"), "utf8"),
      ).toContain("mountHtmlFiles");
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
      for (const id of [
        "project-image-workbench",
        "project-point-cloud-workbench",
      ]) {
        expect(
          manifest.pages.find((page: { id: string }) => page.id === id),
        ).toMatchObject({ parent: null });
        const doc = JSON.parse(
          await readFile(
            join(root, `dist/__page-prd/documents/${id}.json`),
            "utf8",
          ),
        );
        expect(doc.content).toContain("page-prd-iterations");
      }
      expect(
        manifest.pages.find(
          (page: { id: string }) => page.id === "project-embodied-workbench",
        ),
      ).toMatchObject({ parent: null, module: "具身智能标注工作台" });
      expect(manifest.revisions["2D图像标注"] || []).toEqual(
        JSON.parse(
          await readFile("designs/prd-review-v1/manifest.json", "utf8"),
        ).revisions["2D图像标注"] || [],
      );
      expect(manifest.revisions["具身智能标注工作台"]).toEqual(
        JSON.parse(
          await readFile("designs/prd-review-v1/manifest.json", "utf8"),
        ).revisions["具身智能标注工作台"],
      );
      for (const page of manifest.pages) {
        const file = JSON.parse(
          await readFile(
            join(root, `dist/__page-prd/documents/${page.id}.json`),
            "utf8",
          ),
        );
        expect(file.content, page.id).toContain("## 功能说明");
        expect(file.content, page.id).toContain("## 交互逻辑");
        expect(file.content, page.id).toContain("## 规则与限制");
        // 归属元数据随文件发布，阅读正文不再泄露版本标识。
        const data = readIterations(file.content);
        expect(data.iterations.length, page.id).toBeGreaterThan(0);
        expect(data.body, page.id).not.toMatch(/迭代归属|【v0\.[89]|v0\.[89]/);
        for (const unit of requirementUnits(data.body))
          expect(data.iterations, page.id).toContain(data.owners[unit.key]);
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
      expect(
        manifest.revisions["数据总览"].filter(
          (row: { id?: string }) => row.id !== "prd-iterations-2026-11-08",
        ),
      ).toEqual([
        expect.objectContaining({
          version: "v0.8",
          pageIds: ["executive-dashboard"],
        }),
      ]);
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
  it("HTML附件原样发布且在部署子路径下可引用", async () => {
    const root = await realpath(
      await mkdtemp(join(tmpdir(), "prd-html-build-")),
    );
    try {
      const directory = join(root, "designs/prd-review-v1");
      await cp("designs/prd-review-v1", directory, { recursive: true });
      await symlink(
        join(process.cwd(), "node_modules"),
        join(root, "node_modules"),
        process.platform === "win32" ? "junction" : "dir",
      );
      await writeFile(join(root, "index.html"), "<h1>原业务入口</h1>");
      const name = "a".repeat(64) + ".html";
      const attachment = staticHtml(
        '<!doctype html><h1>附件</h1><script src="./keep.mjs"></script>',
      );
      await mkdir(join(directory, "documents/assets/html"), {
        recursive: true,
      });
      await writeFile(
        join(directory, "documents/assets/html", name),
        attachment,
      );
      await build({
        root,
        base: "/review/",
        configFile: false,
        logLevel: "silent",
        plugins: [pagePrdIntegrationPlugin()],
        build: { outDir: "dist" },
      });
      const output = join(root, "dist/__page-prd");
      expect(await readFile(join(output, "assets/html", name), "utf8")).toBe(
        attachment,
      );
      expect(await readFile(join(output, "attachments.js"), "utf8")).toContain(
        "mountHtmlFiles",
      );
      expect(
        JSON.parse(await readFile(join(output, "manifest.json"), "utf8"))
          .runtime.editable,
      ).toBe(false);
      await expect(readFile(join(output, "html-files"))).rejects.toThrow();
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
