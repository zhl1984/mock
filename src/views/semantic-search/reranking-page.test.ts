import { createApp } from "vue";
import Antd from "ant-design-vue";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import type { RerankTask, SearchSnapshot } from "@/api/semantic-search/types";
const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  roleCode: "",
  search: vi.fn(),
  start: vi.fn(),
  poll: vi.fn(),
  pause: vi.fn(),
  resume: vi.fn(),
  threshold: vi.fn(),
  add: vi.fn(),
  annotation: vi.fn(),
  annotationEnabled: false,
  scenePrompt: "",
}));
vi.mock("@/api/semantic-search/annotation", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("@/api/semantic-search/annotation")
  >()),
  annotateSearchImage: mocks.annotation,
}));
vi.mock("vue-router", () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock("@/api/prompt-templates", () => ({
  getRerankAnnotationSettings: async () => ({
    enabled: !!mocks.scenePrompt,
    templateId: "000001",
  }),
  listProjectPromptTemplates: async () => [],
  resolveRerankAnnotationPrompt: () => mocks.scenePrompt || null,
}));
vi.mock("@/stores/user", () => ({
  useUserStore: () => ({
    user: { id: "u", roleCode: mocks.roleCode },
    menus: [],
  }),
}));
vi.mock("./useRecommendations", async () => {
  const { ref } = await import("vue");
  return {
    useRecommendations: () => ({
      phrases: ref([]),
      loading: ref(false),
      error: ref(""),
      available: ref(false),
      generation: ref({ enabled: false }),
      refresh: vi.fn(),
    }),
  };
});
vi.mock("@/stores/semantic-search", () => ({
  useSemanticSearchStore: () => ({
    refresh: vi.fn(),
    scenes: [{ id: 1, name: "场景" }],
    datasets: [
      {
        id: 1,
        name: "图片",
        sceneIds: [1],
        sampleIds: ["a", "b"],
        vectorIds: ["a", "b"],
      },
    ],
    images: [
      { id: "a", name: "first.jpg", url: "/a.jpg", width: 32, height: 32 },
      { id: "b", name: "second.jpg", url: "/b.jpg", width: 32, height: 32 },
    ],
    candidates: [],
    state: {
      settings: {
        threshold: 0.6,
        multimodal: {
          enabled: mocks.annotationEnabled,
          endpoint: "api",
          model: "model",
          scenePrompts: { 1: "旧场景提示词不得触发标注" },
        },
        reranker: { enabled: true, threshold: 0.35 },
      },
    },
  }),
}));
vi.mock("@/api/semantic-search", () => ({
  runSearch: mocks.search,
  startRerank: mocks.start,
  getRerankTask: mocks.poll,
  pauseRerank: mocks.pause,
  resumeRerank: mocks.resume,
  updateRerankThreshold: mocks.threshold,
  addCandidates: mocks.add,
  getSearchHistory: vi.fn(),
  deleteSearchHistory: vi.fn(),
  resolveSearchImageUrl: (url: string) => url,
}));
import Page from "./index.vue";
const base: RerankTask = {
  id: "job",
  userId: "u",
  searchId: "s",
  status: "running",
  sampleIds: ["a", "b"],
  results: [],
  failures: [],
  activeSampleId: "a",
  completed: 0,
  total: 2,
  model: "model",
  revision: "rev",
  threshold: null,
};
const snapshot: SearchSnapshot = {
  id: "s",
  userId: "u",
  createdAt: new Date().toISOString(),
  query: {
    sceneId: 1,
    datasetIds: [1],
    text: "car",
    threshold: 0.6,
    suppress: false,
    candidate: "all",
    limit: 50,
  },
  hits: [
    { sampleId: "a", score: 0.8, datasetIds: [1] },
    { sampleId: "b", score: 0.7, datasetIds: [1] },
  ],
  matched: 2,
  suppressed: 0,
  modelVersion: "vector",
};
let dispose = () => {};
beforeEach(() => {
  vi.clearAllMocks();
  mocks.roleCode = "";
  mocks.annotationEnabled = false;
  mocks.scenePrompt = "";
  mocks.annotation.mockReset();
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn(() => ({
      matches: false,
      addListener: vi.fn(),
      removeListener: vi.fn(),
    })),
  });
  mocks.search.mockResolvedValue(structuredClone(snapshot));
  mocks.start.mockResolvedValue(structuredClone(base));
  mocks.poll.mockResolvedValue(structuredClone(base));
});
afterEach(() => {
  dispose();
  document.body.innerHTML = "";
});

