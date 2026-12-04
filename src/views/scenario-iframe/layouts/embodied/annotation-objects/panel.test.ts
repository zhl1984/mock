import { createApp, nextTick, reactive, type App } from "vue";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import type {
  ScenarioCollectPurpose,
  ScenarioCollectHandler,
  ScenarioMessage,
  ScenarioRegisterMessageHandler,
} from "@/views/scenario-iframe/type";
import AnnotationObjectsPanel from "../AnnotationObjectsPanel.vue";
import { RelationIndex } from "./relations";

const shared = vi.hoisted(() => ({
  route: {
    params: { taskId: "1", itemId: "2" },
    query: {
      mode: "annotation",
      taskMode: undefined as string | undefined,
      itemMode: undefined as string | undefined,
    },
  },
  load: vi.fn(),
  query: vi.fn(),
}));
vi.mock("vue-router", () => ({ useRoute: () => shared.route }));
vi.mock("@/utils", async () => ({
  default: (await import("@/utils/lodash")).lodashUtils,
}));
vi.mock("@/utils/format", () => ({ formatDateTime: String }));
vi.mock("@/stores/theme", () => ({ useThemeStore: () => ({ isDark: false }) }));
vi.mock("@/views/scenario-iframe/api", () => ({
  scenarioIframeApi: {
    getLabelConfig: shared.load,
    queryAnnotations: shared.query,
  },
}));
let app: App | undefined;
beforeEach(() => {
  shared.route = reactive({
    params: { taskId: "1", itemId: "2" },
    query: {
      mode: "annotation",
      taskMode: undefined as string | undefined,
      itemMode: undefined as string | undefined,
    },
  });
  shared.query.mockResolvedValue(init);
  shared.load.mockResolvedValue({
    labels: [
      {
        labelId: 10,
        labelType: "NORMAL",
        labelName: "goods",
        labelColor: null,
        attributes: [],
        toolBinding: {
          toolId: 1,
          toolCode: "image_rectangle",
          toolName: "rectangle",
          toolDescription: null,
          toolPropertyCode: "box",
          toolPropertyType: "RECTANGLE",
          toolPropertyName: "box",
        },
      },
      { labelId: 20, labelType: "GLOBAL", labelName: "global", attributes: [] },
    ],
  });
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({
      matches: false,
      addListener: vi.fn(),
      removeListener: vi.fn(),
    })),
  );
});
afterEach(() => {
  app?.unmount();
  app = undefined;
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

/** 真实表单交互覆盖协议发出、权限及收集协作，不断言 Vue 源码。 */
async function mountPanel() {
  let listener: Parameters<ScenarioRegisterMessageHandler>[0] | undefined;
  const collectors = new Map<ScenarioCollectPurpose, ScenarioCollectHandler>();
  const frameLocate = vi.fn();
  const sync = vi.fn(),
    tool = vi.fn(),
    remove = vi.fn(),
    ready = vi.fn(),
    state = vi.fn(),
    confirm = vi.fn();
  const host = document.createElement("div");
  document.body.append(host);
  app = createApp(AnnotationObjectsPanel, {
    registerMessageHandler: (
      handler: Parameters<ScenarioRegisterMessageHandler>[0],
    ) => {
      listener = handler;
      return () => {
        listener = undefined;
      };
    },
    registerCollector: (
      purpose: ScenarioCollectPurpose,
      handler: ScenarioCollectHandler,
    ) => {
      collectors.set(purpose, handler);
      return () => collectors.delete(purpose);
    },
    openMessage: confirm,
    onSync: sync,
    onTool: tool,
    onRemove: remove,
    onReady: ready,
    onState: state,
    onFrameLocate: frameLocate,
  }).use(i18n);
  app.mount(host);
  await new Promise((resolve) => setTimeout(resolve, 0));
  await nextTick();
  return {
    host,
    sync,
    tool,
    remove,
    ready,
    state,
    frameLocate,
    confirm,
    collectors,
    send(type: string, payload: unknown) {
      listener?.({
        source: "scenario",
        target: "label",
        channel: "scenario-annotation",
        protocolVersion: "1.0",
        type,
        payload,
      } satisfies ScenarioMessage<string>);
    },
  };
}
/** 初始化包含不同片段的数据，用于验证显示范围与保存范围互相独立。 */
const objects = [1, 2].map((id) => ({
  id,
  name: `goods ${id}`,
  labelId: 10,
  source: "HUMAN",
  reviewAction: "ADD",
  trackId: null,
  labelAttributes: {},
  frameId: id,
  classAttributes: {
    frontObject: { opaque: id, frameIndex: id, time: id === 1 ? 0.2 : 2 },
  },
}));
const init = {
  FRAME: objects.map((object) => ({ frameId: object.id, objects: [object] })),
};
const state = {
  segmentId: "segment",
  segmentList: [{ id: "segment", start: 0, end: 1 }],
};

it("关联和取消关联即时同步变化的轨迹，不发送名称草稿", async () => {
  const panel = await mountPanel();
  panel.send("SCENARIO_STATE_CHANGE", {
    segmentId: "segment",
    segmentList: [{ id: "segment", start: 0, end: 3 }],
  });
  await nextTick();
  const cards = panel.host.querySelectorAll<HTMLElement>(
    ".annotation-object-card",
  );
  const name = cards[1]!.querySelector<HTMLInputElement>("input")!;
  name.value = "";
  name.dispatchEvent(new Event("input", { bubbles: true }));
  await nextTick();
  const selects = cards[1]!.querySelectorAll<HTMLElement>(
    ".ant-select-selector",
  );
  selects[1]!.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
  await nextTick();
  const option = [
    ...document.querySelectorAll<HTMLElement>(".ant-select-item-option"),
  ].find((item) => item.textContent?.includes("goods 1"));
  expect(option).toBeTruthy();
  option!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await nextTick();
  expect(panel.sync).toHaveBeenCalledTimes(2);
  const updates = panel.sync.mock.calls.map(([value]) => value);
  expect(updates.map((value) => value.annotationId)).toEqual(["1", "2"]);
  expect(updates[0].annotation.trackId).toEqual(expect.any(String));
  expect(updates[1].annotation).toEqual(updates[0].annotation);
  expect(Object.keys(updates[1].annotation)).toEqual(["trackId"]);
  panel.sync.mockClear();
  const clear = cards[1]!.querySelector<HTMLElement>(".ant-select-clear")!;
  clear.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
  clear.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await nextTick();
  expect(panel.sync).toHaveBeenCalledTimes(1);
  expect(panel.sync).toHaveBeenCalledWith(
    expect.objectContaining({
      annotationId: "2",
      annotation: { trackId: expect.any(String) },
    }),
  );
  expect(panel.sync.mock.calls[0]![0].annotation.trackId).not.toBe(
    updates[0].annotation.trackId,
  );
});

it("工具激活随新增和取消消息清除，其他同步不影响激活", async () => {
  const panel = await mountPanel();
  const button = panel.host.querySelector<HTMLButtonElement>("[aria-pressed]")!;
  button.click();
  await nextTick();
  expect(button.getAttribute("aria-pressed")).toBe("true");
  expect(panel.tool).toHaveBeenCalledOnce();
  panel.send("ANNOTATIONS_SYNC", { action: "update", annotation: objects[0] });
  await nextTick();
  expect(button.getAttribute("aria-pressed")).toBe("true");
  panel.send("ANNOTATIONS_SYNC", {
    action: "add",
    annotation: { annotationId: "new", annotation: objects[0] },
  });
  await nextTick();
  expect(button.getAttribute("aria-pressed")).toBe("false");
  button.click();
  await nextTick();
  panel.send("SCENARIO_DRAW_CANCEL", {});
  await nextTick();
  expect(button.getAttribute("aria-pressed")).toBe("false");
  button.click();
  shared.route.query.mode = "readonly";
  await nextTick();
  expect(button.getAttribute("aria-pressed")).toBe("false");
});

/** 新增五个对象后空闲和重复场景回显都必须收敛，不能形成重算/回发循环。 */
it("settles after adding four visible objects and one later object", async () => {
  shared.query.mockResolvedValueOnce({ FRAME: [] });
  // 包含真实动态属性表单，不能仅验证没有属性控件的静态卡片。
  shared.load.mockResolvedValueOnce({
    labels: [
      {
        labelId: 10,
        labelType: "NORMAL",
        labelName: "goods",
        labelColor: null,
        toolBinding: null,
        attributes: [
          {
            attributeId: 7,
            attributeName: "description",
            attributeDescription: null,
            sortOrder: 0,
            config: { valueType: "TEXT", required: false },
          },
        ],
      },
    ],
  });
  const calculate = vi.spyOn(RelationIndex.prototype, "forRange");
  const panel = await mountPanel();
  panel.send("SCENARIO_STATE_CHANGE", state);
  await nextTick();
  const added = Array.from({ length: 5 }, (_, index) => ({
    ...objects[0]!,
    id: index + 1,
    name: `object ${index + 1}`,
    frameId: (index + 1) * 100,
    classAttributes: { frontObject: { time: index < 4 ? 0.2 : 2 } },
  }));
  for (const annotation of added) {
    panel.send("ANNOTATIONS_SYNC", { action: "add", annotation });
    await nextTick();
  }
  expect(panel.host.querySelectorAll(".annotation-object-card")).toHaveLength(
    4,
  );
  const calls = calculate.mock.calls.length;
  for (let index = 0; index < 20; index++) {
    panel.send("ANNOTATIONS_SYNC", {
      action: "update",
      annotation: added[index % 5],
    });
    await nextTick();
  }
  await new Promise((resolve) => setTimeout(resolve, 30));
  expect(calculate).toHaveBeenCalledTimes(calls);
  expect(panel.sync).not.toHaveBeenCalled();
  expect(panel.state).toHaveBeenCalledTimes(1);
  expect(panel.ready).toHaveBeenCalledTimes(1);
});
it.each(["annotation", "readonly"])(
  "帧号点击向场景定位且不修改标注（%s）",
  async (mode) => {
    shared.route.query.mode = mode;
    const panel = await mountPanel();
    panel.send("SCENARIO_STATE_CHANGE", state);
    await nextTick();
    panel.host.querySelector<HTMLButtonElement>(".aoc-frame")?.click();
    expect(panel.frameLocate).toHaveBeenCalledExactlyOnceWith({ frameId: 1 });
    expect(panel.sync).not.toHaveBeenCalled();
    expect(panel.remove).not.toHaveBeenCalled();
  },
);
it("keeps candidate calculations cached across name edits and geometry echoes", async () => {
  const calculate = vi.spyOn(RelationIndex.prototype, "forRange");
  const panel = await mountPanel();
  panel.send("SCENARIO_STATE_CHANGE", state);
  await nextTick();
  const calls = calculate.mock.calls.length;
  const input = panel.host.querySelector<HTMLInputElement>("input")!;
  input.value = "renamed";
  input.dispatchEvent(new Event("input", { bubbles: true }));
  await nextTick();
  expect(calculate).toHaveBeenCalledTimes(calls);
  panel.send("ANNOTATIONS_SYNC", {
    action: "update",
    annotation: {
      ...objects[0],
      classAttributes: {
        frontObject: { time: 0.2, frameIndex: 1, opaque: "moved" },
      },
    },
  });
  await nextTick();
  expect(calculate).toHaveBeenCalledTimes(calls);
  panel.send("SCENARIO_STATE_CHANGE", {
    ...state,
    segmentList: [{ id: "segment", start: 0, end: 3 }],
  });
  await nextTick();
  expect(calculate).toHaveBeenCalledTimes(calls + 1);
  expect(panel.host.querySelectorAll(".annotation-object-card")).toHaveLength(
    2,
  );
});

it("queries FRAME itself, publishes all annotations and preserves edits after scene echo", async () => {
  const panel = await mountPanel();
  expect(panel.ready).toHaveBeenCalledOnce();
  expect(shared.query).toHaveBeenCalledWith("1", "2", {
    scope: { targetTypes: ["FRAME"], frameIds: [] },
  });
  expect(panel.state).toHaveBeenCalledOnce();
  expect(panel.state.mock.calls[0]?.[0]).toEqual({ annotations: init.FRAME });
  expect(
    panel.state.mock.calls[0]?.[0].annotations[0].objects[0].labelAttributes,
  ).toEqual({});

  panel.send("SCENARIO_STATE_CHANGE", state);
  panel.send("SCENARIO_CURRENT_TIME", { time: 0.2 });
  await nextTick();
  expect(panel.host.querySelectorAll(".annotation-object-card")).toHaveLength(
    1,
  );
  panel.host
    .querySelector<HTMLButtonElement>(".annotation-objects-panel > div button")!
    .click();
  expect(panel.tool).toHaveBeenCalledWith({
    labelId: 10,
    tool: "image_rectangle",
    color: null,
    labelName: "goods",
    config: expect.objectContaining({ labelId: 10 }),
  });
  const input = panel.host.querySelector<HTMLInputElement>("input")!;
  input.value = "renamed";
  input.dispatchEvent(new Event("input", { bubbles: true }));
  await nextTick();
  input.dispatchEvent(new Event("blur"));
  await nextTick();
  expect(panel.sync).toHaveBeenCalledWith(
    expect.objectContaining({
      annotationId: "1",
      action: "update",
      annotation: expect.objectContaining({
        id: 1,
        name: "renamed",
        labelId: 10,
        classAttributes: expect.objectContaining({
          frontObject: expect.objectContaining({ color: null }),
        }),
      }),
    }),
  );
  panel.send("ANNOTATIONS_SYNC", {
    action: "sync",
    annotations: objects.map((object) => ({
      annotationId: String(object.id),
      annotationName: object.name,
      annotation: object,
    })),
  });
  await nextTick();
  expect(panel.host.querySelector<HTMLInputElement>("input")!.value).toBe(
    "renamed",
  );
  const snapshot = await panel.collectors.get("annotation-draft")!({
    purpose: "annotation-draft",
  });
  expect(snapshot.data).toMatchObject({
    FRAME: [
      { frameId: 1, objects: [{ name: "renamed" }] },
      { frameId: 2, objects: [{ name: "goods 2" }] },
    ],
  });
  expect(panel.sync).toHaveBeenCalledTimes(1);
});
it("validates duplicates across hidden frames and deletion only occurs after confirmation", async () => {
  const panel = await mountPanel();
  panel.send("SCENARIO_STATE_CHANGE", state);
  await nextTick();
  const input = panel.host.querySelector<HTMLInputElement>("input")!;
  input.value = "goods 2";
  input.dispatchEvent(new Event("input", { bubbles: true }));
  await nextTick();
  input.dispatchEvent(new Event("blur"));
  await nextTick();
  expect(panel.sync).not.toHaveBeenCalled();
  expect(
    (
      await panel.collectors.get("annotation-submit")!({
        purpose: "annotation-submit",
      })
    ).valid,
  ).toBe(false);
  panel.host
    .querySelector<HTMLButtonElement>('[aria-label="删除对象"]')!
    .click();
  expect(panel.remove).not.toHaveBeenCalled();
  panel.confirm.mock.calls[0]![0].on.confirm();
  expect(panel.remove).toHaveBeenCalledWith({ annotationIds: ["1"] });
});
it.each(["qc", "readonly"])(
  "blocks drawing and edits in %s mode",
  async (mode) => {
    shared.route.query.mode = mode;
    const panel = await mountPanel();
    panel.send("SCENARIO_STATE_CHANGE", state);
    await nextTick();
    const input = panel.host.querySelector<HTMLInputElement>("input")!;
    expect(input.disabled).toBe(true);
    input.value = "blocked";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("blur"));
    await nextTick();
    expect(panel.sync).not.toHaveBeenCalled();
    panel.host
      .querySelector<HTMLButtonElement>(
        ".annotation-objects-panel > div button",
      )!
      .click();
    expect(panel.tool).not.toHaveBeenCalled();
    const snapshot = await panel.collectors.get("annotation-draft")!({
      purpose: "annotation-draft",
    });
    expect(snapshot.data).toMatchObject({
      FRAME: [
        { frameId: 1, objects: [{ name: "goods 1" }] },
        { frameId: 2, objects: [{ name: "goods 2" }] },
      ],
    });
  },
);
it.each([
  ["QUALITY", "1"],
  ["ANNOTATION", "0"],
])("%s 样本权限禁止编辑对象但保留帧定位", async (taskMode, itemMode) => {
  shared.route.query.taskMode = taskMode;
  shared.route.query.itemMode = itemMode;
  const panel = await mountPanel();
  panel.send("SCENARIO_STATE_CHANGE", state);
  await nextTick();
  expect(panel.host.querySelector<HTMLInputElement>("input")?.disabled).toBe(
    true,
  );
  const locate = panel.host.querySelector<HTMLButtonElement>(".aoc-frame");
  expect(locate?.disabled).toBe(false);
  locate?.click();
  expect(panel.frameLocate).toHaveBeenCalledWith({ frameId: 1 });
  const remove = panel.host.querySelector<HTMLButtonElement>(
    '[aria-label="删除对象"]',
  );
  expect(remove?.disabled).toBe(true);
  remove?.click();
  expect(panel.confirm).not.toHaveBeenCalled();
});
it("reinitializes on sample change and allows re mode editing without retaining old forms", async () => {
  shared.route.query.mode = "re";
  const panel = await mountPanel();
  panel.send("SCENARIO_STATE_CHANGE", state);
  await nextTick();
  expect(panel.host.querySelector<HTMLInputElement>("input")!.disabled).toBe(
    false,
  );
  shared.query.mockResolvedValueOnce({ FRAME: [] });
  shared.route.params.itemId = "new";
  await nextTick();
  expect(panel.host.querySelector("input")).toBeNull();
  const result = await panel.collectors.get("annotation-draft")!({
    purpose: "annotation-draft",
  });
  expect(result.valid).toBe(false);
  await new Promise((resolve) => setTimeout(resolve, 0));
  panel.send("SCENARIO_STATE_CHANGE", state);
  await nextTick();
  expect(panel.host.querySelectorAll(".annotation-object-card")).toHaveLength(
    0,
  );
  expect(
    (
      await panel.collectors.get("annotation-draft")!({
        purpose: "annotation-draft",
      })
    ).data,
  ).toEqual({ FRAME: [] });
});
it("retries failed config without dropping received initialization and cleans up on unmount", async () => {
  shared.load.mockRejectedValueOnce(new Error("config failed"));
  const panel = await mountPanel();
  expect(panel.ready).not.toHaveBeenCalled();
  panel.send("SCENARIO_STATE_CHANGE", state);
  const retry = [...panel.host.querySelectorAll("button")].find((button) =>
    button.textContent?.includes("重试加载标签配置"),
  )!;
  retry.click();
  await new Promise((resolve) => setTimeout(resolve, 0));
  await nextTick();
  expect(panel.ready).toHaveBeenCalledOnce();
  expect(panel.host.querySelectorAll(".annotation-object-card")).toHaveLength(
    1,
  );
  const destroy = vi.fn();
  panel.confirm.mockReturnValue({ close: vi.fn(), destroy, update: vi.fn() });
  panel.host
    .querySelector<HTMLButtonElement>('[aria-label="删除对象"]')!
    .click();
  app!.unmount();
  app = undefined;
  expect(destroy).toHaveBeenCalledOnce();
  expect(panel.collectors.size).toBe(0);
  expect(panel.host.querySelector("input")).toBeNull();
});
it("ignores an old config response after switching samples", async () => {
  let resolveOld: ((value: { labels: [] }) => void) | undefined;
  shared.load.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        resolveOld = resolve;
      }),
  );
  const panel = await mountPanel();
  shared.route.params.itemId = "new";
  await new Promise((resolve) => setTimeout(resolve, 0));
  await nextTick();
  expect(panel.ready).toHaveBeenCalledOnce();
  resolveOld?.({ labels: [] });
  await nextTick();
  await nextTick();
  panel.send("SCENARIO_STATE_CHANGE", state);
  await nextTick();
  expect(panel.host.textContent).toContain("goods");
  expect(panel.ready).toHaveBeenCalledOnce();
});
it("does not invent a drawing tool when the label has no configured binding", async () => {
  shared.load.mockResolvedValueOnce({
    labels: [
      {
        labelId: 10,
        labelType: "NORMAL",
        labelName: "goods",
        labelColor: null,
        attributes: [],
        toolBinding: null,
      },
    ],
  });
  const panel = await mountPanel();
  panel.send("SCENARIO_STATE_CHANGE", state);
  await nextTick();
  const button = panel.host.querySelector<HTMLButtonElement>(
    ".annotation-objects-panel > div button",
  )!;
  expect(button.disabled).toBe(true);
  button.click();
  expect(panel.tool).not.toHaveBeenCalled();
});

