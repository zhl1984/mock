import { createApp, nextTick } from "vue";
import Antd from "ant-design-vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import LabelPanel from "./LabelPanel.vue";
import { createDemoObjects } from "./mock";
import {
  SCENARIO_MESSAGE_CHANNEL,
  SCENARIO_PROTOCOL_VERSION,
} from "../../config";
import type {
  ScenarioAnnotation,
  ScenarioAnnotationsSyncPayload,
  ScenarioCollectHandler,
  ScenarioLabelPanelState,
  ScenarioRegisterMessageHandler,
} from "../../type";

const route = vi.hoisted(() => ({
  params: { taskId: "demo-task", itemId: "demo-item" },
  query: {} as Record<string, string>,
}));
vi.mock("vue-router", () => ({ useRoute: () => route }));

// 只取消懒加载等待，两个注册表仍使用真实组件验证插槽及用户交互。
vi.mock("./templates", async () => ({
  SCENARIO_TEMPLATE_COMPONENTS: {
    label: (await import("./templates/LabelForm.vue")).default,
    object: (await import("./templates/ObjectForm.vue")).default,
  },
}));
vi.mock("../../templates", async () => ({
  SCENARIO_TEMPLATE_COMPONENTS: {
    label: (await import("../../templates/LabelForm.vue")).default,
    object: (await import("../../templates/ObjectForm.vue")).default,
  },
}));

const cleanups: Array<() => void> = [];

/** 等待表单、手风琴和浮层的 Vue 更新完成。 */
async function settle() {
  await nextTick();
  await Promise.resolve();
  await nextTick();
}

/** 用组件公开的按钮名称定位操作，不调用组件内部方法。 */
function action(host: ParentNode, title: string): HTMLButtonElement {
  const button = [...host.querySelectorAll<HTMLButtonElement>("button")].find(
    (item) => item.title === title,
  );
  if (!button) throw new Error(`未找到操作：${title}`);
  return button;
}

/** 用真实关联标注识别对象行，避免依赖跨标签重复的对象名称。 */
function objectRow(host: HTMLElement, annotationId = "demo-annotation-1") {
  const row = [...host.querySelectorAll<HTMLElement>(".sof-item")].find(
    (item) => item.textContent?.includes(annotationId),
  );
  if (!row) throw new Error(`未找到标注对应对象：${annotationId}`);
  return row;
}

/** 找到正在展示的确认浮层并执行确认或取消，保留二次确认的真实行为。 */
async function answerConfirmation(answer: "确认删除" | "取消") {
  let button: HTMLButtonElement | undefined;
  await vi.waitFor(() => {
    button = [
      ...document.querySelectorAll<HTMLButtonElement>(
        ".ant-popover:not(.ant-popover-hidden) button",
      ),
    ].find((item) => item.textContent?.replace(/\s/g, "") === answer);
    expect(button).toBeDefined();
  });
  button!.click();
  await settle();
}

/** 为各测试生成独立场景快照，几何字段用于验证显隐不会删除绘制数据。 */
function createAnnotations(): ScenarioAnnotation[] {
  return createDemoObjects().flatMap((object) =>
    object.annotations.map((id) => ({
      annotationId: String(id),
      annotationName: String(id),
      annotation: { points: [1, 2, 3] },
    })),
  );
}

