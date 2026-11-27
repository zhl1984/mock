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
  it("初始样例覆盖全部项目场景类型并保留原有场景编号", async () => {
    const list = await getScenarioDesignListApi();
    expect(list.map((item) => item.name)).toEqual([
      "自动驾驶",
      "医学影像",
      "具身智能",
      "智能制造",
      "集成电路",
      "生命科学",
      "遥感测绘",
      "轨道交通",
      "低空经济",
      "其他",
    ]);
    expect(list.slice(0, 2).map((item) => item.id)).toEqual([1, 2]);
    expect(new Set(list.map((item) => item.id)).size).toBe(list.length);
    expect(list.every((item) => item.description.trim())).toBe(true);
    // 新增分类暂无关联资源，列表不得冒用自动驾驶资源数量。
    expect(list.slice(2).every((item) => item.dataAssetCount === 0)).toBe(true);
  });

  it("重新加载后恢复内置场景并清除当前会话的增删改", async () => {
    vi.doUnmock("@/mock/shared/storage");
    vi.restoreAllMocks();
    vi.resetModules();
    const current = await import("./scenario-design");
    const original = await current.getScenarioDesignDetailApi(2);
    const created = await current.createScenarioDesignApi({
      name: "会话场景",
      description: "保存描述",
    });
    await current.deleteScenarioDesignApi(2);
    expect(await current.getScenarioDesignDetailApi(created.id)).toMatchObject({
      name: "会话场景",
    });
    vi.resetModules();
    const reloaded = await import("./scenario-design");
    await expect(
      reloaded.getScenarioDesignDetailApi(created.id),
    ).rejects.toThrow();
    expect(await reloaded.getScenarioDesignDetailApi(2)).toEqual(original);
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

  it("列表调用返回隔离快照，修改返回值不会污染存储", async () => {
    const list = await getScenarioDesignListApi();
    const id = list[0]!.id;
    const originalName = list[0]!.name;
    list[0]!.name = "被修改";
    expect((await getScenarioDesignDetailApi(id)).name).toBe(originalName);
  });
});
