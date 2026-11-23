// @vitest-environment node
import {
  mkdtemp,
  mkdir,
  readFile,
  writeFile,
  rm,
  realpath,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build, createServer } from "vite";
import { describe, expect, it } from "vitest";
import { pagePrdBuildPlugin } from "./page-prd-build";

describe("PRD 与已接入工作台静态交付", () => {
  it("构建包含完整 PRD 和 VLA HTML，排除说明和备份并保留子路径部署", async () => {
    const root = await realpath(
      await mkdtemp(join(tmpdir(), "page-prd-build-")),
    );
    try {
      await mkdir(join(root, "prototypes/platform"), { recursive: true });
      await writeFile(join(root, "index.html"), "<h1>Platform</h1>");
      const workbenchPath = "designs/vla-workbench-v2/workbench.html";
      await mkdir(join(root, "designs/vla-workbench-v2"), { recursive: true });
      const workbench =
        '<!doctype html><title>驾驶 VLA · 数据标注工作台</title><script>window.VLA_IMAGE_ASSETS={sample:"data:image/jpeg;base64,example"}</script>';
      await writeFile(join(root, workbenchPath), workbench);
      const occPath = "designs/occ-workbench/workbench.html";
      const occHtml = "<!doctype html><title>城市道路 OCC 标注</title>";
      await mkdir(join(root, "designs/occ-workbench"), { recursive: true });
      await writeFile(join(root, occPath), occHtml);
      await writeFile(
        join(root, "designs/vla-workbench-v2/requirements.md"),
        "private notes",
      );
      const html =
        "<!doctype html><title>功能 PRD</title><main>本地与远端使用同一文档</main>";
      await writeFile(join(root, "prototypes/platform/index.html"), html);
      await writeFile(join(root, "prototypes/platform/index.html.bak"), "old");
      await writeFile(
        join(root, "prototypes/platform/requirements.md"),
        "requirements",
      );
      await build({
        root,
        base: "/review/",
        configFile: false,
        logLevel: "silent",
        plugins: [pagePrdBuildPlugin()],
        build: { outDir: "dist" },
      });
      expect(
        await readFile(
          join(root, "dist/prototypes/platform/index.html"),
          "utf8",
        ),
      ).toBe(html);
      expect(await readFile(join(root, "dist", workbenchPath), "utf8")).toBe(
        workbench,
      );
      expect(await readFile(join(root, "dist", occPath), "utf8")).toBe(occHtml);
      const server = await createServer({
        root,
        base: "/review/",
        configFile: false,
        logLevel: "silent",
        plugins: [pagePrdBuildPlugin()],
        server: { host: "127.0.0.1", port: 0 },
      });
      try {
        await server.listen();
        const address = server.httpServer?.address();
        if (!address || typeof address === "string") {
          throw new Error("Vite test server has no TCP address");
        }
        const response = await fetch(
          `http://127.0.0.1:${address.port}/review/${workbenchPath}?projectId=PJLOCAL9009`,
        );
        expect(response.headers.get("content-type")).toContain("text/html");
        expect(await response.text()).toBe(workbench);
        const occResponse = await fetch(
          `http://127.0.0.1:${address.port}/review/${occPath}`,
        );
        expect(occResponse.headers.get("content-type")).toContain("text/html");
        expect(await occResponse.text()).toBe(occHtml);
      } finally {
        await server.close();
      }
      await expect(
        readFile(join(root, "dist/designs/vla-workbench-v2/requirements.md")),
      ).rejects.toThrow();
      await expect(
        readFile(join(root, "dist/prototypes/platform/index.html.bak")),
      ).rejects.toThrow();
      await expect(
        readFile(join(root, "dist/prototypes/platform/requirements.md")),
      ).rejects.toThrow();
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
