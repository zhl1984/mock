import { createApp, h } from "vue";
import { message } from "ant-design-vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  getLabelTemplateListApi,
  type LabelTemplatePage,
} from "@/api/label-template";
import { useTemplateList } from "./useTemplateList";

vi.mock("@/api/label-template", () => ({ getLabelTemplateListApi: vi.fn() }));
vi.mock("ant-design-vue", () => ({ message: { error: vi.fn() } }));
vi.mock("@/locales", () => ({ i18n: { global: { t: (key: string) => key } } }));
const listApi = vi.mocked(getLabelTemplateListApi);
const cleanup: (() => void)[] = [];
/** 用真实组件生命周期挂载 composable，保证卸载请求保护也可验证。 */
function mountList() {
  let state!: ReturnType<typeof useTemplateList>;
  const root = document.createElement("div");
  const app = createApp({
    setup() {
      state = useTemplateList();
      return () => h("div");
    },
  });
  app.mount(root);
  cleanup.push(() => app.unmount());
  return state;
}
/** 可控响应顺序用于重现筛选请求竞态。 */
function deferredPage() {
  let resolve!: (page: LabelTemplatePage) => void;
  const promise = new Promise<LabelTemplatePage>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}
beforeEach(() => {
  vi.clearAllMocks();
  listApi.mockReset();
  listApi.mockResolvedValue({ list: [], total: 0 });
});
afterEach(() => {
  cleanup.splice(0).forEach((unmount) => unmount());
});

