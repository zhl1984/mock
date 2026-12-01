import { createApp, h, nextTick, ref, shallowRef } from "vue";
import { afterEach, expect, it, vi } from "vitest";
const api = vi.hoisted(() => ({ annotate: vi.fn() }));
vi.mock("@/api/semantic-search/annotation", () => ({
  annotateSearchImage: api.annotate,
}));
import { useTemporaryAnnotations } from "./useTemporaryAnnotations";
let dispose = () => {};
afterEach(() => {
  dispose();
  vi.resetAllMocks();
});

/** 每个用例只持有组件内存，真实API是受控异步替身。 */
function mount(
  scenePrompts: Record<string, string> = { 1: "道路", 2: "场景二" },
) {
  const user = ref("u");
  const ids = ref(["a"]);
  const task = ref("task");
  const scene = ref(1);
  const config = shallowRef({
    enabled: true,
    endpoint: "api",
    model: "model",
    scenePrompts,
  });
  let result!: ReturnType<typeof useTemporaryAnnotations>;
  const app = createApp({
    setup() {
      result = useTemporaryAnnotations(() => ({
        userId: user.value,
        sceneId: scene.value,
        searchId: "search",
        taskId: task.value,
        ids: ids.value,
        config: config.value,
        annotationEnabled: true,
        annotationPromptVersion:
          config.value.scenePrompts[String(scene.value)]?.trim() || null,
      }));
      return () => h("div");
    },
  });
  app.mount(document.createElement("div"));
  dispose = () => app.unmount();
  return { result, ids, user, config, task, scene };
}

it.each([{}, { 1: "  " }, { 2: "另一个场景" }])(
  "does not request annotations without a prompt for the search scene (%j)",
  async (scenePrompts) => {
    api.annotate.mockResolvedValue({ sampleId: "a" });
    const { result, ids } = mount(scenePrompts);
    ids.value = ["a", "b"];
    await nextTick();
    result.retry("a");
    expect(api.annotate).not.toHaveBeenCalled();
    expect(result.states.value).toEqual({});
  },
);

it("starts on the first retained image and maintains four bounded requests without waiting for rerank completion", async () => {
  const finish: Record<string, (result: object) => void> = {};
  api.annotate.mockImplementation(
    (request: { sampleId: string }) =>
      new Promise((resolve) => {
        finish[request.sampleId] = resolve;
      }),
  );
  const { result, ids } = mount();
  expect(api.annotate).toHaveBeenCalledWith({
    userId: "u",
    searchId: "search",
    taskId: "task",
    sampleId: "a",
  });
  ids.value = ["a", "b", "c", "d", "e"];
  await nextTick();
  expect(api.annotate).toHaveBeenCalledTimes(4);
  expect(result.states.value.e?.status).toBe("waiting");
  finish.b!({ sampleId: "b" });
  await vi.waitFor(() => expect(api.annotate).toHaveBeenCalledTimes(5));
  expect(result.states.value.b?.status).toBe("done");
  expect(result.states.value.a?.status).toBe("running");
  finish.e!({ sampleId: "e" });
  finish.a!({ sampleId: "a" });
  finish.c!({ sampleId: "c" });
  finish.d!({ sampleId: "d" });
  await vi.waitFor(() => expect(result.states.value.e?.status).toBe("done"));
  ids.value = ["b"];
  await nextTick();
  ids.value = ["a", "b"];
  await nextTick();
  expect(api.annotate).toHaveBeenCalledTimes(5);
});

it("drops pending filtered images, keeps failures for manual retry and clears on logout", async () => {
  const finish: Record<string, (result: object) => void> = {};
  api.annotate.mockImplementation(
    (request: { sampleId: string }) =>
      new Promise((resolve) => {
        finish[request.sampleId] = resolve;
      }),
  );
  const { result, ids, user } = mount();
  ids.value = ["a", "b", "c", "d", "e"];
  await nextTick();
  ids.value = ["a"];
  await nextTick();
  finish.a!({ sampleId: "a" });
  finish.b!({ sampleId: "b" });
  finish.c!({ sampleId: "c" });
  finish.d!({ sampleId: "d" });
  await vi.waitFor(() => expect(result.states.value.a?.status).toBe("done"));
  expect(api.annotate).toHaveBeenCalledTimes(4);
  expect(result.states.value.e).toBeUndefined();
  api.annotate.mockRejectedValueOnce(new Error("model busy"));
  ids.value = ["a", "e"];
  await nextTick();
  await vi.waitFor(() =>
    expect(result.states.value.e?.error).toBe("model busy"),
  );
  api.annotate.mockResolvedValueOnce({ sampleId: "e" });
  result.retry("e");
  await vi.waitFor(() => expect(result.states.value.e?.status).toBe("done"));
  user.value = "";
  await nextTick();
  expect(result.states.value).toEqual({});
});

it("discards late results on model change and unmount, without storing business data", async () => {
  let finish!: (result: object) => void;
  api.annotate.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  const { result, config } = mount();
  config.value = { ...config.value, enabled: false };
  await nextTick();
  finish({ sampleId: "a" });
  await nextTick();
  await nextTick();
  expect(result.states.value).toEqual({});
  dispose();
  expect(result.states.value).toEqual({});
});

it("keeps valid sections visible during partial retry and fills only failed sections", async () => {
  const previous = {
    sampleId: "a",
    caption: "原有效描述",
    tags: { roadType: "原有效标签" },
    objects: [],
    sectionErrors: { objects: "检测失败" },
  };
  api.annotate.mockResolvedValueOnce(previous);
  const { result } = mount();
  await vi.waitFor(() => expect(result.states.value.a?.status).toBe("done"));
  let finish!: (value: object) => void;
  api.annotate.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  result.retry("a");
  expect(result.states.value.a?.status).toBe("running");
  expect(result.states.value.a?.result?.caption).toBe("原有效描述");
  finish({
    ...previous,
    caption: "新描述",
    tags: { roadType: "新标签" },
    objects: [{ id: "box" }],
    sectionErrors: {},
  });
  await vi.waitFor(() => expect(result.states.value.a?.status).toBe("done"));
  expect(result.states.value.a?.result?.caption).toBe("原有效描述");
  expect(result.states.value.a?.result?.tags).toEqual(previous.tags);
  expect(result.states.value.a?.result?.objects).toEqual([{ id: "box" }]);
  expect(result.states.value.a?.result?.sectionErrors).toEqual({});
});

it("keeps partial results when a retry request fails", async () => {
  const previous = {
    sampleId: "a",
    caption: "有效描述",
    tags: {},
    objects: [],
    sectionErrors: { objects: "检测失败" },
  };
  api.annotate.mockResolvedValueOnce(previous);
  const { result } = mount();
  await vi.waitFor(() => expect(result.states.value.a?.status).toBe("done"));
  api.annotate.mockRejectedValueOnce(new Error("服务繁忙"));
  result.retry("a");
  await vi.waitFor(() => expect(result.states.value.a?.error).toBe("服务繁忙"));
  expect(result.states.value.a?.result).toEqual(previous);
});

it("does not reuse another scene's cached annotation for the same image", async () => {
  api.annotate.mockResolvedValue({ sampleId: "a" });
  const { result, scene, task } = mount();
  await vi.waitFor(() => expect(result.states.value.a?.status).toBe("done"));
  scene.value = 2;
  task.value = "task-scene-2";
  await vi.waitFor(() => expect(api.annotate).toHaveBeenCalledTimes(2));
});
