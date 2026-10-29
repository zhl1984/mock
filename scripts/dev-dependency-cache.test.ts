// @vitest-environment node
import { mkdtemp, readFile, rm } from "node:fs/promises";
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
async function optimizeProjectDependencies() {
  const project = await loadProjectConfig("serve");
  const directory = await mkdtemp(join(tmpdir(), "vite-cache-regression-"));
  temporaryDirectories.push(directory);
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
  return { metadata, headers: project.server?.headers };
}

describe("开发依赖缓存版本", () => {
  it("开发配置带当前目录身份且禁止端口冲突后自动换端口", async () => {
    const project = await loadProjectConfig("serve");
    expect(project.server?.strictPort).toBe(true);
    expect(project.server?.headers?.["X-Dev-Project"]).toBe(
      createHash("sha256").update(realpathSync(process.cwd())).digest("hex"),
    );
  });
  it("连续启动生成不同优化哈希，阻止旧浏览器入口复用相同版本", async () => {
    const first = await optimizeProjectDependencies();
    const second = await optimizeProjectDependencies();
    expect(second.metadata.configHash).not.toBe(first.metadata.configHash);
    expect(second.metadata.browserHash).not.toBe(first.metadata.browserHash);
    expect(first.headers).toMatchObject({ "Cache-Control": "no-store" });
    expect(second.headers).toMatchObject({ "Cache-Control": "no-store" });
  });

  it("生产构建不附加开发缓存代次，也不覆盖部署缓存策略", async () => {
    const project = await loadProjectConfig("build");
    expect(
      project.optimizeDeps?.esbuildOptions?.define
        ?.__DEV_DEPENDENCY_CACHE_GENERATION__,
    ).toBeUndefined();
    expect(project.server?.headers?.["Cache-Control"]).toBeUndefined();
    expect(project.server?.headers?.["X-Dev-Project"]).toBeUndefined();
  });

  it("构建预览沿用部署缓存策略，不创建开发优化版本", async () => {
    const loaded = await loadConfigFromFile({
      command: "serve",
      mode: "production",
      isPreview: true,
    });
    expect(
      loaded?.config.optimizeDeps?.esbuildOptions?.define
        ?.__DEV_DEPENDENCY_CACHE_GENERATION__,
    ).toBeUndefined();
    expect(loaded?.config.server?.headers?.["Cache-Control"]).toBeUndefined();
  });
});