describe("模板列表服务查询", () => {
  it("输入停顿 0.4 秒后才搜索，连续输入只提交最后一次", async () => {
    vi.useFakeTimers();
    try {
      const state = mountList();
      state.keyword.value = "模";
      state.handleKeywordInput();
      state.keyword.value = "模板";
      state.handleKeywordInput();
      await vi.advanceTimersByTimeAsync(399);
      expect(listApi).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1);
      expect(listApi).toHaveBeenCalledOnce();
      expect(listApi).toHaveBeenCalledWith(
        expect.objectContaining({ keyword: "模板", pageNo: 1 }),
      );
    } finally {
      vi.useRealTimers();
    }
  });
  it("相同关键词的再次提交不重复请求", () => {
    const state = mountList();
    state.keyword.value = " 模板 ";
    state.handleSearch();
    state.keyword.value = "模板";
    state.handleSearch();
    expect(listApi).toHaveBeenCalledOnce();
    expect(listApi).toHaveBeenCalledWith(
      expect.objectContaining({ keyword: "模板", pageNo: 1 }),
    );
  });
  it("页大小变化回第一页并保留已提交搜索和筛选", async () => {
    const state = mountList();
    state.keyword.value = "  模板  ";
    state.handleSearch();
    await Promise.resolve();
    state.pagination.current = 3;
    state.keyword.value = "尚未提交";
    state.handleTableFilter({
      filters: { categoryId: [["image", "text"]], modelMatched: [["false"]] },
      pagination: { current: 3, pageSize: 20 },
    });
    expect(listApi).toHaveBeenLastCalledWith({
      keyword: "模板",
      categoryIds: ["image", "text"],
      modelMatched: false,
      pageNo: 1,
      pageSize: 20,
    });
    expect(state.pagination.current).toBe(1);
  });
  it("重复查询事件不发请求，翻页使用新页码", () => {
    const state = mountList();
    state.handleTableFilter({
      filters: {},
      pagination: { current: 1, pageSize: 10 },
    });
    expect(listApi).not.toHaveBeenCalled();
    state.handleTableFilter({
      filters: {},
      pagination: { current: 2, pageSize: 10 },
    });
    expect(listApi).toHaveBeenLastCalledWith(
      expect.objectContaining({ pageNo: 2 }),
    );
  });
  it("多选完整传递，翻页保留条件，取消一项或重置均回第一页", () => {
    const state = mountList();
    const select = (categoryId: string[] | null, current = 1) =>
      state.handleTableFilter({
        filters: { categoryId: categoryId === null ? null : [categoryId] },
        pagination: { current, pageSize: 10 },
      });
    select(["image", "text"]);
    expect(listApi).toHaveBeenLastCalledWith(
      expect.objectContaining({ categoryIds: ["image", "text"], pageNo: 1 }),
    );
    select(["text", "image"]);
    expect(listApi).toHaveBeenCalledTimes(1);
    select(["image", "text"], 2);
    expect(listApi).toHaveBeenLastCalledWith(
      expect.objectContaining({ categoryIds: ["image", "text"], pageNo: 2 }),
    );
    select(["text"], 2);
    expect(listApi).toHaveBeenLastCalledWith(
      expect.objectContaining({ categoryIds: ["text"], pageNo: 1 }),
    );
    select(["text"], 2);
    select(null, 2);
    expect(listApi).toHaveBeenLastCalledWith(
      expect.objectContaining({ categoryIds: [], pageNo: 1 }),
    );
    const calls = listApi.mock.calls.length;
    select([]);
    expect(listApi).toHaveBeenCalledTimes(calls);
  });
  it("模型复选支持是、否、全选和清空，并保留类型与分页条件", () => {
    const state = mountList();
    const select = (modelMatched: string[] | null, current = 1) =>
      state.handleTableFilter({
        filters: {
          categoryId: [["image", "text"]],
          modelMatched: modelMatched === null ? null : [modelMatched],
        },
        pagination: { current, pageSize: 10 },
      });
    select(["true"]);
    expect(listApi).toHaveBeenLastCalledWith(
      expect.objectContaining({
        modelMatched: true,
        categoryIds: ["image", "text"],
        pageNo: 1,
      }),
    );
    select(["true"], 2);
    expect(listApi).toHaveBeenLastCalledWith(
      expect.objectContaining({ modelMatched: true, pageNo: 2 }),
    );
    select(["false"], 2);
    expect(listApi).toHaveBeenLastCalledWith(
      expect.objectContaining({ modelMatched: false, pageNo: 1 }),
    );
    select(["true", "false"]);
    expect(listApi).toHaveBeenLastCalledWith(
      expect.objectContaining({
        modelMatched: undefined,
        categoryIds: ["image", "text"],
      }),
    );
    const calls = listApi.mock.calls.length;
    select(null);
    select([]);
    expect(listApi).toHaveBeenCalledTimes(calls);
    select(["false"]);
    select(null);
    expect(listApi).toHaveBeenLastCalledWith(
      expect.objectContaining({ modelMatched: undefined }),
    );
  });
  it("晚返回的旧响应不能覆盖最新查询", async () => {
    const state = mountList();
    const old = deferredPage();
    const latest = deferredPage();
    listApi
      .mockReturnValueOnce(old.promise)
      .mockReturnValueOnce(latest.promise);
    const oldLoad = state.loadList();
    const newLoad = state.loadList();
    latest.resolve({ list: [], total: 2 });
    await newLoad;
    old.resolve({ list: [], total: 90 });
    await oldLoad;
    expect(state.pagination.total).toBe(2);
    expect(state.loading.value).toBe(false);
  });
  it("删除末页后自动回到最后有效页", async () => {
    const state = mountList();
    state.pagination.current = 2;
    listApi.mockResolvedValue({ list: [], total: 10 });
    await state.loadList();
    expect(listApi).toHaveBeenCalledTimes(2);
    expect(listApi).toHaveBeenLastCalledWith(
      expect.objectContaining({ pageNo: 1 }),
    );
  });
  it("加载失败清空过期数据且可以重试恢复", async () => {
    const state = mountList();
    listApi.mockRejectedValueOnce(new Error("请求失败"));
    await state.loadList();
    expect(state.errorMessage.value).toBe("请求失败");
    expect(message.error).toHaveBeenCalledExactlyOnceWith("请求失败");
    await state.loadList();
    expect(state.errorMessage.value).toBe("");
    expect(state.loading.value).toBe(false);
  });
});
