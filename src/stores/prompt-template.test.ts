import { beforeEach, expect, it, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { getPromptTemplateListApi } from "@/api/prompt-template";
import { usePromptTemplateStore } from "@/stores/prompt-template";

vi.mock("@/api/prompt-template", () => ({ getPromptTemplateListApi: vi.fn() }));
// 每个测试使用独立 Pinia，防止共享缓存掩盖初始化回归。
beforeEach(() => {
  setActivePinia(createPinia());
  vi.resetAllMocks();
});
it("合并并发初始化并复用完整原始集合", async () => {
  const rows = [
    {
      id: "000013",
      name: "示例",
      types: ["structured"],
      description: "",
      createdAt: null,
      creatorName: null,
    },
  ];
  vi.mocked(getPromptTemplateListApi).mockResolvedValue(rows);
  const store = usePromptTemplateStore();
  await Promise.all([store.initialize(), store.initialize()]);
  await store.initialize();
  expect(getPromptTemplateListApi).toHaveBeenCalledTimes(1);
  expect(store.list).toBe(rows);
  expect(usePromptTemplateStore().list).toBe(rows);
});
it("刷新整体替换集合", async () => {
  vi.mocked(getPromptTemplateListApi)
    .mockResolvedValueOnce([])
    .mockResolvedValueOnce([]);
  const store = usePromptTemplateStore();
  await store.initialize();
  const previous = store.list;
  await store.refresh();
  expect(store.list).not.toBe(previous);
  expect(getPromptTemplateListApi).toHaveBeenCalledTimes(2);
});
it("失败结束加载且允许重试", async () => {
  vi.mocked(getPromptTemplateListApi)
    .mockRejectedValueOnce(new Error("失败"))
    .mockResolvedValueOnce([]);
  const store = usePromptTemplateStore();
  await expect(store.initialize()).rejects.toThrow("失败");
  expect(store.loading).toBe(false);
  expect(store.initialized).toBe(false);
  await store.initialize();
  expect(store.initialized).toBe(true);
});

it("获取 store 即自动加载，其他调用方无需手动初始化", async () => {
  vi.mocked(getPromptTemplateListApi).mockResolvedValue([]);
  const store = usePromptTemplateStore();
  expect(getPromptTemplateListApi).toHaveBeenCalledTimes(1);
  expect(store.loading).toBe(true);
  await vi.waitFor(() => expect(store.initialized).toBe(true));
  usePromptTemplateStore();
  expect(getPromptTemplateListApi).toHaveBeenCalledTimes(1);
});