it.each([
  ["R0", true],
  ["R1", false],
] as const)("显示检索配置入口并按角色 %s 处理点击", async (role, allowed) => {
  mocks.roleCode = role;
  const container = document.createElement("div");
  document.body.append(container);
  const app = createApp(Page).use(Antd).use(i18n);
  app.mount(container);
  dispose = () => app.unmount();

  const button = container.querySelector<HTMLButtonElement>(
    'button[aria-label="检索配置"]',
  );
  expect(button).not.toBeNull();
  button?.click();

  if (allowed) {
    expect(mocks.push).toHaveBeenCalledWith({ name: "search-settings" });
  } else {
    expect(mocks.push).not.toHaveBeenCalled();
    await vi.waitFor(() =>
      expect(document.body.textContent).toContain("仅管理员可维护检索配置"),
    );
  }
});

it("manual rerank shows real scan and progress, locks selection and supports pause/continue", async () => {
  let resolveSearch!: (value: SearchSnapshot) => void;
  const searchPromise = new Promise<SearchSnapshot>((resolve) => {
    resolveSearch = resolve;
  });
  mocks.search.mockReturnValueOnce(searchPromise);
  const container = document.createElement("div");
  document.body.append(container);
  const app = createApp(Page);
  app.use(Antd).use(i18n);
  app.mount(container);
  dispose = () => app.unmount();
  await vi.waitFor(() =>
    expect(container.querySelector('button[aria-label="检索"]')).not.toBeNull(),
  );
  container
    .querySelector<HTMLButtonElement>('button[aria-label="检索"]')!
    .click();
  await vi.waitFor(() =>
    expect(
      container.querySelector('[role="status"][aria-label="加载中..."]'),
    ).not.toBeNull(),
  );
  resolveSearch(structuredClone(snapshot));
  await vi.waitFor(() =>
    expect(container.querySelectorAll(".sig-card")).toHaveLength(2),
  );
  expect(
    container.querySelector('[role="status"][aria-label="加载中..."]'),
  ).toBeNull();
  expect(mocks.start).not.toHaveBeenCalled();
  const clear = container.querySelector<HTMLButtonElement>(
    'button[aria-label="取消选择"]',
  );
  expect(clear).not.toBeNull();
  expect(clear!.disabled).toBe(true);
  expect(mocks.search.mock.calls[0]![1].limit).toBeUndefined();
  expect(container.querySelector(".ssp-examples")).not.toBeNull();
  expect(
    container.querySelector(
      ".ant-pagination-options .ant-select-selection-item",
    )?.textContent,
  ).toContain("50");
  container
    .querySelector<HTMLButtonElement>('button[aria-label="二次重排"]')!
    .click();
  await vi.waitFor(() =>
    expect(container.querySelector('[aria-busy="true"]')).not.toBeNull(),
  );
  expect(container.querySelectorAll('[aria-busy="true"]')).toHaveLength(1);
  expect(mocks.start).toHaveBeenCalledWith("u", "s", ["a", "b"], 0.35, null, {
    selected: false,
    snapshotIds: ["a", "b"],
  });
  expect(container.textContent).toContain("已处理 0/2");
  expect(container.textContent).not.toContain("二次过滤中");
  expect(container.querySelector(".ssp-examples")).toBeNull();
  const progress = container.querySelector('[role="progressbar"]')!;
  expect(progress.closest(".ssp-query")).not.toBeNull();
  expect(progress.getAttribute("aria-valuenow")).toBe("0");
  expect(container.querySelectorAll('[aria-label="等待重排"]')).toHaveLength(2);
  expect(
    container.querySelector<HTMLButtonElement>('button[aria-label="全选"]')!
      .disabled,
  ).toBe(true);
  expect(
    container.querySelector<HTMLInputElement>(".sig-checkbox input")!.disabled,
  ).toBe(true);
  const paused = {
    ...base,
    status: "paused",
    activeSampleId: null,
    completed: 1,
    results: [{ sampleId: "a", rerankScore: 0.8 }],
  };
  mocks.pause.mockResolvedValue(paused);
  mocks.poll.mockResolvedValue(paused);
  [...container.querySelectorAll<HTMLButtonElement>("button")]
    .find((b) => b.textContent?.includes("停止"))!
    .click();
  await vi.waitFor(() => expect(container.textContent).toContain("已停止"));
  expect(container.querySelector('[aria-busy="true"]')).toBeNull();
  expect(container.textContent).not.toContain("已保留");
  expect(container.textContent).toContain("已处理 1/2");
  expect(container.querySelectorAll('[aria-label="等待重排"]')).toHaveLength(1);
  expect(
    container
      .querySelector('[role="progressbar"]')
      ?.getAttribute("aria-valuenow"),
  ).toBe("50");
  expect(container.querySelector(".ssp-examples")).toBeNull();
  mocks.resume.mockResolvedValue({
    ...paused,
    status: "running",
    activeSampleId: "b",
  });
  mocks.poll.mockResolvedValue({
    ...paused,
    status: "done",
    completed: 2,
    results: [
      { sampleId: "a", rerankScore: 0.8 },
      { sampleId: "b", rerankScore: 0.9 },
    ],
  });
  [...container.querySelectorAll<HTMLButtonElement>("button")]
    .find((b) => b.textContent?.includes("继续处理"))!
    .click();
  await vi.waitFor(() =>
    expect(container.textContent).toContain("二次重排完成"),
  );
  // 真实进度立即完成；卡片先扫到底，再采用最终相关度顺序。
  await vi.waitFor(
    () =>
      expect(container.querySelector(".sig-name strong")?.textContent).toBe(
        "second.jpg",
      ),
    { timeout: 3000 },
  );
  expect(
    container.querySelector<HTMLButtonElement>('button[aria-label="全选"]')!
      .disabled,
  ).toBe(false);
  expect(mocks.start).toHaveBeenCalledTimes(1);
  expect(container.querySelectorAll('[aria-label="等待重排"]')).toHaveLength(0);
  expect(
    container
      .querySelector('[role="progressbar"]')
      ?.getAttribute("aria-valuenow"),
  ).toBe("100");
  expect(container.querySelector(".ssp-examples")).toBeNull();
  container
    .querySelector<HTMLButtonElement>('button[aria-label="检索"]')!
    .click();
  await vi.waitFor(() =>
    expect(container.querySelector(".ssp-examples")).not.toBeNull(),
  );
  expect(container.querySelector('[role="progressbar"]')).toBeNull();
});

