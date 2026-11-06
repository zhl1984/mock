import { effectScope, reactive } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  SearchDataset,
  SearchQuery,
  SearchSettings,
  SearchSnapshot,
} from "@/api/semantic-search";

const api = vi.hoisted(() => ({ recommend: vi.fn() }));
vi.mock("@/api/semantic-search", () => ({
  getRecommendations: api.recommend,
  defaultGenerationSettings: {
    enabled: true,
    endpoint: "https://service/generation",
    model: "Qwen3-VL-2B-Instruct",
  },
}));
import { useRecommendations } from "./useRecommendations";

let scope = effectScope();
/** 以真实响应式上下文驱动推荐，不模拟防抖或响应失效逻辑。 */
function setup() {
  const query: SearchQuery = {
    sceneId: 1,
    datasetIds: [2],
    text: "",
    threshold: 0.6,
    suppress: false,
    candidate: "all",
  };
  const context = reactive({
    userId: "u1",
    sceneName: "交通",
    query,
    datasets: [
      {
        id: 2,
        sceneIds: [1, 3],
        sampleIds: ["a", "b"],
        vectorIds: ["a"],
      } as SearchDataset,
    ],
    settings: {
      model: "embedding-v1",
      generation: {
        enabled: true,
        endpoint: "https://service/generation",
        model: "Qwen3-VL-2B-Instruct",
      },
    } as SearchSettings,
    histories: [] as SearchSnapshot[],
    historyRevision: 0,
    candidateIds: ["a", "b"],
  });
  scope = effectScope();
  const state = scope.run(() => useRecommendations(() => context))!;
  return { context, state };
}
beforeEach(() => {
  vi.useFakeTimers();
  api.recommend.mockReset().mockResolvedValue({
    phrases: ["真实推荐"],
    cached: false,
  });
});
afterEach(() => {
  scope.stop();
  vi.useRealTimers();
});
/** 推进防抖及异步响应，无实际网络或等待。 */
async function debounce() {
  await vi.advanceTimersByTimeAsync(300);
}
describe("推荐词状态", () => {
  it("首次与连续范围变更只在300ms后请求最新范围，输入文字不逐字请求", async () => {
    const { context, state } = setup();
    expect(state.loading.value).toBe(true);
    await vi.advanceTimersByTimeAsync(299);
    expect(api.recommend).not.toHaveBeenCalled();
    context.query.sceneId = 3;
    context.sceneName = "道路";
    await debounce();
    expect(api.recommend).toHaveBeenCalledTimes(1);
    expect(api.recommend).toHaveBeenLastCalledWith(
      "u1",
      expect.objectContaining({ sceneId: 3, datasetIds: [2] }),
      "道路",
      false,
    );
    expect(state.phrases.value).toEqual(["真实推荐"]);
    context.query.text = "正在输入";
    await debounce();
    expect(api.recommend).toHaveBeenCalledTimes(1);
  });
  it("范围改变立即清空旧词，防抖期间的旧成功响应也不能覆盖", async () => {
    const { context, state } = setup();
    await debounce();
    let resolve!: (value: { phrases: string[]; cached: boolean }) => void;
    api.recommend.mockImplementationOnce(
      () => new Promise((done) => (resolve = done)),
    );
    const pending = state.refresh();
    context.query.sceneId = 3;
    expect(state.phrases.value).toEqual([]);
    resolve({ phrases: ["旧范围"], cached: false });
    await pending;
    expect(state.phrases.value).toEqual([]);
    expect(state.loading.value).toBe(true);
    await debounce();
    expect(state.phrases.value).toEqual(["真实推荐"]);
  });
  it("用户改变立即失效旧失败，关闭或无可检索内容时取消请求", async () => {
    let reject!: (error: Error) => void;
    api.recommend.mockImplementationOnce(
      () => new Promise((_, fail) => (reject = fail)),
    );
    const { context, state } = setup();
    await debounce();
    context.userId = "u2";
    reject(new Error("旧用户失败"));
    await Promise.resolve();
    await Promise.resolve();
    expect(state.error.value).toBe("");
    context.settings.generation!.enabled = false;
    await debounce();
    expect(state.loading.value).toBe(false);
    expect(api.recommend).toHaveBeenCalledTimes(1);
    context.settings.generation!.enabled = true;
    context.datasets[0]!.vectorIds = [];
    await debounce();
    expect(api.recommend).toHaveBeenCalledTimes(1);
  });
  it.each(["logout", "disabled"])(
    "%s 在请求中立即清空推荐并结束加载，迟到响应不恢复状态",
    async (action) => {
      const { context, state } = setup();
      await debounce();
      let resolve!: (value: { phrases: string[]; cached: boolean }) => void;
      api.recommend.mockImplementationOnce(
        () => new Promise((done) => (resolve = done)),
      );
      const pending = state.refresh();
      expect(state.loading.value).toBe(true);
      if (action === "logout") context.userId = "";
      else context.settings.generation!.enabled = false;
      expect(state.loading.value).toBe(false);
      expect(state.available.value).toBe(false);
      expect(state.phrases.value).toEqual([]);
      resolve({ phrases: ["迟到推荐"], cached: false });
      await pending;
      await debounce();
      expect(state.phrases.value).toEqual([]);
      expect(state.error.value).toBe("");
      expect(state.loading.value).toBe(false);
      expect(api.recommend).toHaveBeenCalledTimes(2);
    },
  );
  it("向量与样本变化保留推荐，模型或生成配置切换只读取对应范围记录", async () => {
    const { context, state } = setup();
    await debounce();
    context.datasets[0]!.vectorIds = ["b"];
    await debounce();
    context.datasets[0]!.sampleIds = ["b", "c"];
    await debounce();
    expect(api.recommend).toHaveBeenCalledTimes(1);
    expect(state.phrases.value).toEqual(["真实推荐"]);
    context.settings.model = "embedding-v2";
    await debounce();
    context.settings.generation!.model = "new-model";
    await debounce();
    context.settings.generation!.endpoint = "https://service/new";
    await debounce();
    expect(api.recommend).toHaveBeenCalledTimes(4);
    expect(api.recommend.mock.calls.every((call) => call[3] === false)).toBe(
      true,
    );
  });
  it.each(["threshold", "suppress", "candidate"])(
    "%s 改变立即失效推荐，防抖后只读取新范围记录",
    async (field) => {
      const { context, state } = setup();
      await debounce();
      switch (field) {
        case "threshold":
          context.query.threshold = 0.8;
          break;
        case "suppress":
          context.query.suppress = true;
          break;
        case "candidate":
          context.query.candidate = "out";
          break;
      }
      expect(state.phrases.value).toEqual([]);
      expect(state.loading.value).toBe(true);
      await debounce();
      expect(api.recommend).toHaveBeenCalledTimes(2);
      expect(api.recommend).toHaveBeenLastCalledWith(
        "u1",
        context.query,
        "交通",
        false,
      );
    },
  );
  it("本人历史、保留期和无关轮询不再自动更新推荐", async () => {
    const { context, state } = setup();
    await debounce();
    context.histories = [
      {
        id: "foreign",
        userId: "u2",
        query: { ...context.query },
      } as SearchSnapshot,
    ];
    context.datasets = context.datasets.map((item) => ({ ...item }));
    context.datasets.push({
      id: 99,
      sceneIds: [99],
      vectorIds: ["other"],
      sampleIds: ["other"],
    } as SearchDataset);
    await debounce();
    expect(api.recommend).toHaveBeenCalledTimes(1);
    context.histories.push({
      id: "own",
      userId: "u1",
      query: { ...context.query, text: "刚刚检索" },
    } as SearchSnapshot);
    await debounce();
    expect(api.recommend).toHaveBeenCalledTimes(1);
    context.histories = [];
    await debounce();
    expect(api.recommend).toHaveBeenCalledTimes(1);
    context.historyRevision++;
    await debounce();
    context.settings.historyDays = 7;
    await debounce();
    expect(api.recommend).toHaveBeenCalledTimes(1);
    expect(state.phrases.value).toEqual(["真实推荐"]);
  });
  it.each(["in", "out"] as const)(
    "%s 筛选下候选成员变化不自动刷新，保留上次推荐",
    async (candidate) => {
      const { context, state } = setup();
      context.query.candidate = candidate;
      await debounce();
      context.candidateIds = ["b", "a"];
      await debounce();
      expect(api.recommend).toHaveBeenCalledTimes(1);
      expect(state.phrases.value).toEqual(["真实推荐"]);
      context.candidateIds = ["b", "c"];
      expect(state.phrases.value).toEqual(["真实推荐"]);
      expect(state.loading.value).toBe(false);
      await debounce();
      expect(api.recommend).toHaveBeenCalledTimes(1);
    },
  );
  it("全部筛选不因候选库成员变化触发推荐", async () => {
    const { context, state } = setup();
    await debounce();
    context.candidateIds = ["b", "c"];
    await debounce();
    expect(api.recommend).toHaveBeenCalledTimes(1);
    expect(state.phrases.value).toEqual(["真实推荐"]);
  });
  it("手动刷新绕过缓存并显示真实错误，重试空响应显示空态", async () => {
    const { state } = setup();
    await debounce();
    api.recommend.mockRejectedValueOnce(new Error("模型尚未就绪"));
    await state.refresh();
    expect(api.recommend).toHaveBeenLastCalledWith(
      "u1",
      expect.any(Object),
      "交通",
      true,
    );
    expect(state.error.value).toBe("模型尚未就绪");
    expect(state.phrases.value).toEqual([]);
    api.recommend.mockResolvedValueOnce({ phrases: [], cached: false });
    await state.refresh();
    expect(state.error.value).toBe("");
    expect(state.phrases.value).toEqual([]);
    expect(state.loading.value).toBe(false);
  });
  it("卸载取消防抖并使进行中响应失效", async () => {
    let resolve!: (value: { phrases: string[]; cached: boolean }) => void;
    api.recommend.mockImplementationOnce(
      () => new Promise((done) => (resolve = done)),
    );
    const { state } = setup();
    await debounce();
    scope.stop();
    resolve({ phrases: ["卸载后"], cached: false });
    await Promise.resolve();
    await Promise.resolve();
    expect(state.phrases.value).toEqual([]);
    setup();
    scope.stop();
    await debounce();
    expect(api.recommend).toHaveBeenCalledTimes(1);
  });
});
