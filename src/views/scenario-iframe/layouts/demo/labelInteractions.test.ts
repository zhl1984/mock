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

/** 只在当前展开的标签分组内查找对象行，避免跨标签重名干扰。 */
function activeLabelGroup(host: HTMLElement): HTMLElement {
  const group = host.querySelector<HTMLElement>(".ant-collapse-item-active");
  if (!group) throw new Error("未找到展开的标签分组");
  return group;
}

/** 按对象名称定位当前分组内的行，不依赖是否展示关联标注明细。 */
function objectRow(host: HTMLElement, name: string): HTMLElement {
  const row = [
    ...activeLabelGroup(host).querySelectorAll<HTMLElement>(".sof-item"),
  ].find(
    (item) => item.querySelector(".sof-name")?.textContent?.trim() === name,
  );
  if (!row) throw new Error(`未找到对象：${name}`);
  return row;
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
async function mountPanel(allowMultipleAnnotationsPerObject?: boolean) {
  const collectors = new Map<string, ScenarioCollectHandler>();
  let receive: Parameters<ScenarioRegisterMessageHandler>[0] | undefined;
  const activated = vi.fn();
  const removed = vi.fn();
  const visibility = vi.fn();
  const qualityCreate = vi.fn();
  const host = document.createElement("div");
  document.body.append(host);
  const app = createApp(LabelPanel, {
    allowMultipleAnnotationsPerObject,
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
  it.each([true, false])(
    "多标注配置 %s：连续新增、去重及后续切换保持对象属性和归属",
    async (allowMultiple) => {
      const panel = await mountPanel(allowMultiple);
      const before = await panel.collect();
      const original = before.objects[0]!;
      expect(panel.host.querySelectorAll(".hlp-annotations").length > 0).toBe(
        allowMultiple,
      );
      for (const index of [1, 2]) {
        const annotation: ScenarioAnnotation = {
          annotationId: `policy-${index}`,
          annotationName: `策略标注${index}`,
          annotation: {},
        };
        panel.sync({ action: "add", annotation });
        panel.sync({ action: "add", annotation });
        await settle();
        const current = await panel.collect();
        const object = current.objects.find(
          (item) => item.id === current.objectId,
        )!;
        expect(current.annotationId).toBe(annotation.annotationId);
        expect(current.objects).toHaveLength(
          before.objects.length + (allowMultiple ? 0 : index),
        );
        expect(object.labelKey).toBe(before.labelId);
        expect(object.form).toEqual(allowMultiple ? original.form : {});
        if (allowMultiple) {
          expect(object.id).toBe(original.id);
          expect(object.annotations).toEqual([
            ...original.annotations,
            ...Array.from({ length: index }, (_, i) => `policy-${i + 1}`),
          ]);
        } else {
          expect(object.id).not.toBe(original.id);
          expect(object.annotations).toEqual([annotation.annotationId]);
          expect(current.objects[0]).toEqual(original);
        }
        expect(
          activeLabelGroup(panel.host)
            .querySelector(".slf-count")
            ?.textContent?.trim(),
        ).toBe(`(${allowMultiple ? 2 : 2 + index})`);
      }
      expect(panel.activated).not.toHaveBeenCalled();
      const created = await panel.collect();
      expect(new Set(created.objects.map((item) => item.id)).size).toBe(
        created.objects.length,
      );
      const latest = created.annotations.find(
        (item) => item.annotationId === "policy-2",
      )!;
      panel.sync({
        action: "update",
        annotation: { ...latest, annotationName: "编辑名称" },
      });
      panel.sync({ action: "active", annotation: latest });
      panel.sync({ action: "sync", annotations: created.annotations });
      panel.send("scenario", "OBJECT_ANNOTATION_POLICY_CHANGE", {
        allowMultipleAnnotationsPerObject: !allowMultiple,
      });
      for (const form of ["demo", "templates"]) {
        panel.send("scenario", "OBJECT_FORM_SWITCH", { form });
        await settle();
        expect((await panel.collect()).objects).toEqual(created.objects);
        expect(
          panel.host.querySelectorAll(".hlp-annotations, .sof-annotations")
            .length > 0,
        ).toBe(!allowMultiple);
      }
      panel.sync({
        action: "add",
        annotation: {
          annotationId: "after-switch",
          annotationName: "切换后新增",
          annotation: {},
        },
      });
      const switched = await panel.collect();
      expect(switched.objects).toHaveLength(
        created.objects.length + (allowMultiple ? 1 : 0),
      );
      expect(switched.objectId === created.objectId).toBe(!allowMultiple);
      expect(switched.annotationId).toBe("after-switch");
      expect(panel.activated).not.toHaveBeenCalled();
    },
  );

  it.each(["取消选择", "隐藏对象"])(
    "多标注模式在%s后新建对象，不写入旧对象",
    async (reason) => {
      const panel = await mountPanel();
      const before = await panel.collect();
      if (reason === "取消选择") {
        objectRow(panel.host, "对象1")
          .querySelector<HTMLButtonElement>(".sof-name")!
          .click();
        await settle();
      } else {
        panel.sync({
          action: "update",
          annotation: { ...createAnnotations()[0]!, visible: false },
        });
      }
      panel.sync({
        action: "add",
        annotation: {
          annotationId: "no-active",
          annotationName: "无选中对象新增",
          annotation: {},
        },
      });
      const after = await panel.collect();
      expect(after.objects).toHaveLength(before.objects.length + 1);
      expect(after.objectId).not.toBe(before.objectId);
      expect(after.objects[0]?.annotations).toEqual(
        before.objects[0]?.annotations,
      );
      expect(after.objects[after.objects.length - 1]).toMatchObject({
        labelKey: before.labelId,
        form: {},
        annotations: ["no-active"],
      });
    },
  );

  it("URL 配置优先于默认 prop，非法策略消息不覆盖配置", async () => {
    route.query.allowMultipleAnnotationsPerObject = "false";
    const panel = await mountPanel(true);
    const before = await panel.collect();
    panel.send("scenario", "OBJECT_ANNOTATION_POLICY_CHANGE", {
      allowMultipleAnnotationsPerObject: "true",
    });
    panel.sync({
      action: "add",
      annotation: {
        annotationId: "url-policy",
        annotationName: "URL 策略",
        annotation: {},
      },
    });
    expect((await panel.collect()).objects).toHaveLength(
      before.objects.length + 1,
    );
  });

  it("标签尚未加载时不臆造新增标注的对象归属", async () => {
    route.params.taskId = "";
    try {
      const panel = await mountPanel(false);
      panel.sync({
        action: "add",
        annotation: {
          annotationId: "no-label",
          annotationName: "未加载标签",
          annotation: {},
        },
      });
      expect(await panel.collect()).toMatchObject({
        labelId: null,
        objectId: null,
        annotationId: null,
        objects: [],
      });
    } finally {
      route.params.taskId = "demo-task";
    }
  });

  it.each(["demo", "templates"])(
    "%s 标签下新增标注立即显示在当前对象，切换组件和双向删除保持一致",
    async (labelForm) => {
      route.query.labelForm = labelForm;
      const panel = await mountPanel();
      const annotation: ScenarioAnnotation = {
        annotationId: "created-annotation",
        annotationName: "新建标注",
        annotation: {},
      };
      panel.sync({ action: "add", annotation });
      panel.sync({ action: "add", annotation });
      await settle();
      const created = await panel.collect();
      expect(created.objects[0]?.annotations).toEqual([
        "demo-annotation-1",
        annotation.annotationId,
      ]);
      expect(created.objects).toHaveLength(createDemoObjects().length);
      const row = objectRow(panel.host, "对象1");
      expect(
        [...row.querySelectorAll("button")].filter(
          (button) => button.textContent?.trim() === annotation.annotationName,
        ),
      ).toHaveLength(1);
      expect(objectRow(panel.host, "对象2").textContent).not.toContain(
        annotation.annotationName,
      );
      expect(created.annotationId).toBe(annotation.annotationId);
      expect(panel.activated).not.toHaveBeenCalled();
      action(row, "demo-annotation-1").click();
      await settle();
      panel.activated.mockClear();
      action(row, annotation.annotationId).click();
      await settle();
      expect(await panel.collect()).toMatchObject({
        objectId: "demo-object-1",
        annotationId: annotation.annotationId,
      });
      expect(panel.activated).toHaveBeenCalledExactlyOnceWith({
        annotationId: annotation.annotationId,
      });
      expect(
        action(row, annotation.annotationId).getAttribute("aria-pressed"),
      ).toBe("true");

      const selected = await panel.collect();
      for (const form of ["demo", "templates"]) {
        panel.send("scenario", "OBJECT_FORM_SWITCH", { form });
        await settle();
        expect(objectRow(panel.host, "对象1").textContent).toContain(
          form === "demo" ? annotation.annotationId : annotation.annotationName,
        );
        expect(await panel.collect()).toEqual(selected);
      }

      // 场景侧删除会立即移除明细；对象侧删除沿用既有消息出口。
      panel.sync({ action: "delete", annotation });
      await settle();
      expect(objectRow(panel.host, "对象1").textContent).not.toContain(
        annotation.annotationName,
      );
      panel.sync({ action: "add", annotation });
      await settle();
      const entry = action(
        objectRow(panel.host, "对象1"),
        annotation.annotationId,
      ).closest("li")!;
      action(entry, "删除标注").click();
      await settle();
      expect(panel.removed).toHaveBeenCalledExactlyOnceWith({
        annotationIds: [annotation.annotationId],
      });
      expect(objectRow(panel.host, "对象1").textContent).not.toContain(
        annotation.annotationName,
      );
      expect((await panel.collect()).objects[0]?.annotations).toEqual([
        "demo-annotation-1",
      ]);
    },
  );

  it("场景修改标注名称立即刷新明细，空名称保留真实 ID 且不改变关联", async () => {
    const panel = await mountPanel();
    const before = await panel.collect();
    const annotation = createAnnotations()[0]!;
    for (const name of ["修改后的标注名称", " "]) {
      panel.sync({
        action: "update",
        annotation: { ...annotation, annotationName: name },
      });
      await settle();
      expect(
        action(
          objectRow(panel.host, "对象1"),
          annotation.annotationId,
        ).textContent?.trim(),
      ).toBe(name.trim() || annotation.annotationId);
      expect((await panel.collect()).objects).toEqual(before.objects);
    }
  });

  it.each(["quality", "view"])(
    "%s 模式可选标注明细但不能删除",
    async (mode) => {
      route.query.mode = mode;
      const panel = await mountPanel();
      const row = objectRow(panel.host, "对象2");
      expect(row.querySelector('[title="删除标注"]')).toBeNull();
      action(row, "demo-annotation-2").click();
      await settle();
      expect(await panel.collect()).toMatchObject({
        objectId: "demo-object-2",
        annotationId: "demo-annotation-2",
      });
      expect(panel.removed).not.toHaveBeenCalled();
    },
  );

  it("质检模式点击非激活对象只打开该对象意见，状态不变", async () => {
    route.query.mode = "quality";
    const panel = await mountPanel();
    const before = await panel.collect();
    expect(before.objectId).toBe("demo-object-1");
    const row = objectRow(panel.host, "对象2");
    // 只读隐藏业务编辑入口，布局提供的标注明细仍然可查看和选择。
    expect(row.querySelector('[title="重命名"]')).toBeNull();
    expect(row.querySelector('[title="删除对象"]')).toBeNull();
    expect(action(row, "demo-annotation-2").disabled).toBe(false);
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

  it("标签和对象四种组件组合独立切换，保留属性、选择和对象顺序", async () => {
    const panel = await mountPanel();
    objectRow(panel.host, "对象2")
      .querySelector<HTMLButtonElement>(".sof-name")!
      .click();
    await settle();
    panel.send("property", "PROPERTY_VALUES_CHANGE", {
      objectId: "demo-object-2",
      values: { "2": "切换后保留的属性" },
    });
    await settle();
    const beforeSwitch = await panel.collect();
    expect(beforeSwitch).toMatchObject({
      objectId: "demo-object-2",
      annotationId: "demo-annotation-2",
    });
    expect(beforeSwitch.objects[1]?.form).toEqual({
      "1": "10:30:00",
      "2": "切换后保留的属性",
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
      const row = objectRow(panel.host, "对象2");
      expect(Boolean(row.querySelector('[title="隐藏对象"]'))).toBe(
        objectForm === "templates",
      );
      // 原 Demo 对象模板仍保留重命名入口，用于验证两个注册表互不影响。
      expect(Boolean(row.querySelector('[title="重命名"]'))).toBe(
        objectForm === "demo",
      );
      expect(row.classList.contains("sof-item--active")).toBe(true);
      expect(await panel.collect()).toEqual(beforeSwitch);
    }
    const names = [
      ...activeLabelGroup(panel.host).querySelectorAll(".sof-name"),
    ].map((item) => item.textContent?.trim());
    expect(names).toEqual(["对象1", "对象2"]);
    expect(panel.activated).toHaveBeenCalledExactlyOnceWith({
      annotationId: "demo-annotation-2",
    });
  });

  it("单对象显隐同步全部关联标注，隐藏清除选择并保留属性和几何", async () => {
    const panel = await mountPanel();
    panel.sync({
      action: "add",
      annotation: { ...createAnnotations()[0]!, annotationId: "extra-hidden" },
    });
    const original = await panel.collect();
    action(objectRow(panel.host, "对象1"), "隐藏对象").click();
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
      ...original.annotations[hidden.annotations.length - 1],
      visible: false,
    });
    expect(hidden.annotations).toHaveLength(6);

    // 隐藏行仍可管理，但不能通过对象名称重新激活。
    objectRow(panel.host, "对象1")
      .querySelector<HTMLButtonElement>(".sof-name")!
      .click();
    expect(await panel.collect()).toMatchObject({
      objectId: null,
      annotationId: null,
    });
    action(objectRow(panel.host, "对象1"), "显示对象").click();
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

  it.each(["quality", "view"])(
    "%s 模式不展示编辑与删除入口，仍允许临时显隐",
    async (mode) => {
      route.query.mode = mode;
      const panel = await mountPanel();
      const original = await panel.collect();
      const row = objectRow(panel.host, "对象1");
      for (const title of ["重命名", "删除对象", "删除标注", "删除标注关联"]) {
        expect(row.querySelector(`[title="${title}"]`)).toBeNull();
      }
      expect(action(row, "demo-annotation-1").disabled).toBe(false);
      expect(
        panel.host.querySelector('[title="删除标签下全部对象"]'),
      ).toBeNull();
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
    // 新增已选中第二条；先重新激活第一条，再验证隐藏当前标注会清空选择。
    panel.sync({ action: "active", annotation: createAnnotations()[0]! });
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

    // 切换后重新选择对象，默认定位该对象下仍可见的首条标注。
    objectRow(panel.host, "对象2")
      .querySelector<HTMLButtonElement>(".sof-name")!
      .click();
    await settle();
    objectRow(panel.host, "对象1")
      .querySelector<HTMLButtonElement>(".sof-name")!
      .click();
    await settle();
    expect(await panel.collect()).toMatchObject({
      objectId: "demo-object-1",
      annotationId: extra.annotationId,
    });
    expect(panel.activated).toHaveBeenLastCalledWith({
      annotationId: extra.annotationId,
    });
  });
});
