import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** 远端静态页面没有文件服务，也不允许以浏览器持久化替代项目样例。 */
beforeEach(() => {
  vi.resetModules();
  vi.stubEnv("DEV", false);
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(new Response("<!doctype html><html></html>")),
  );
  for (const method of ["getItem", "setItem", "removeItem"] as const) {
    vi.spyOn(Storage.prototype, method).mockImplementation(() => {
      throw new Error("Browser persistence forbidden");
    });
  }
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

/** 读取默认项目的真实业务快照，确保具身入口随静态构建分发。 */
describe("静态部署内置 mock", () => {
  it("普通HTTP缺少structuredClone时仍可读写内置样例，副本隔离与CAS不变", async () => {
    vi.stubGlobal("structuredClone", undefined);
    const { readBundledMockRecord } = await import("./bundled-mock-storage");
    const initial = readBundledMockRecord("image-annotation-mock:sample-1");
    expect(initial).toMatchObject({ results: expect.any(Array) });
    const storage = await import("./mock-storage");
    const rows = (value: unknown): value is Array<{ values: number[] }> =>
      Array.isArray(value) && value.every((item) => Array.isArray(item.values));
    const source = [{ values: [1] }];
    await storage.writeMockStorage("upload-task-mock", source);
    source[0]!.values.push(2);
    const copy = await storage.readMockStorage("upload-task-mock", rows);
    expect(copy).toEqual([{ values: [1] }]);
    copy![0]!.values.push(3);
    expect(await storage.readMockStorage("upload-task-mock", rows)).toEqual([
      { values: [1] },
    ]);
    expect(
      await storage.compareAndSwapMockStorage(
        "upload-task-mock",
        [{ values: [1] }],
        [],
      ),
    ).toBe(true);
    expect(
      await storage.compareAndSwapMockStorage(
        "upload-task-mock",
        [{ values: [1] }],
        source,
      ),
    ).toBe(false);
    expect(await storage.readMockStorage("upload-task-mock", rows)).toEqual([]);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("在代理返回 HTML 时仍直接读取项目、任务及标注样例，不访问网络或浏览器保存", async () => {
    const { getProjectDesignRows } = await import("./project-design");
    const { loadEmbodiedEpisode } = await import(
      "./embodied-annotation-workbench"
    );
    expect(
      (await getProjectDesignRows()).find(
        (row) => row.projectCode === "PJLOCAL9008",
      )?.projectName,
    ).toBe("测试具身智能");
    const saved = await loadEmbodiedEpisode({
      projectId: "PJLOCAL9008",
      taskId: "project-task-1",
      itemId: "project-sample-1",
    });
    expect(saved.episode.id).toBe("EP-20260908-000021");
    expect(saved.episode.actions.length).toBeGreaterThan(0);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("会话内操作可保存空集合并保持副本隔离，重建页面恢复内置文件", async () => {
    const storage = await import("./mock-storage");
    const names = (value: unknown): value is string[] =>
      Array.isArray(value) && value.every((item) => typeof item === "string");
    await storage.writeMockStorage("upload-task-mock", ["当前页面"]);
    const loaded = await storage.readMockStorage("upload-task-mock", names);
    loaded!.push("未保存编辑");
    expect(await storage.readMockStorage("upload-task-mock", names)).toEqual([
      "当前页面",
    ]);
    await storage.writeMockStorage("upload-task-mock", []);
    expect(await storage.readMockStorage("upload-task-mock", names)).toEqual(
      [],
    );
    vi.resetModules();
    const reloaded = await import("./mock-storage");
    expect(
      await reloaded.readMockStorage("upload-task-mock", names),
    ).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("场景、标签和上传 mock 也直接使用内置样例或源码默认值", async () => {
    const { getScenarioDesignListApi } = await import("./scenario-design");
    const { getWorkbenchApi } = await import("./scenario-workbench");
    const { getLabelTemplateMocks } = await import(
      "@/views/label-management/mock-data"
    );
    const { readUploadTaskMock } = await import("./upload-task-mock");
    expect(
      (await getScenarioDesignListApi()).some((item) => item.id === 1),
    ).toBe(true);
    expect((await getWorkbenchApi(1)).assets.length).toBeGreaterThan(0);
    expect((await getLabelTemplateMocks()).length).toBeGreaterThan(0);
    expect(await readUploadTaskMock()).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("未知键和无效保存结果明确拒绝，不偷偷回退文件接口", async () => {
    const storage = await import("./mock-storage");
    const strings = (value: unknown): value is string[] =>
      Array.isArray(value) && value.every((item) => typeof item === "string");
    await expect(storage.writeMockStorage("auth-token", {})).rejects.toThrow(
      "Unknown mock data",
    );
    await storage.writeMockStorage("upload-task-mock", null);
    await expect(
      storage.readMockStorage("upload-task-mock", strings),
    ).rejects.toThrow("Invalid mock data");
    expect(fetch).not.toHaveBeenCalled();
  });
});
