import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { isReactive } from "vue";
import { getScenarioListApi, type ScenarioPage } from "@/api/scenario";
import { useScenarioStore } from "@/stores/scenario";

vi.mock("@/api/scenario", () => ({ getScenarioListApi: vi.fn() }));
const request = vi.mocked(getScenarioListApi);
const initialPage: ScenarioPage = {
  pageNo: 1,
  pageSize: 1000,
  total: 1,
  list: [
    {
      id: 1,
      sceneName: "医学影像",
      description: "CT",
      createdAt: "",
      updatedAt: "",
      datasetCount: 0,
      projectCount: 0,
      taskCount: 0,
      defaultScene: false,
    },
  ],
};

/** 控制请求完成时机，覆盖变更发生在旧查询尚未返回的边界。 */
function deferred() {
  let resolve!: (value: ScenarioPage) => void;
  const promise = new Promise<ScenarioPage>((accept) => {
    resolve = accept;
  });
  return { promise, resolve };
}

beforeEach(() => {
  setActivePinia(createPinia());
  vi.resetAllMocks();
});

describe("全局业务场景缓存", () => {
  it("并发初始化只加载一次 1000 条缓存，后续使用不重复请求", async () => {
    request.mockResolvedValue(initialPage);
    const store = useScenarioStore();
    await Promise.all([store.initialize(), store.initialize()]);
    await store.initialize();
    expect(request).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledWith({ pageNo: 1, pageSize: 1000 });
    expect(store.scenarios).toEqual(initialPage.list);
    expect(store.status).toBe("initialized");
    expect(isReactive(store.scenarios[0])).toBe(false);
  });

  it("刷新复用进行中的初始化请求，不追加查询", async () => {
    const pending = deferred();
    request
      .mockReturnValueOnce(pending.promise)
      .mockResolvedValueOnce({ ...initialPage, list: [] });
    const store = useScenarioStore();
    const initial = store.initialize();
    const refresh = store.refresh();
    pending.resolve(initialPage);
    await Promise.all([initial, refresh]);
    expect(request).toHaveBeenCalledTimes(1);
    expect(store.scenarios).toEqual(initialPage.list);
  });

  it("刷新失败保留上次缓存并可重试，不将失败标记为已加载", async () => {
    request
      .mockResolvedValueOnce(initialPage)
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce({ ...initialPage, list: [] });
    const store = useScenarioStore();
    await store.initialize();
    await expect(store.refresh()).rejects.toThrow("offline");
    expect(store.status).toBe("uninitialized");
    expect(store.scenarios).toEqual(initialPage.list);
    await store.initialize();
    expect(store.scenarios).toEqual([]);
  });
});

it("并发刷新复用同一个进行中的请求", async () => {
  request.mockResolvedValueOnce(initialPage);
  const store = useScenarioStore();
  await store.initialize();
  const pending = deferred();
  request
    .mockReturnValueOnce(pending.promise)
    .mockResolvedValueOnce({ ...initialPage, list: [] });
  const first = store.refresh();
  await vi.waitFor(() => expect(request).toHaveBeenCalledTimes(2));
  // 请求尚未完成时再次刷新，按约定直接复用，不排队追加查询。
  const second = store.refresh();
  pending.resolve(initialPage);
  await Promise.all([first, second]);
  expect(request).toHaveBeenCalledTimes(2);
  expect(store.scenarios).toEqual(initialPage.list);
});
