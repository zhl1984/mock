import { createPinia, disposePinia, setActivePinia } from "pinia";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useDatasetStore } from "./dataset";

const { getDatasetListApi } = vi.hoisted(() => ({
  getDatasetListApi: vi.fn(),
}));
vi.mock("@/api/dataset", () => ({ getDatasetListApi }));

afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe("数据集自动刷新", () => {
  it("向量处理或导入未完成时继续刷新，两者结束后停止", async () => {
    vi.useFakeTimers();
    const pinia = createPinia();
    setActivePinia(pinia);
    getDatasetListApi
      .mockResolvedValueOnce({
        code: "0",
        data: {
          list: [],
          hasRunningImport: false,
          hasPendingVectorProcessing: true,
        },
      })
      .mockResolvedValueOnce({
        code: "0",
        data: {
          list: [],
          hasRunningImport: true,
          hasPendingVectorProcessing: false,
        },
      })
      .mockResolvedValueOnce({
        code: "0",
        data: {
          list: [],
          hasRunningImport: false,
          hasPendingVectorProcessing: false,
        },
      });
    const store = useDatasetStore();
    await store.initialize();
    expect(getDatasetListApi).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(getDatasetListApi).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(getDatasetListApi).toHaveBeenCalledTimes(3);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(getDatasetListApi).toHaveBeenCalledTimes(3);
    disposePinia(pinia);
  });
});
