import { useMockFileStorage } from "@/test/mock-file-storage";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createScenarioDesignApi,
  deleteScenarioDesignApi,
  getScenarioDesignDetailApi,
  getScenarioDesignListApi,
} from "./scenario-design";

useMockFileStorage();

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
});

describe("场景设计 mock", () => {
  it("关闭会话并重新加载模块后保留创建及删除结果", async () => {
    const created = await createScenarioDesignApi({
      name: "持久场景",
      description: "保存描述",
    });
    await deleteScenarioDesignApi(2);
    sessionStorage.clear();
    vi.resetModules();
    const reloaded = await import("./scenario-design");
    expect(await reloaded.getScenarioDesignDetailApi(created.id)).toMatchObject(
      { name: "持久场景", description: "保存描述" },
    );
    await expect(reloaded.getScenarioDesignDetailApi(2)).rejects.toThrow();
  });

  it("迁移旧会话数据后，关闭会话仍可恢复且不会被旧会话覆盖", async () => {
    const legacy = {
      id: 8,
      name: "旧会话场景",
      description: "",
      dataAssetCount: 0,
      projectCount: 0,
      generationTaskCount: 0,
      generationModelCount: 0,
    };
    sessionStorage.setItem("scenario-design-v1", JSON.stringify([legacy]));
    expect(await getScenarioDesignListApi()).toEqual([legacy]);
    sessionStorage.clear();
    vi.resetModules();
    const reloaded = await import("./scenario-design");
    expect(await reloaded.getScenarioDesignDetailApi(8)).toEqual(legacy);
    await reloaded.deleteScenarioDesignApi(8);
    sessionStorage.setItem("scenario-design-v1", JSON.stringify([legacy]));
    expect(await reloaded.getScenarioDesignListApi()).toEqual([]);
  });

  it("删除最高 ID 并重开页面后，新建不会复用旧场景资源编号", async () => {
    const first = await createScenarioDesignApi({
      name: "待删除",
      description: "",
    });
    await deleteScenarioDesignApi(first.id);
    sessionStorage.clear();
    vi.resetModules();
    const reloaded = await import("./scenario-design");
    const next = await reloaded.createScenarioDesignApi({
      name: "重建",
      description: "",
    });
    expect(next.id).toBeGreaterThan(first.id);
  });

  it("创建仅含基础信息的场景，去除首尾空白并初始化四项统计", async () => {
    const created = await createScenarioDesignApi({
      name: "  新场景  ",
      description: "  描述  ",
    });
    expect(await getScenarioDesignDetailApi(created.id)).toEqual({
      id: created.id,
      name: "新场景",
      description: "描述",
      dataAssetCount: 0,
      projectCount: 0,
      generationTaskCount: 0,
      generationModelCount: 0,
    });
    expect((await getScenarioDesignListApi())[0]).toEqual(created);
  });

  it("空白名称不会创建记录，描述可为空", async () => {
    const before = await getScenarioDesignListApi();
    await expect(
      createScenarioDesignApi({ name: "  ", description: "" }),
    ).rejects.toThrow();
    expect(await getScenarioDesignListApi()).toEqual(before);
    const created = await createScenarioDesignApi({
      name: "仅名称",
      description: "",
    });
    expect(created.description).toBe("");
  });

  it("删除目标记录后不可查看且不影响其他记录", async () => {
    const before = await getScenarioDesignListApi();
    const target = before[0]!;
    await deleteScenarioDesignApi(target.id);
    expect(await getScenarioDesignListApi()).toEqual(before.slice(1));
    await expect(getScenarioDesignDetailApi(target.id)).rejects.toThrow();
  });

  it("同一会话删除后新建不复用场景 ID，避免继承旧工作台资源", async () => {
    const first = await createScenarioDesignApi({
      name: "临时场景",
      description: "",
    });
    await deleteScenarioDesignApi(first.id);
    const next = await createScenarioDesignApi({
      name: "新场景",
      description: "",
    });
    expect(next.id).toBeGreaterThan(first.id);
  });

  it("刷新恢复的场景被删除后，重建也不会复用已加载的 ID", async () => {
    const saved = await createScenarioDesignApi({
      name: "刷新前场景",
      description: "",
    });
    vi.resetModules();
    const freshApi = await import("./scenario-design");
    await freshApi.getScenarioDesignDetailApi(saved.id);
    await freshApi.deleteScenarioDesignApi(saved.id);
    const next = await freshApi.createScenarioDesignApi({
      name: "刷新后场景",
      description: "",
    });
    expect(next.id).toBeGreaterThan(saved.id);
  });

  it("列表调用返回隔离快照，修改返回值不会污染存储", async () => {
    const list = await getScenarioDesignListApi();
    const id = list[0]!.id;
    const originalName = list[0]!.name;
    list[0]!.name = "被修改";
    expect((await getScenarioDesignDetailApi(id)).name).toBe(originalName);
  });
});
