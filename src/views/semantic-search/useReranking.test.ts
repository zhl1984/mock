import { createApp, h, nextTick, ref, shallowRef } from "vue";
import { afterEach, expect, it, vi } from "vitest";
import type { RerankTask, SearchSnapshot } from "@/api/semantic-search";
const api = vi.hoisted(() => ({
  start: vi.fn(),
  poll: vi.fn(),
  pause: vi.fn(),
  resume: vi.fn(),
  threshold: vi.fn(),
}));
vi.mock("@/api/prompt-templates", () => ({
  resolveScenePrompt: async () => null,
}));
vi.mock("@/api/semantic-search", () => ({
  startRerank: api.start,
  getRerankTask: api.poll,
  pauseRerank: api.pause,
  resumeRerank: api.resume,
  updateRerankThreshold: api.threshold,
}));
import { useReranking } from "./useReranking";
const base: RerankTask = {
  id: "j",
  searchId: "s",
  userId: "u",
  status: "running",
  sampleIds: ["a", "b"],
  results: [],
  failures: [],
  activeSampleId: "a",
  completed: 0,
  total: 2,
  model: "model",
  revision: "rev",
  threshold: 0.5,
};
let dispose = () => {};
/** 挂载真实轮询组合函数，只有外部API是受控替身。 */
function mount() {
  const snapshot = shallowRef<SearchSnapshot>({
    id: "s",
    userId: "u",
    createdAt: "now",
    query: {
      sceneId: 1,
      datasetIds: [1],
      text: "car",
      threshold: 0.6,
      suppress: false,
      candidate: "all",
    },
    hits: [
      { sampleId: "a", score: 0.7, datasetIds: [1] },
      { sampleId: "b", score: 0.6, datasetIds: [1] },
    ],
    matched: 2,
    suppressed: 0,
    modelVersion: "vector",
  });
  const selected = ref<string[]>([]);
  let result!: ReturnType<typeof useReranking>;
  const app = createApp({
    setup() {
      result = useReranking(snapshot, selected);
      return () => h("div");
    },
  });
  app.mount(document.createElement("div"));
  dispose = () => app.unmount();
  return { snapshot, selected, result };
}
afterEach(() => {
  dispose();
  vi.clearAllMocks();
  vi.useRealTimers();
});
it("uses selection when present, filters only scored failures and sorts after completion", async () => {
  api.start.mockResolvedValue({
    ...base,
    sampleIds: ["b"],
    total: 1,
    activeSampleId: "b",
  });
  const { result, selected } = mount();
  selected.value = ["b"];
  await result.start(0.5);
  expect(api.start).toHaveBeenCalledWith("u", "s", ["b"], 0.5, null, {
    selected: true,
    snapshotIds: ["a", "b"],
  });
  expect(result.ids.value).toEqual(["b"]);
  result.restore({
    ...base,
    status: "paused",
    activeSampleId: null,
    results: [{ sampleId: "a", rerankScore: 0.3 }],
    completed: 1,
  });
  expect(result.ids.value).toEqual(["b"]);
  result.restore({
    ...base,
    status: "done",
    activeSampleId: null,
    results: [
      { sampleId: "a", rerankScore: 0.3 },
      { sampleId: "b", rerankScore: 0.9 },
    ],
    completed: 2,
  });
  expect(result.ids.value).toEqual(["b"]);
  expect(result.progress.value).toBe(100);
  expect(result.locked.value).toBe(false);
});
it("new query invalidates a late start and pauses the old task", async () => {
  let resolve!: (task: RerankTask) => void;
  api.start.mockImplementation(
    () =>
      new Promise((done) => {
        resolve = done;
      }),
  );
  api.pause.mockResolvedValue({
    ...base,
    status: "paused",
    activeSampleId: null,
  });
  const { result, snapshot } = mount();
  const pending = result.start(null);
  await vi.waitFor(() => expect(api.start).toHaveBeenCalledOnce());
  result.reset();
  snapshot.value = undefined;
  resolve({ ...base });
  await pending;
  await nextTick();
  expect(result.task.value).toBeUndefined();
  expect(api.pause).toHaveBeenCalledWith("u", "j");
});
it("polls actual completion and restores saved progress without another start", async () => {
  vi.useFakeTimers();
  api.start.mockResolvedValue({ ...base });
  api.poll.mockResolvedValue({
    ...base,
    status: "done",
    activeSampleId: null,
    completed: 2,
    results: [
      { sampleId: "a", rerankScore: 0.8 },
      { sampleId: "b", rerankScore: 0.9 },
    ],
  });
  const { result } = mount();
  await result.start(null);
  expect(result.progress.value).toBe(0);
  await vi.advanceTimersByTimeAsync(500);
  expect(result.ids.value).toEqual(["b", "a"]);
  expect(result.progress.value).toBe(100);
  expect(api.start).toHaveBeenCalledTimes(1);
});
it("pause and continue preserve successful scores, threshold edits do not start inference", async () => {
  const { result } = mount();
  const paused = {
    ...base,
    status: "paused" as const,
    activeSampleId: null,
    results: [{ sampleId: "a", rerankScore: 0.8 }],
    completed: 1,
  };
  result.restore(paused);
  api.resume.mockResolvedValue({
    ...paused,
    status: "running",
    activeSampleId: "b",
  });
  await result.resume();
  expect(api.resume).toHaveBeenCalledWith("u", "j", false);
  expect(result.resultScores.value.a).toBe(0.8);
  api.pause.mockResolvedValue(paused);
  await result.pause();
  expect(result.locked.value).toBe(false);
  api.threshold.mockResolvedValue({ ...paused, threshold: 0.9 });
  await result.threshold(0.9);
  expect(result.ids.value).toEqual(["b"]);
  expect(api.start).not.toHaveBeenCalled();
  expect(api.threshold).toHaveBeenCalledWith("u", "j", 0.9);
});
it("polling failure preserves known progress and allows pause, without fabricated completion", async () => {
  vi.useFakeTimers();
  api.start.mockResolvedValue({ ...base });
  api.poll.mockRejectedValueOnce(new Error("connection lost"));
  const { result } = mount();
  await result.start(null);
  await vi.advanceTimersByTimeAsync(500);
  expect(result.progress.value).toBe(0);
  expect(result.error.value).toBe("connection lost");
  api.pause.mockResolvedValue({
    ...base,
    status: "paused",
    activeSampleId: null,
  });
  await result.pause();
  expect(result.task.value?.status).toBe("paused");
  expect(result.locked.value).toBe(false);
});
it("unselected rerank uses top N while explicit selection bypasses N up to 100", async () => {
  const { result, snapshot, selected } = mount();
  snapshot.value!.hits = Array.from({ length: 70 }, (_, index) => ({
    sampleId: `sample-${index}`,
    score: 1 - index / 100,
    datasetIds: [1],
  }));
  api.start.mockResolvedValue({
    ...base,
    status: "done",
    activeSampleId: null,
    sampleIds: ["sample-0"],
    total: 1,
    completed: 1,
    results: [{ sampleId: "sample-0", rerankScore: 0.8 }],
  });
  await result.start(null, 20);
  expect(api.start.mock.calls[0]![2]).toHaveLength(20);
  result.reset();
  selected.value = snapshot.value!.hits.slice(0, 60).map((hit) => hit.sampleId);
  await result.start(null, 20);
  expect(api.start.mock.calls[1]![2]).toHaveLength(60);
});
it("over 100 selected items is rejected without truncating or calling model", async () => {
  const { result, snapshot, selected } = mount();
  snapshot.value!.hits = Array.from({ length: 101 }, (_, index) => ({
    sampleId: `sample-${index}`,
    score: 0.8,
    datasetIds: [1],
  }));
  selected.value = snapshot.value!.hits.map((hit) => hit.sampleId);
  await result.start(null, 50);
  expect(api.start).not.toHaveBeenCalled();
  expect(result.error.value).toContain("100");
  expect(selected.value).toHaveLength(101);
});
