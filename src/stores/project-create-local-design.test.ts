import { createPinia, setActivePinia } from "pinia";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const apiMocks = vi.hoisted(() => ({
  getDatasetListApi: vi.fn(),
  getMemberListApi: vi.fn(),
  getQualityPlanListApi: vi.fn(),
  getWorkGroupListApi: vi.fn(),
}));

vi.mock("@/api/dataset", () => ({
  getDatasetListApi: apiMocks.getDatasetListApi,
}));
vi.mock("@/api/member-management", () => ({
  getMemberListApi: apiMocks.getMemberListApi,
  getWorkGroupListApi: apiMocks.getWorkGroupListApi,
}));
vi.mock("@/api/quality-plan", () => ({
  getQualityPlanListApi: apiMocks.getQualityPlanListApi,
}));

import { useDatasetStore } from "./dataset";
import { useMemberStore } from "./member";
import { useQualityPlanStore } from "./quality-plan";

beforeEach(() => {
  sessionStorage.clear();
  sessionStorage.setItem("local-design-admin-session", "1");
  vi.stubEnv("DEV", true);
  Object.values(apiMocks).forEach((mock) => mock.mockReset());
  apiMocks.getDatasetListApi.mockResolvedValue({
    code: "0",
    data: {
      list: [{ id: 17, name: "平台数据集", status: "SUCCESS" }],
      hasRunningImport: false,
    },
  });
  apiMocks.getQualityPlanListApi.mockResolvedValue({
    list: [{ id: 23, name: "平台二审方案", levelCount: 2 }],
  });
  apiMocks.getMemberListApi.mockResolvedValue({
    list: [{ id: 1001, userName: "林玥", roleId: 3, workGroupId: 1 }],
  });
  apiMocks.getWorkGroupListApi.mockResolvedValue([
    { id: 1, groupName: "本地设计工作组" },
  ]);
  setActivePinia(createPinia());
});

afterEach(() => {
  sessionStorage.clear();
  vi.unstubAllEnvs();
});

describe("project create local design data", () => {
  it("平台列表为空时只展示既有独立数据集样例，不补造默认质检方案", async () => {
    apiMocks.getDatasetListApi.mockResolvedValue({
      code: "0",
      data: { list: [], hasRunningImport: false },
    });
    apiMocks.getQualityPlanListApi.mockResolvedValue({ list: [] });
    const dataset = useDatasetStore();
    const plans = useQualityPlanStore();
    await Promise.all([dataset.initialize(), plans.initialize()]);
    expect(dataset.datasets.every(({ id }) => id >= 910001)).toBe(true);
    expect(plans.qualityPlans).toEqual([]);
  });

  it("平台请求失败保留错误供调用方反馈，不回退独立兜底", async () => {
    apiMocks.getDatasetListApi.mockRejectedValue(new Error("数据集查询失败"));
    apiMocks.getQualityPlanListApi.mockRejectedValue(
      new Error("质检方案查询失败"),
    );
    const dataset = useDatasetStore();
    const plans = useQualityPlanStore();
    await expect(dataset.initialize()).rejects.toThrow("数据集查询失败");
    await expect(plans.initialize()).rejects.toThrow("质检方案查询失败");
    expect(dataset.datasets.every(({ id }) => id >= 910001)).toBe(true);
    expect(plans.qualityPlans).toEqual([]);
    expect(dataset.status).toBe("uninitialized");
    expect(plans.status).toBe("uninitialized");
  });
  it("本地设计会话的数据集与质检方案也使用平台列表数据", async () => {
    const memberStore = useMemberStore();
    const datasetStore = useDatasetStore();
    const qualityPlanStore = useQualityPlanStore();

    await Promise.all([
      memberStore.initialize(),
      datasetStore.initialize(),
      qualityPlanStore.initialize(),
    ]);

    expect(apiMocks.getMemberListApi).toHaveBeenCalledWith({
      pageNo: 1,
      pageSize: 10000,
    });
    expect(apiMocks.getWorkGroupListApi).toHaveBeenCalledOnce();
    expect(apiMocks.getDatasetListApi).toHaveBeenCalledTimes(1);
    expect(apiMocks.getQualityPlanListApi).toHaveBeenCalledWith({
      page: 1,
      pageSize: 10000,
    });
    expect(memberStore.tree.length).toBeGreaterThan(0);
    expect(datasetStore.datasets).toContainEqual({
      id: 17,
      name: "平台数据集",
      status: "SUCCESS",
    });
    expect(qualityPlanStore.qualityPlans).toEqual([
      { id: 23, name: "平台二审方案", levelCount: 2 },
    ]);
  });
});
