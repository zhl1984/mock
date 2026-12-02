// @vitest-environment node
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { realpathSync } from "node:fs";
import { createHash } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import { loadConfigFromFile, optimizeDeps, resolveConfig } from "vite";

const temporaryDirectories: string[] = [];
afterEach(async () => {
  await Promise.all(
    temporaryDirectories
      .splice(0)
      .map((directory) => rm(directory, { recursive: true, force: true })),
  );
});

/** 加载项目的真实启动配置，避免用测试内复制的配置代替实际修复。 */
async function loadProjectConfig(command: "serve" | "build") {
  const loaded = await loadConfigFromFile({
    command,
    mode: command === "serve" ? "development" : "production",
  });
  if (!loaded) throw new Error("Project Vite config not found");
  return loaded.config;
}

/** 用真实优化器生成依赖入口与哈希，隔离缓存目录且不启动监听端口。 */
async function optimizeProjectDependencies(directory: string) {
  const project = await loadProjectConfig("serve");
  const config = await resolveConfig(
    {
      configFile: false,
      root: process.cwd(),
      cacheDir: directory,
      logLevel: "silent",
      resolve: project.resolve,
      optimizeDeps: {
        ...project.optimizeDeps,
        entries: [],
        include: ["vue"],
        noDiscovery: true,
      },
    },
    "serve",
    "development",
  );
  const metadata = await optimizeDeps(config, false);
  const entry = metadata.optimized.vue;
  expect(entry).toBeDefined();
  expect(await readFile(entry!.file, "utf8")).toContain("export");
  return {
    metadata,
    entryModifiedAt: (await stat(entry!.file)).mtimeMs,
    headers: project.server?.headers,
  };
}

describe("开发依赖缓存版本", () => {
  it("开发配置带当前目录身份且禁止端口冲突后自动换端口", async () => {
    const project = await loadProjectConfig("serve");
    expect(project.server?.strictPort).toBe(true);
    expect(project.server?.headers?.["X-Dev-Project"]).toBe(
      createHash("sha256").update(realpathSync(process.cwd())).digest("hex"),
    );
  });
  it("连续启动复用同一份依赖优化缓存", async () => {
    const directory = await mkdtemp(join(tmpdir(), "vite-cache-regression-"));
    temporaryDirectories.push(directory);
    const first = await optimizeProjectDependencies(directory);
    const second = await optimizeProjectDependencies(directory);
    expect(second.metadata.configHash).toBe(first.metadata.configHash);
    expect(second.metadata.browserHash).toBe(first.metadata.browserHash);
    expect(second.entryModifiedAt).toBe(first.entryModifiedAt);
    expect(first.headers).toMatchObject({ "Cache-Control": "no-store" });
    expect(second.headers).toMatchObject({ "Cache-Control": "no-store" });
  });

  it("生产构建沿用部署缓存策略", async () => {
    const project = await loadProjectConfig("build");
    expect(project.server?.headers?.["Cache-Control"]).toBeUndefined();
    expect(project.server?.headers?.["X-Dev-Project"]).toBeUndefined();
  });

  it("构建预览沿用部署缓存策略", async () => {
    const loaded = await loadConfigFromFile({
      command: "serve",
      mode: "production",
      isPreview: true,
    });
    expect(loaded?.config.server?.headers?.["Cache-Control"]).toBeUndefined();
  });
});