/** 挂载真实 layout，通过已注册消息入口与收集器验证状态。 */
async function mountPanel() {
  const collectors = new Map<string, ScenarioCollectHandler>();
  let receive: Parameters<ScenarioRegisterMessageHandler>[0] | undefined;
  const activated = vi.fn();
  const removed = vi.fn();
  const visibility = vi.fn();
  const qualityCreate = vi.fn();
  const host = document.createElement("div");
  document.body.append(host);
  const app = createApp(LabelPanel, {
    registerCollector: (purpose: string, handler: ScenarioCollectHandler) => {
      collectors.set(purpose, handler);
      return () => collectors.delete(purpose);
    },
    registerMessageHandler: (
      handler: Parameters<ScenarioRegisterMessageHandler>[0],
    ) => {
      receive = handler;
      return () => {
        receive = undefined;
      };
    },
    onAnnotationActivate: activated,
    onAnnotationRemove: removed,
    onAnnotationVisibility: visibility,
    onQualityCreate: qualityCreate,
  });
  app.use(Antd);
  app.use(i18n);
  app.mount(host);
  cleanups.push(() => {
    app.unmount();
    host.remove();
  });
  await settle();

  /** 只经协议入口派送消息，覆盖组件切换与属性补丁的真实消费路径。 */
  function send(
    source: "scenario" | "property",
    type: string,
    payload: unknown,
  ) {
    receive?.({
      channel: SCENARIO_MESSAGE_CHANNEL,
      protocolVersion: SCENARIO_PROTOCOL_VERSION,
      source,
      target: "label",
      type,
      payload,
    });
  }

  /** 场景快照及动作均通过相同的业务消息注册入口。 */
  function sync(payload: ScenarioAnnotationsSyncPayload) {
    send("scenario", "ANNOTATIONS_SYNC", payload);
  }

  /** 收集返回快照副本，避免后续操作改变前一条断言的预期值。 */
  async function collect(): Promise<ScenarioLabelPanelState> {
    const handler = collectors.get("annotation-draft");
    if (!handler) throw new Error("标签面板没有注册暂存收集器");
    const response = await handler({ purpose: "annotation-draft" });
    return JSON.parse(JSON.stringify(response.data)) as ScenarioLabelPanelState;
  }

  sync({ action: "sync", annotations: createAnnotations() });
  await settle();
  activated.mockClear();
  return {
    host,
    send,
    sync,
    collect,
    activated,
    removed,
    visibility,
    qualityCreate,
  };
}

beforeEach(() => {
  route.query = {
    mode: "annotation",
    labelForm: "templates",
    objectForm: "templates",
  };
  // Ant Design 浮层依赖媒体查询，jsdom 不提供此浏览器能力。
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
});

