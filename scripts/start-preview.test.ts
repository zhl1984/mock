// @vitest-environment node
import { createHash } from "node:crypto";
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const spawn = vi.hoisted(() => vi.fn(() => ({ on: vi.fn() })));
vi.mock("node:child_process", () => ({ spawn }));
const projectRoot = realpathSync(fileURLToPath(new URL("..", import.meta.url)));
const projectId = createHash("sha256").update(projectRoot).digest("hex");

/** 执行真实启动脚本，仅替代网络探测和进程出口，避免测试占用实际开发端口。 */
async function runLauncher() {
  const path = "./start-preview.mjs";
  return import(path);
}

beforeEach(() => {
  vi.resetModules();
  spawn.mockClear();
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(process, "exit").mockImplementation((code) => {
    throw new Error(`exit:${code}`);
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("本地预览启动身份", () => {
  it("仅复用当前目录已运行的开发服务", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(null, {
          headers: { "X-Dev-Project": projectId },
        }),
      ),
    );
    await expect(runLauncher()).rejects.toThrow("exit:0");
    expect(spawn).not.toHaveBeenCalled();
  });

  it.each([undefined, "another-project"])(
    "其他或未知服务占用端口时拒绝误复用：%s",
    async (id) => {
      vi.stubGlobal(
        "fetch",
        vi.fn().mockResolvedValue(
          new Response(null, {
            headers: id ? { "X-Dev-Project": id } : {},
          }),
        ),
      );
      await expect(runLauncher()).rejects.toThrow("exit:1");
      expect(spawn).not.toHaveBeenCalled();
      expect(console.error).toHaveBeenCalledWith(
        expect.stringContaining("3000"),
      );
    },
  );

  it("端口空闲时固定从脚本所属项目启动，禁止静默切换端口", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockRejectedValue(
          new TypeError("fetch failed", { cause: { code: "ECONNREFUSED" } }),
        ),
    );
    await runLauncher();
    expect(spawn).toHaveBeenCalledWith(
      process.execPath,
      expect.arrayContaining(["--strictPort", "--port", "3000"]),
      expect.objectContaining({ cwd: projectRoot }),
    );
  });

  it("探测超时不能当作空闲端口启动另一个服务", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("timeout")));
    await expect(runLauncher()).rejects.toThrow("exit:1");
    expect(spawn).not.toHaveBeenCalled();
  });
});
