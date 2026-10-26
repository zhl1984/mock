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
import { build } from "vite";
import { describe, expect, it } from "vitest";
import { pagePrdBuildPlugin } from "./page-prd-build";

describe("PRD 静态交付", () => {
  it("构建包含真实 PRD HTML，排除说明和临时备份，保留子路径部署", async () => {
    const root = await realpath(
      await mkdtemp(join(tmpdir(), "page-prd-build-")),
    );
    try {
      await mkdir(join(root, "prototypes/platform"), { recursive: true });
      await writeFile(join(root, "index.html"), "<h1>Platform</h1>");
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