afterEach(() => {
  cleanups.splice(0).forEach((cleanup) => cleanup());
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

describe("Demo 标签与对象模板交互", () => {
  it("质检模式点击非激活对象只打开该对象意见，编辑仍禁用且选择不变", async () => {
    route.query.mode = "quality";
    const panel = await mountPanel();
    const before = await panel.collect();
    expect(before.objectId).toBe("demo-object-1");
    const row = objectRow(panel.host, "demo-annotation-2");
    expect(action(row, "重命名").disabled).toBe(true);
    expect(action(row, "删除对象").disabled).toBe(true);
    action(row, "质检").click();
    await settle();
    expect(panel.qualityCreate).toHaveBeenCalledExactlyOnceWith({
      scope: "OBJECT",
      objectId: "demo-object-2",
      objectName: "对象2",
      labelId: 1,
      labelName: "示例标签一",
      annotationIds: ["demo-annotation-2"],
    });
    expect(await panel.collect()).toEqual(before);
    expect(panel.activated).not.toHaveBeenCalled();
  });

  it.each(["annotation", "view"])("%s 模式不提供对象质检入口", async (mode) => {
    route.query.mode = mode;
    const panel = await mountPanel();
    expect(panel.host.querySelector('[title="质检"]')).toBeNull();
    expect(panel.qualityCreate).not.toHaveBeenCalled();
  });

  it("标签和对象四种组件组合独立切换，保留属性、重命名、选择与对象顺序", async () => {
    const panel = await mountPanel();
    const row = objectRow(panel.host);
    action(row, "重命名").click();
    await settle();
    const input = row.querySelector<HTMLInputElement>("input")!;
    input.value = "已确认的对象名称";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    await settle();
    action(row, "保存名称").click();
    panel.send("property", "PROPERTY_VALUES_CHANGE", {
      objectId: "demo-object-1",
      values: { "2": "切换后保留的属性" },
    });
    await settle();
    const beforeSwitch = await panel.collect();
    expect(beforeSwitch.objects[0]).toMatchObject({
      id: "demo-object-1",
      label: "已确认的对象名称",
      form: { "2": "切换后保留的属性" },
    });

    // 每次只更换一个模板，确保两个选择器没有互相覆盖或重载业务集合。
    for (const [labelForm, objectForm] of [
      ["demo", "templates"],
      ["demo", "demo"],
      ["templates", "demo"],
      ["templates", "templates"],
    ]) {
      panel.send("scenario", "LABEL_FORM_SWITCH", { form: labelForm });
      panel.send("scenario", "OBJECT_FORM_SWITCH", { form: objectForm });
      await settle();
      expect(Boolean(panel.host.querySelector(".slf-actions"))).toBe(
        labelForm === "templates",
      );
      expect(
        Boolean(objectRow(panel.host).querySelector('[title="隐藏对象"]')),
      ).toBe(objectForm === "templates");
      expect(objectRow(panel.host).textContent).toContain("已确认的对象名称");
      expect(await panel.collect()).toEqual(beforeSwitch);
    }
    expect(panel.activated).not.toHaveBeenCalled();
  });

  it("单对象显隐同步全部关联标注，隐藏清除选择并保留属性和几何", async () => {
    const panel = await mountPanel();
    panel.sync({
      action: "add",
      annotation: { ...createAnnotations()[0]!, annotationId: "extra-hidden" },
    });
    const original = await panel.collect();
    action(objectRow(panel.host), "隐藏对象").click();
    await settle();
    const hidden = await panel.collect();
    expect(panel.visibility).toHaveBeenLastCalledWith({
      annotationIds: ["demo-annotation-1", "extra-hidden"],
      visible: false,
    });
    expect(panel.activated).toHaveBeenLastCalledWith({ annotationId: null });
    expect(hidden).toMatchObject({ objectId: null, annotationId: null });
    expect(hidden.objects[0]).toEqual({
      ...original.objects[0],
      visible: false,
    });
    expect(hidden.annotations[0]).toEqual({
      ...original.annotations[0],
      visible: false,
    });
    expect(hidden.annotations[hidden.annotations.length - 1]).toEqual({
      ...original.annotations[original.annotations.length - 1],
      visible: false,
    });
    expect(hidden.annotations).toHaveLength(6);

    // 隐藏行仍可管理，但不能通过对象或标注按钮重新激活。
    objectRow(panel.host)
      .querySelector<HTMLButtonElement>(".sof-name")!
      .click();
    objectRow(panel.host)
      .querySelector<HTMLButtonElement>(".sof-annotation-name")!
      .click();
    expect(await panel.collect()).toMatchObject({
      objectId: null,
      annotationId: null,
    });
    action(objectRow(panel.host), "显示对象").click();
    await settle();
    expect(panel.visibility).toHaveBeenLastCalledWith({
      annotationIds: ["demo-annotation-1", "extra-hidden"],
      visible: true,
    });
    expect(await panel.collect()).toMatchObject({
      objectId: null,
      annotationId: null,
    });
    expect(panel.removed).not.toHaveBeenCalled();
  });

  it("标签批量显隐只作用于当前标签，清除选中但不删除对象或标注", async () => {
    const panel = await mountPanel();
    const original = await panel.collect();
    action(panel.host, "隐藏标签下全部对象").click();
    await settle();
    const hidden = await panel.collect();
    expect(panel.visibility).toHaveBeenLastCalledWith({
      annotationIds: ["demo-annotation-1", "demo-annotation-2"],
      visible: false,
    });
    expect(hidden).toMatchObject({ objectId: null, annotationId: null });
    expect(hidden.objects.slice(0, 2).map((object) => object.visible)).toEqual([
      false,
      false,
    ]);
    expect(hidden.objects.slice(2)).toEqual(original.objects.slice(2));
    expect(hidden.annotations).toHaveLength(5);
    action(panel.host, "显示标签下全部对象").click();
    await settle();
    expect(panel.visibility).toHaveBeenLastCalledWith({
      annotationIds: ["demo-annotation-1", "demo-annotation-2"],
      visible: true,
    });
    expect(panel.removed).not.toHaveBeenCalled();
  });

  it("删除对象取消不变，确认后立即清除对象、关联标注和选中状态", async () => {
    const panel = await mountPanel();
    panel.sync({
      action: "add",
      annotation: { ...createAnnotations()[0]!, annotationId: "extra-deleted" },
    });
    const original = await panel.collect();
    action(objectRow(panel.host), "删除对象").click();
    await settle();
    expect(await panel.collect()).toEqual(original);
    await answerConfirmation("取消");
    expect(await panel.collect()).toEqual(original);
    expect(panel.removed).not.toHaveBeenCalled();

    action(objectRow(panel.host), "删除对象").click();
    await answerConfirmation("确认删除");
    expect(await panel.collect()).toEqual({
      ...original,
      objectId: null,
      annotationId: null,
      objects: original.objects.slice(1),
      annotations: original.annotations.slice(1, 5),
    });
    expect(panel.removed).toHaveBeenCalledExactlyOnceWith({
      annotationIds: ["demo-annotation-1", "extra-deleted"],
    });
  });

  it("标签确认删除保留标签配置和其他标签对象，取消不会改变数据", async () => {
    const panel = await mountPanel();
    const original = await panel.collect();
    action(panel.host, "删除标签下全部对象").click();
    await answerConfirmation("取消");
    expect(await panel.collect()).toEqual(original);
    action(panel.host, "删除标签下全部对象").click();
    await answerConfirmation("确认删除");
    expect(await panel.collect()).toEqual({
      ...original,
      objectId: null,
      annotationId: null,
      objects: original.objects.slice(2),
      annotations: original.annotations.slice(2),
    });
    expect(panel.removed).toHaveBeenCalledExactlyOnceWith({
      annotationIds: ["demo-annotation-1", "demo-annotation-2"],
    });
    expect(panel.host.textContent).toContain("示例标签一");
  });

  it("删除最后一条标注保留对象属性，仅清除标注关系与标注选择", async () => {
    const panel = await mountPanel();
    const original = await panel.collect();
    action(objectRow(panel.host), "删除标注").click();
    await answerConfirmation("确认删除");
    const collected = await panel.collect();
    expect(collected).toMatchObject({
      objectId: "demo-object-1",
      annotationId: null,
    });
    expect(collected.objects).toEqual([
      { ...original.objects[0], annotations: [] },
      ...original.objects.slice(1),
    ]);
    expect(collected.annotations).toEqual(original.annotations.slice(1));
    expect(panel.removed).toHaveBeenCalledExactlyOnceWith({
      annotationIds: ["demo-annotation-1"],
    });
  });

  it.each(["quality", "view"])(
    "%s 模式禁止改名及删除，仍允许临时显隐",
    async (mode) => {
      route.query.mode = mode;
      const panel = await mountPanel();
      const original = await panel.collect();
      const row = objectRow(panel.host);
      for (const title of ["重命名", "删除对象", "删除标注"]) {
        const button = action(row, title);
        expect(button.disabled).toBe(true);
        button.click();
      }
      expect(action(panel.host, "删除标签下全部对象").disabled).toBe(true);
      await settle();
      expect(row.querySelector("input")).toBeNull();
      expect(await panel.collect()).toEqual(original);
      expect(panel.removed).not.toHaveBeenCalled();
      action(row, "隐藏对象").click();
      await settle();
      expect(panel.visibility).toHaveBeenCalledExactlyOnceWith({
        annotationIds: ["demo-annotation-1"],
        visible: false,
      });
    },
  );

  it("入站单标注隐藏清理该标注选择，同对象其余可见标注仍可选中", async () => {
    const panel = await mountPanel();
    const extra: ScenarioAnnotation = {
      annotationId: "additional-annotation",
      annotationName: "同对象第二条标注",
      annotation: { points: [4, 5, 6] },
    };
    panel.sync({ action: "add", annotation: extra });
    panel.sync({
      action: "update",
      annotation: { ...createAnnotations()[0]!, visible: false },
    });
    await settle();
    expect(await panel.collect()).toMatchObject({
      objectId: "demo-object-1",
      annotationId: null,
    });
    expect(panel.activated).not.toHaveBeenCalled();

    const row = objectRow(panel.host);
    row.querySelector<HTMLButtonElement>(".sof-annotation-name")!.click();
    expect((await panel.collect()).annotationId).toBeNull();
    const visibleAnnotation = [
      ...row.querySelectorAll<HTMLButtonElement>(".sof-annotation-name"),
    ].find((button) => button.textContent?.trim() === extra.annotationId)!;
    visibleAnnotation.click();
    await settle();
    expect(await panel.collect()).toMatchObject({
      objectId: "demo-object-1",
      annotationId: extra.annotationId,
    });
    expect(panel.activated).toHaveBeenCalledExactlyOnceWith({
      annotationId: extra.annotationId,
    });
  });
});
