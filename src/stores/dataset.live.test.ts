import {
  useMockFileStorage,
  writeTestMockRecord,
} from "@/test/mock-file-storage";
useMockFileStorage();
import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it, vi } from "vitest";
const apis = vi.hoisted(() => ({ platform: vi.fn(), search: vi.fn() }));
vi.mock("@/api/dataset", () => ({ getDatasetListApi: apis.platform }));
vi.mock("@/api/semantic-search/dataset-adapter", () => ({
  getSearchDesignDatasets: apis.search,
}));
import { useDatasetStore } from "./dataset";
beforeEach(() => {
  setActivePinia(createPinia());
  apis.platform.mockReset();
  apis.search.mockReset();
});
describe("平台数据集与检索测试服务隔离", () => {
  it("检索服务故障不阻止既有平台数据集请求和展示，同时向调用方报告失败", async () => {
    apis.search.mockRejectedValue(new Error("search offline"));
    apis.platform.mockResolvedValue({
      code: "0",
      data: { list: [{ id: 7, name: "existing" }] },
    });
    const store = useDatasetStore();
    await expect(store.refresh()).rejects.toThrow("search offline");
    expect(apis.platform).toHaveBeenCalledOnce();
    expect(store.datasets.map((item) => item.id)).toEqual([920011, 920012, 7]);
  });
  it("既有平台接口故障时，已上传的检索数据集仍可浏览并报告平台错误", async () => {
    apis.search.mockResolvedValue([{ id: 920001, name: "uploaded" }]);
    apis.platform.mockRejectedValue(new Error("platform offline"));
    const store = useDatasetStore();
    await expect(store.refresh()).rejects.toThrow("platform offline");
    expect(store.datasets.map((item) => item.id)).toEqual([
      920011, 920012, 920001,
    ]);
  });
  it("刷新共享集合时保留新建身份和引用副本", async () => {
    apis.platform.mockResolvedValue({
      code: "0",
      data: { list: [{ id: 7, name: "existing", createdAt: null }] },
    });
    apis.search.mockResolvedValue([]);
    const identity = {
      datasetCode: "20261106123456",
      createdBy: "创建人",
      createdAt: "2026-11-06T04:34:56.000Z",
    };
    await writeTestMockRecord("dataset-catalog-v1", {
      schema: 1,
      identities: { 7: identity },
      llmDemoSceneIds: [],
      copies: [
        {
          dataset: {
            id: 20261106123500,
            name: "existing-副本",
            sourceDatasetId: 7,
          },
          samples: [],
        },
      ],
    });
    const store = useDatasetStore();
    await store.refresh();
    expect(store.datasets.find((dataset) => dataset.id === 7)).toMatchObject(
      identity,
    );
    expect(
      store.datasets.find((dataset) => dataset.id === 20261106123500)
        ?.sourceDatasetId,
    ).toBe(7);
    await store.refreshCatalog();
    expect(store.datasets).toHaveLength(4);
    expect(store.datasets.find(({ id }) => id === 920011)?.sceneIds).toEqual(
      [],
    );
  });
});