it.each([
  { prompt: "标注道路图像", shouldAnnotate: true },
  { prompt: "", shouldAnnotate: false },
])(
  "only annotates with the saved rerank configuration ($shouldAnnotate)",
  async ({ prompt, shouldAnnotate }) => {
    mocks.annotationEnabled = true;
    mocks.scenePrompt = prompt;
    mocks.annotation.mockResolvedValue({ sampleId: "a" });
    mocks.pause.mockResolvedValue({
      ...base,
      status: "paused",
      activeSampleId: null,
    });
    mocks.poll.mockResolvedValue({
      ...base,
      annotationPromptVersion: prompt ? "pinned-version" : null,
      activeSampleId: "b",
      completed: 1,
      results: [{ sampleId: "a", rerankScore: 0.8 }],
    });
    const container = document.createElement("div");
    document.body.append(container);
    const app = createApp(Page);
    app.use(Antd).use(i18n);
    app.mount(container);
    dispose = () => app.unmount();
    await vi.waitFor(() =>
      expect(
        container.querySelector('button[aria-label="检索"]'),
      ).not.toBeNull(),
    );
    container
      .querySelector<HTMLButtonElement>('button[aria-label="检索"]')!
      .click();
    await vi.waitFor(() =>
      expect(container.querySelectorAll(".sig-card")).toHaveLength(2),
    );
    container
      .querySelector<HTMLButtonElement>('button[aria-label="二次重排"]')!
      .click();
    await vi.waitFor(() =>
      expect(
        container
          .querySelector('[role="progressbar"]')
          ?.getAttribute("aria-valuenow"),
      ).toBe("50"),
    );
    expect(mocks.start).toHaveBeenCalledWith(
      "u",
      "s",
      ["a", "b"],
      0.35,
      prompt || null,
      expect.any(Object),
    );
    if (shouldAnnotate) {
      expect(mocks.annotation).toHaveBeenCalledExactlyOnceWith({
        userId: "u",
        searchId: "s",
        taskId: "job",
        sampleId: "a",
      });
    } else {
      expect(mocks.annotation).not.toHaveBeenCalled();
      container.querySelector<HTMLButtonElement>(".sig-open")!.click();
      await vi.waitFor(() => {
        const dialog = document.body.querySelector('[role="dialog"]');
        expect(dialog?.textContent).toContain("文件信息");
        expect(dialog?.textContent).toContain("first.jpg");
        expect(dialog?.textContent).not.toContain("标注信息");
      });
    }
  },
);
