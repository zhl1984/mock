import { afterEach, expect, it, vi } from "vitest";
import { ScenarioMessageClient } from "@/views/scenario-iframe/messages/scenario";
import {
  initScenarioMessageHandler,
  createScenarioFrames,
  onCreateActionSegment,
  onUpdateActionSegment,
  onSegmentAction,
  onTimeChange,
  onVideoMetadata,
  onAddAnnotation,
  onUpdateAnnotation,
  onRemoveAnnotation,
  onSave,
  onSubmit,
  removeScenarioFrame,
  destroyScenario,
} from "./embodied/scenario.js";

afterEach(() => {
  destroyScenario();
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});
/** 创建真实容器，测试 SDK 登记与业务消息，不依赖 Vue 模板结构。 */
function containers(): [HTMLElement, HTMLElement, HTMLElement, HTMLElement] {
  /** 显式四个容器与接入函数参数一一对应。 */
  function create() {
    return document.body.appendChild(document.createElement("div"));
  }
  return [create(), create(), create(), create()];
}
it("initializes privately and creates four panels from SDK parameters without duplicates", () => {
  expect(
    initScenarioMessageHandler({}, { taskId: "1", itemId: "2", mode: "re" }),
  ).toBeUndefined();
  const create = vi.spyOn(ScenarioMessageClient.prototype, "createIframe");
  const targets = containers();
  const frames = createScenarioFrames(...targets);
  expect(create).toHaveBeenCalledTimes(4);
  expect(Object.keys(frames)).toEqual([
    "annotations",
    "actions",
    "actionProperties",
    "global",
  ]);
  for (const frame of Object.values(frames)) {
    expect(new URL(frame.src).pathname).toBe("/scenario-iframe/embodied/1/2");
    expect(new URL(frame.src).searchParams.get("mode")).toBe("re");
  }
  createScenarioFrames(...targets);
  expect(create).toHaveBeenCalledTimes(4);
  removeScenarioFrame(frames.annotations);
  expect(createScenarioFrames(...targets).annotations).not.toBe(
    frames.annotations,
  );
  expect(create).toHaveBeenCalledTimes(5);
});
it("dispatches each named message to its own handler exactly once", () => {
  const remove = vi.fn(),
    active = vi.fn(),
    state = vi.fn(),
    ready = vi.fn(),
    tool = vi.fn(),
    sync = vi.fn();
  initScenarioMessageHandler(
    {
      onAnnotationsRemove: remove,
      onAnnotationActive: active,
      onStateChange: state,
      onReady: ready,
      onAnnotationToolClick: tool,
      onAnnotationSync: sync,
    },
    { taskId: "1", itemId: "2" },
  );
  const create = vi.spyOn(ScenarioMessageClient.prototype, "createIframe");
  const frames = createScenarioFrames(...containers());
  const client = create.mock.contexts[0];
  /** 通过真实来源校验入口发送，保证没有专用回调与 switch 重复执行。 */
  function send(type: string, payload: unknown) {
    if (!(client instanceof ScenarioMessageClient))
      throw new Error("Missing SDK client");
    client.handleMessage(
      new MessageEvent("message", {
        source: frames.annotations.contentWindow,
        origin: location.origin,
        data: {
          channel: "scenario-annotation",
          protocolVersion: "1.0",
          source: "annotations",
          target: "scenario",
          type,
          payload,
        },
      }),
    );
  }
  send("ANNOTATION_REMOVE", { annotationIds: ["a"] });
  send("ANNOTATION_ACTIVATE", { annotationId: "a" });
  send("PLATFORM_STATE_CHANGE", { annotations: [] });
  send("PLATFORM_READY", {});
  send("PLATFORM_ANNOTATION_TOOL_CLICK", { labelId: 1 });
  send("PLATFORM_ANNOTATION_SYNC", { annotationId: "a" });
  send("OBSOLETE_MESSAGE", {});
  expect(remove).toHaveBeenCalledExactlyOnceWith(["a"]);
  expect(active).toHaveBeenCalledExactlyOnceWith("a");
  for (const handler of [state, ready, tool, sync])
    expect(handler).toHaveBeenCalledOnce();
});
it("sends scene interactions and keeps collection-only actions separate from real writes", async () => {
  initScenarioMessageHandler({}, { taskId: "1", itemId: "2" });
  const post = vi
    .spyOn(ScenarioMessageClient.prototype, "post")
    .mockReturnValue(undefined);
  const sync = vi
    .spyOn(ScenarioMessageClient.prototype, "syncAnnotations")
    .mockImplementation(() => {});
  const state = { segmentId: "s", segmentList: [] };
  onCreateActionSegment(state);
  onUpdateActionSegment(state);
  onSegmentAction(state);
  onTimeChange({ type: "time", time: 1.25, fps: 31 });
  expect(post.mock.calls.slice(0, 3)).toEqual(
    Array.from({ length: 3 }, () => ["SCENARIO_STATE_CHANGE", state]),
  );
  expect(post).toHaveBeenLastCalledWith("SCENARIO_CURRENT_TIME", {
    type: "time",
    time: 1.25,
    fps: 31,
  });
  const metadata = { duration: 10, totalFrameCount: 240, avgFps: 24 };
  onVideoMetadata(metadata);
  expect(post).toHaveBeenLastCalledWith("SCENARIO_VIDEO_METADATA", metadata);
  const position = { type: "fps" as const, time: 1 / 24, fps: 2 };
  onTimeChange(position);
  expect(post).toHaveBeenLastCalledWith("SCENARIO_CURRENT_TIME", position);
  const annotation = {
    id: "a",
    frameId: 1,
    classAttributes: { frontObject: { time: 0 } },
  };
  onAddAnnotation(annotation);
  onUpdateAnnotation(annotation);
  onRemoveAnnotation({ id: "a" });
  expect(sync.mock.calls.map(([payload]) => payload)).toEqual([
    { action: "add", annotation },
    { action: "update", annotation },
    { action: "delete", annotation: { id: "a" } },
  ]);
  const collect = vi
    .spyOn(ScenarioMessageClient.prototype, "collectData")
    .mockResolvedValue([]);
  const save = vi
    .spyOn(ScenarioMessageClient.prototype, "saveAnnotations")
    .mockResolvedValue(true);
  const submit = vi
    .spyOn(ScenarioMessageClient.prototype, "submitAnnotations")
    .mockResolvedValue(undefined);
  await onSave({ collectOnly: true });
  await onSubmit({ collectOnly: true });
  expect(collect.mock.calls.map(([purpose]) => purpose)).toEqual([
    "annotation-draft",
    "annotation-submit",
  ]);
  expect(save).not.toHaveBeenCalled();
  expect(submit).not.toHaveBeenCalled();
  await onSave();
  await onSubmit();
  expect(save).toHaveBeenCalledOnce();
  expect(submit).toHaveBeenCalledOnce();
});
