import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";

import type { Dataset } from "@/api/dataset";
import { getDatasetListApi } from "@/api/dataset";
import { useDatasetStore } from "@/stores/dataset";

vi.mock("@/api/dataset", async () => {
  const actual =
    await vi.importActual<typeof import("@/api/dataset")>("@/api/dataset");
  return { ...actual, getDatasetListApi: vi.fn() };
});

const mockedGetDatasetListApi = vi.mocked(getDatasetListApi);
const dataset: Dataset = {
  id: 1,
  name: "demo",
  dataType: "TYPE",
  status: null,
  itemCount: 1,
  projectReferenceCount: 0,
  description: null,
  isDeleted: false,
  createdAt: null,
  updatedAt: null,
};

describe("dataset store", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    setActivePinia(createPinia());
    mockedGetDatasetListApi.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("reuses concurrent initialization and replaces the full collection", async () => {
    let resolveRequest: (value: {
      list: Dataset[];
      hasRunningImport: boolean;
    }) => void = () => undefined;
    mockedGetDatasetListApi.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveRequest = resolve;
      }),
    );

    const store = useDatasetStore();
    const first = store.initialize();
    const second = store.initialize();
    expect(mockedGetDatasetListApi).toHaveBeenCalledTimes(1);
    resolveRequest({ list: [dataset], hasRunningImport: false });
    await Promise.all([first, second]);

    expect(store.status).toBe("initialized");
    expect(store.datasets).toEqual([dataset]);
    expect(mockedGetDatasetListApi).toHaveBeenCalledTimes(1);
  });

  it("resets status after failure and allows refresh retry", async () => {
    mockedGetDatasetListApi
      .mockRejectedValueOnce(new Error("failed"))
      .mockResolvedValueOnce({ list: [dataset], hasRunningImport: false });

    const store = useDatasetStore();
    await expect(store.initialize()).rejects.toThrow("failed");
    expect(store.status).toBe("uninitialized");
    await store.refresh();
    expect(store.status).toBe("initialized");
    expect(store.datasets).toEqual([dataset]);
  });

  it("refreshes after 30 seconds when the API marks data as stale", async () => {
    mockedGetDatasetListApi
      .mockResolvedValueOnce({ list: [dataset], hasRunningImport: true })
      .mockResolvedValueOnce({ list: [dataset], hasRunningImport: false });

    const store = useDatasetStore();
    await store.initialize();
    expect(mockedGetDatasetListApi).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(30_000);
    expect(mockedGetDatasetListApi).toHaveBeenCalledTimes(2);
  });

  it("cancels the pending timer and refreshes immediately on external initialize", async () => {
    mockedGetDatasetListApi
      .mockResolvedValueOnce({ list: [dataset], hasRunningImport: true })
      .mockResolvedValueOnce({ list: [dataset], hasRunningImport: false });

    const store = useDatasetStore();
    await store.initialize();
    await store.initialize();
    expect(mockedGetDatasetListApi).toHaveBeenCalledTimes(2);

    await vi.advanceTimersByTimeAsync(30_000);
    expect(mockedGetDatasetListApi).toHaveBeenCalledTimes(2);
  });
});