it("does not publish or collect an annotation initialization after query failure", async () => {
  shared.query.mockRejectedValueOnce(new Error("annotation query failed"));
  const panel = await mountPanel();
  expect(panel.state).not.toHaveBeenCalled();
  expect(
    await panel.collectors.get("annotation-draft")?.({
      purpose: "annotation-draft",
    }),
  ).toMatchObject({ valid: false });
});

it("ignores old FRAME results when the sample changes during the query", async () => {
  let resolveOld: ((value: typeof init) => void) | undefined;
  shared.query.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        resolveOld = resolve;
      }),
  );
  const panel = await mountPanel();
  shared.query.mockResolvedValueOnce({ FRAME: [] });
  shared.route.params.itemId = "3";
  await new Promise((resolve) => setTimeout(resolve, 0));
  await nextTick();
  expect(panel.state).toHaveBeenCalledOnce();
  expect(panel.state).toHaveBeenLastCalledWith({ annotations: [] });
  resolveOld?.(init);
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(panel.state).toHaveBeenCalledOnce();
  expect(
    await panel.collectors.get("annotation-draft")?.({
      purpose: "annotation-draft",
    }),
  ).toMatchObject({ data: { FRAME: [] } });
});

// 片段归属由场景校验，缺失时间、越界及取消激活均应正常发送工具事件。
it("sends object tools regardless of playback time or active segment", async () => {
  const panel = await mountPanel();
  panel.send("SCENARIO_STATE_CHANGE", state);
  await nextTick();
  const button = panel.host.querySelector<HTMLButtonElement>(
    ".annotation-objects-panel > div button",
  )!;
  expect(button.disabled).toBe(false);
  for (const time of [-1, 0, 0.5, 1, 1.1, NaN]) {
    panel.send("SCENARIO_CURRENT_TIME", { time });
    await nextTick();
    expect(button.disabled).toBe(false);
    panel.tool.mockClear();
    button.click();
    expect(panel.tool).toHaveBeenCalledExactlyOnceWith({
      labelId: 10,
      tool: "image_rectangle",
      color: null,
      labelName: "goods",
      config: expect.objectContaining({ labelId: 10 }),
    });
  }
  panel.send("SCENARIO_CURRENT_TIME", { time: 0.5 });
  panel.send("SCENARIO_STATE_CHANGE", { segmentId: null });
  await nextTick();
  expect(button.disabled).toBe(false);
  panel.tool.mockClear();
  button.click();
  expect(panel.tool).toHaveBeenCalledOnce();
});

it("renders sparse annotation objects by frame number rather than arrival order", async () => {
  shared.query.mockResolvedValueOnce({
    FRAME: [
      {
        frameId: 1,
        objects: [
          {
            ...objects[1],
            frameId: 600,
            classAttributes: { frontObject: { time: 0.2, frameIndex: 600 } },
          },
          {
            ...objects[0],
            frameId: 10,
            classAttributes: { frontObject: { time: 0.2, frameIndex: 10 } },
          },
        ],
      },
    ],
  });
  const panel = await mountPanel();
  panel.send("SCENARIO_STATE_CHANGE", state);
  await nextTick();
  expect(
    [
      ...panel.host.querySelectorAll<HTMLInputElement>(
        ".annotation-object-card input:not([role=combobox])",
      ),
    ].map((input) => input.value),
  ).toEqual(["goods 1", "goods 2"]);
});
