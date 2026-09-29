import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it, vi } from "vitest";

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
  setActivePinia(createPinia());
});

describe("project create local design data", () => {
  it("本地设计会话初始化新建项目依赖数据时不请求后端", async () => {
    const memberStore = useMemberStore();
    const datasetStore = useDatasetStore();
    const qualityPlanStore = useQualityPlanStore();

    await Promise.all([
      memberStore.initialize(),
      datasetStore.initialize(),
      qualityPlanStore.initialize(),
    ]);

    expect(apiMocks.getMemberListApi).not.toHaveBeenCalled();
    expect(apiMocks.getWorkGroupListApi).not.toHaveBeenCalled();
    expect(apiMocks.getDatasetListApi).not.toHaveBeenCalled();
    expect(apiMocks.getQualityPlanListApi).not.toHaveBeenCalled();
    expect(memberStore.tree.length).toBeGreaterThan(0);
    expect(datasetStore.datasets.length).toBeGreaterThan(0);
    expect(qualityPlanStore.qualityPlans.length).toBeGreaterThan(0);
  });
});
