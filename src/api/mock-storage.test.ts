import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** 两种发布模式共享同一会话存储，不允许文件接口或浏览器业务持久化。 */
describe.each([true, false])("本地 mock 存储 DEV=%s", (development) => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("DEV", development);
    vi.stubGlobal(
      "fetch",
      vi.fn(() => {
        throw new Error("Network forbidden");
      }),
    );
    for (const method of ["getItem", "setItem", "removeItem"] as const) {
      vi.spyOn(Storage.prototype, method).mockImplementation(() => {
        throw new Error("Persistence forbidden");
      });
    }
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("读取既有样例并隔离保存和读取副本", async () => {
    const storage = await import("./mock-storage");
    const names = (value: unknown): value is string[] =>
      Array.isArray(value) && value.every((item) => typeof item === "string");
    const source = ["保存值"];
    await storage.writeMockStorage("upload-task-mock", source);
    source.push("外部编辑");
    const saved = await storage.readMockStorage("upload-task-mock", names);
    expect(saved).toEqual(["保存值"]);
    saved!.push("未保存");
    expect(await storage.readMockStorage("upload-task-mock", names)).toEqual([
      "保存值",
    ]);
    expect(
      await storage.compareAndSwapMockStorage(
        "upload-task-mock",
        ["保存值"],
        [],
      ),
    ).toBe(true);
    expect(
      await storage.compareAndSwapMockStorage(
        "upload-task-mock",
        ["保存值"],
        source,
      ),
    ).toBe(false);
    expect(await storage.readMockStorage("upload-task-mock", names)).toEqual(
      [],
    );
    expect(fetch).not.toHaveBeenCalled();
  });

  it("无记录使用空值，未知键和错误结构拒绝读取", async () => {
    const storage = await import("./mock-storage");
    await expect(
      storage.readMockStorage("unknown-business-key", Array.isArray),
    ).rejects.toThrow("Unknown mock data");
    await storage.writeMockStorage("upload-task-mock", 42);
    await expect(
      storage.readMockStorage("upload-task-mock", Array.isArray),
    ).rejects.toThrow("Invalid mock data");
    await storage.migrateLegacyMockStorage();
    expect(fetch).not.toHaveBeenCalled();
  });
});
