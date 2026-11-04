import { createApp, h, nextTick, shallowRef } from "vue";
import Antd from "ant-design-vue";
import { createI18n } from "vue-i18n";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  AttributeValue,
  AttributeValues,
  WorkbenchAttribute,
  WorkbenchLabel,
  WorkbenchTemplate,
} from "@/api/embodied-annotation-workbench/template";
import { embodiedEpisodeMock } from "@/api/embodied-annotation-workbench/seed";
import inspectorMessages from "@/locales/messages/embodied-inspector-v2";
import TemplateAttributes from "./TemplateAttributes.vue";
import WorkbenchInspector from "./WorkbenchInspector.vue";

let cleanup: (() => void) | undefined;

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addListener() {},
    removeListener() {},
  }));
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  cleanup?.();
  cleanup = undefined;
  vi.unstubAllGlobals();
});

/** Build the existing six-type schema without importing editor page internals. */
function attribute(
  id: string,
  type: WorkbenchAttribute["type"],
  patch: Partial<WorkbenchAttribute> = {},
): WorkbenchAttribute {
  return {
    id,
    displayName: id,
    exportName: id,
    type,
    unit: "",
    readonly: false,
    required: true,
    optionsMultiple: false,
    children: [],
    ...patch,
  };
}
/** Labels include the full template contract even when a fixture only needs attributes. */
function label(
  id: string,
  attributes: WorkbenchAttribute[] = [],
): WorkbenchLabel {
  return {
    id,
    displayName: id,
    exportName: id,
    color: "#1677ff",
    tool: "rectangle",
    attributes,
    keypointAttributes: [],
    constraintMode: "standard",
    constraints: {
      length: ["", ""],
      width: ["", ""],
      area: ["", ""],
      points: ["", ""],
    },
  };
}
const choices = ["a", "b"].map((value) => ({
  id: value,
  displayName: value,
  exportName: value,
  value,
  description: "",
  isDefault: value === "a",
}));
const objectLabel = label("product", [
  attribute("text", "text", { defaultValue: "initial" }),
  attribute("number", "number", { min: 0, max: 10, defaultValue: 0 }),
  attribute("boolean", "boolean", { defaultValue: false }),
  attribute("date", "date", { defaultValue: "2026-10-21" }),
  attribute("enum", "enum", { children: choices }),
  attribute("multi", "enum", { children: choices, optionsMultiple: true }),
  attribute("json", "json", { required: false }),
  attribute("readonly", "text", { readonly: true, defaultValue: "fixed" }),
]);
const template: WorkbenchTemplate = {
  name: "template",
  labels: [objectLabel, label("basket")],
  globalLabels: [
    label("global", [
      attribute("global-note", "text", { required: false }),
      attribute("global-json", "json", { required: false }),
    ]),
  ],
  modelMatchingEnabled: false,
  modelLabelMatches: [],
};

/** Flush controlled props and Ant's deferred input rendering. */
async function flush(): Promise<void> {
  await nextTick();
  await nextTick();
}
/** Each mount owns an isolated locale; shared production locale registration is untouched. */
function locale() {
  return createI18n({
    legacy: false,
    locale: "zh-CN",
    messages: { "zh-CN": { embodiedWorkbench: { nextUi: inspectorMessages } } },
  });
}
/** Native input interactions exercise Ant controls instead of inspecting Vue source text. */
async function input(
  container: HTMLElement,
  selector: string,
  value: string,
): Promise<void> {
  const node = container.querySelector<HTMLInputElement | HTMLTextAreaElement>(
    selector,
  );
  expect(node, selector).not.toBeNull();
  node!.value = value;
  node!.dispatchEvent(new Event("input", { bubbles: true }));
  node!.dispatchEvent(new Event("change", { bubbles: true }));
  await flush();
}
/** Open a real Ant select and choose a rendered option from its portal. */
async function select(
  container: HTMLElement,
  selector: string,
  option: string,
): Promise<void> {
  const trigger = container.querySelector<HTMLElement>(
    `${selector} .ant-select-selector`,
  );
  expect(trigger, selector).not.toBeNull();
  trigger!.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
  await flush();
  const choice = document.body.querySelector<HTMLElement>(
    `.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option[title="${option}"]`,
  );
  expect(choice, option).not.toBeNull();
  choice!.click();
  await flush();
}
/** Locate buttons by their visible purpose, including icons and formatted whitespace. */
async function click(container: HTMLElement, caption: string): Promise<void> {
  const button = [...container.querySelectorAll("button")].find(
    (node) =>
      node.textContent?.includes(caption) ||
      node.getAttribute("aria-label") === caption,
  );
  expect(button, caption).not.toBeUndefined();
  button!.click();
  await flush();
}
/** The parent accepts emitted values, allowing the form's controlled round trip to run. */
async function mountAttributes(values: AttributeValues = {}) {
  const state = shallowRef({
    values,
    locked: false,
    label: objectLabel,
    showValidation: true,
  });
  const updates: [string, AttributeValue][] = [];
  const invalidDrafts: [string, boolean][] = [];
  const container = document.createElement("div");
  document.body.append(container);
  const app = createApp(() =>
    h(TemplateAttributes, {
      ...state.value,
      onInvalidDraft: (id: string, invalid: boolean) =>
        invalidDrafts.push([id, invalid]),
      onUpdate: (id: string, value: AttributeValue) => {
        updates.push([id, value]);
        state.value = {
          ...state.value,
          values: { ...state.value.values, [id]: value },
        };
      },
    }),
  );
  app.use(Antd).use(locale()).mount(container);
  cleanup = () => {
    app.unmount();
    container.remove();
  };
  await flush();
  return { state, updates, invalidDrafts, container };
}
/** Mount all inspector views with observable parent callbacks and an unchanged episode. */
async function mountInspector(
  view: "segment" | "target" | "sample" = "segment",
) {
  const episode = structuredClone(embodiedEpisodeMock);
  const target = episode.targets[0]!;
  target.labelId = objectLabel.id;
  target.attributes = { text: "saved", number: 0, boolean: false };
  const action = episode.actions[0]!;
  action.startMs = 0;
  action.endMs = 1200;
  action.targetIds = [target.id];
  target.keyframes = [0, 1000, 2000].map((timeMs) => ({
    timeMs,
    frame: (timeMs * 30) / 1000,
    box: { x: 0, y: 0, width: 10, height: 10 },
    visible: true,
  }));
  const other = {
    ...structuredClone(target),
    id: "other",
    name: "second target",
  };
  episode.targets.push(other);
  action.targetIds.push(other.id);
  const state = shallowRef({
    episode,
    action,
    target,
    template: template as WorkbenchTemplate | null,
    view,
    unit: "seconds" as "seconds" | "frames",
    currentMs: 1000,
    locked: false,
    issues: [],
  });
  const events: { name: string; args: unknown[] }[] = [];
  const record = (name: string, ...args: unknown[]) =>
    events.push({ name, args });
  const container = document.createElement("div");
  document.body.append(container);
  const app = createApp(() =>
    h(WorkbenchInspector, {
      ...state.value,
      onAction: (patch) => record("action", patch),
      onEpisode: (patch) => record("episode", patch),
      onTarget: (patch, id) => record("target", patch, id),
      onAttribute: (...args) => record("attribute", ...args),
      onInvalidDraft: (...args) => record("invalidDraft", ...args),
      onCategory: (id, targetId) => record("category", id, targetId),
      onSelectTarget: (id) => record("selectTarget", id),
      onRemoveRecord: (id, frame) => record("removeRecord", id, frame),
      onNewObject: (id) => record("newObject", id),
      onAssociate: (...args) => record("associate", ...args),
      onInspectorView: (view) => record("inspectorView", view),
      onSeek: (ms) => record("seek", ms),
      onBack: () => record("back"),
      onBoundary: (field) => record("boundary", field),
      onLoop: () => record("loop"),
      onConfirm: () => record("confirm"),
      onRemove: () => record("remove"),
    }),
  );
  app.use(Antd).use(locale()).mount(container);
  cleanup = () => {
    app.unmount();
    container.remove();
  };
  await flush();
  return { container, state, events };
}

describe("TemplateAttributes controlled schema", () => {
  it("确认前保留输入但不展示必填或JSON错误，确认后显示并随修正消除", async () => {
    const { container, state, invalidDrafts } = await mountAttributes();
    state.value = { ...state.value, showValidation: false };
    await flush();
    await input(container, '[data-attribute-id="json"] textarea', "{");
    expect(invalidDrafts).toContainEqual(["json", true]);
    expect(container.querySelectorAll('[role="alert"]')).toHaveLength(0);
    expect(container.textContent).not.toContain("JSON 格式无效");
    state.value = { ...state.value, showValidation: true };
    await flush();
    expect(container.textContent).toContain("JSON 格式无效");
    await input(container, '[data-attribute-id="json"] textarea', "{}");
    expect(container.textContent).not.toContain("JSON 格式无效");
  });

  it("renders configured defaults without emitting and retains saved false/zero", async () => {
    const { container, updates } = await mountAttributes({
      number: 0,
      boolean: false,
      text: "saved",
    });
    expect(
      container.querySelector<HTMLInputElement>(
        '[data-attribute-id="number"] input',
      )?.value,
    ).toBe("0");
    expect(
      container.querySelector('[data-attribute-id="boolean"]')?.textContent,
    ).toContain("否");
    expect(
      container.querySelector<HTMLInputElement>(
        '[data-attribute-id="text"] input',
      )?.value,
    ).toBe("saved");
    expect(
      container.querySelector<HTMLInputElement>(
        '[data-attribute-id="date"] input',
      )?.value,
    ).toBe("2026-10-21");
    expect(
      container.querySelector<HTMLInputElement>(
        '[data-attribute-id="multi"] input',
      )?.checked,
    ).toBe(true);
    expect(container.querySelectorAll('[role="alert"]')).toHaveLength(0);
    expect(updates).toEqual([]);
  });
  it("emits typed answers for every schema type, including JSON scalars and multi enums", async () => {
    const { container, updates } = await mountAttributes();
    await input(container, '[data-attribute-id="text"] input', "edited");
    await input(container, '[data-attribute-id="number"] input', "3");
    await select(container, '[data-attribute-id="boolean"]', "是");
    await input(container, '[data-attribute-id="date"] input', "2026-10-22");
    await select(container, '[data-attribute-id="enum"]', "b");
    const multi = container.querySelectorAll<HTMLInputElement>(
      '[data-attribute-id="multi"] input',
    );
    multi[1]!.click();
    await flush();
    await input(
      container,
      '[data-attribute-id="json"] textarea',
      '{"count":0,"ok":false}',
    );
    expect(updates).toContainEqual(["text", "edited"]);
    expect(updates).toContainEqual(["number", 3]);
    expect(updates).toContainEqual(["boolean", true]);
    expect(updates).toContainEqual(["date", "2026-10-22"]);
    expect(updates).toContainEqual(["enum", "b"]);
    expect(updates).toContainEqual(["multi", ["a", "b"]]);
    expect(updates).toContainEqual(["json", { count: 0, ok: false }]);
    await input(container, '[data-attribute-id="json"] textarea', '"hello"');
    expect(updates[updates.length - 1]).toEqual(["json", "hello"]);
    expect(
      container.querySelector<HTMLTextAreaElement>(
        '[data-attribute-id="json"] textarea',
      )?.value,
    ).toBe('"hello"');
  });
  it("preserves incomplete JSON with an error and clears number to undefined", async () => {
    const { container, updates, invalidDrafts } = await mountAttributes();
    await input(container, '[data-attribute-id="json"] textarea', "{");
    expect(invalidDrafts[invalidDrafts.length - 1]).toEqual(["json", true]);
    expect(updates[updates.length - 1]).toEqual(["json", "{"]);
    expect(
      container.querySelector('[data-attribute-id="json"] [role="alert"]')
        ?.textContent,
    ).toBe("JSON 格式无效");
    await input(container, '[data-attribute-id="number"] input', "");
    expect(updates[updates.length - 1]).toEqual(["number", undefined]);
    await input(container, '[data-attribute-id="json"] textarea', "{}");
    expect(invalidDrafts[invalidDrafts.length - 1]).toEqual(["json", false]);
    expect(
      container.querySelector('[data-attribute-id="json"] [role="alert"]'),
    ).toBeNull();
  });
  it("guards readonly and locked emissions even for programmatic input events", async () => {
    const { container, updates, state } = await mountAttributes();
    await input(container, '[data-attribute-id="readonly"] input', "override");
    state.value = { ...state.value, locked: true };
    await flush();
    await input(container, '[data-attribute-id="text"] input', "override");
    expect(updates).toEqual([]);
  });
});

describe("WorkbenchInspector parent contract", () => {
  it("关联对象单选仅展示相同标签ID对象，重名的其他标签不出现", async () => {
    const { container, state } = await mountInspector("target");
    state.value = {
      ...state.value,
      episode: {
        ...state.value.episode,
        targets: [
          ...state.value.episode.targets,
          {
            ...structuredClone(state.value.target),
            id: "other-label",
            name: "异类对象",
            labelId: "basket",
            // 故意保留相同的类别文案，验证不按名称判断可关联身份。
            category: state.value.target.category,
          },
        ],
      },
    };
    await flush();
    const record = container.querySelector(".wi-object")!;
    expect(
      record.querySelector(
        '.ant-select[aria-label="关联对象"] .ant-select-selection-placeholder',
      )?.textContent,
    ).toBe("请选择");
    await select(
      container,
      '.ant-select[aria-label="关联对象"]',
      "second target · T01",
    );
    const titles = [
      ...document.body.querySelectorAll<HTMLElement>(
        ".ant-select-dropdown .ant-select-item-option",
      ),
    ].map((item) => item.title);
    expect(titles).toContain("second target · T01");
    expect(titles.some((title) => title.includes("异类对象"))).toBe(false);
    expect(titles).not.toContain("待补货包装商品 · T01");
  });
  it("对象每个绘制帧一条组合记录，播放变化不移动记录帧号", async () => {
    const { container, state, events } = await mountInspector("target");
    expect(container.querySelector(".wi-heading")).toBeNull();
    expect(container.querySelector(".wi-footer")).toBeNull();
    expect(container.querySelector(".wi-object")?.textContent).not.toContain(
      "编辑 ›",
    );
    const card = container.querySelector<HTMLElement>(".wi-object")!;
    expect(card.textContent).toContain("第 0 帧");
    state.value = { ...state.value, currentMs: 2000, unit: "seconds" };
    await flush();
    expect(card.textContent).toContain("第 0 帧");
    expect(container.querySelectorAll(".wi-object")).toHaveLength(4);
    expect(card.querySelector('[aria-label="对象名称"]')).not.toBeNull();
    expect(card.querySelector('[aria-label="对象标签"]')).not.toBeNull();
    expect(card.querySelector('[aria-label="关联对象"]')).not.toBeNull();
    expect(card.querySelector('[aria-label="补充当前帧框"]')).toBeNull();
    const remove = card.querySelector<HTMLButtonElement>(
      'button[aria-label="删除标注记录"]',
    )!;
    expect(remove.querySelector('[data-icon="delete"]')).not.toBeNull();
    remove.click();
    await flush();
    expect(events).toContainEqual({
      name: "removeRecord",
      args: [state.value.target.id, 0],
    });
  });

  it("移除无模版绑定的补充字段，片段确认入口仍可用", async () => {
    const { container } = await mountInspector();
    expect(container.querySelector('[aria-label="可见性"]')).toBeNull();
    expect(container.querySelector('[aria-label="人工置信度"]')).toBeNull();
    expect(
      container.querySelector('[aria-label="推断说明（选填）"]'),
    ).toBeNull();
    expect(container.textContent).not.toContain("补充标注与不确定性");
    expect(container.querySelector(".wi-footer button")).not.toBeNull();
  });

  it("renders formal fields and optional multi-object controls with exact event identities", async () => {
    const { container, state, events } = await mountInspector();
    for (const title of ["动作标签", "操作主体", "操作结果", "动作描述"])
      expect(container.textContent).toContain(title);
    expect(container.querySelectorAll(".wi-object")).toHaveLength(0);
    const tab = [
      ...container.querySelectorAll<HTMLElement>('[role="tab"]'),
    ].find((item) => item.textContent === "画面对象")!;
    tab.click();
    await flush();
    expect(events).toContainEqual({ name: "inspectorView", args: ["target"] });
    state.value = { ...state.value, view: "target" };
    await flush();
    expect(container.querySelectorAll(".wi-object")).toHaveLength(4);
    await click(container, "第 0 帧");
    await click(container, "删除标注记录");
    container.querySelector<HTMLButtonElement>(".wi-label-option")!.click();
    await flush();
    expect(events).toContainEqual({
      name: "selectTarget",
      args: [state.value.target.id],
    });
    expect(events).toContainEqual({
      name: "removeRecord",
      args: [state.value.target.id, 0],
    });
    expect(events).toContainEqual({
      name: "newObject",
      args: [objectLabel.id],
    });
    state.value = {
      ...state.value,
      action: { ...state.value.action, targetIds: [] },
    };
    await flush();
    expect(container.textContent).toContain("当前片段无画面对象");
  });
  it("switches units without edits, emits frame time and captures boundary via parent", async () => {
    const { container, state, events } = await mountInspector();
    state.value = { ...state.value, unit: "frames" };
    await flush();
    expect(events).toEqual([]);
    await input(container, '[data-field="startMs"] input', "2");
    expect(events).toContainEqual({
      name: "action",
      args: [{ startMs: 2000 / 30 }],
    });
    await click(container, "用当前帧设置终点");
    expect(events).toContainEqual({ name: "boundary", args: ["endMs"] });
    state.value = { ...state.value, unit: "seconds" };
    await flush();
    await input(container, '[data-field="endMs"] input', "1.123");
    expect(events).toContainEqual({ name: "action", args: [{ endMs: 1123 }] });
  });
  it("requests category confirmation without changing the target and shows only current-action frames", async () => {
    const { container, state, events } = await mountInspector("target");
    await select(container, '[data-field="labelId"]', "basket");
    expect(events).toContainEqual({
      name: "category",
      args: ["basket", state.value.target.id],
    });
    expect(events.some((event) => event.name === "target")).toBe(false);
    expect(state.value.target.labelId).toBe("product");
    expect(container.querySelectorAll(".wi-object")).toHaveLength(4);
    await click(container, "第 30 帧");
    expect(events).toContainEqual({ name: "seek", args: [1000] });
    expect(container.textContent).toContain("关联对象");
    await input(
      container,
      '[data-attribute-id="text"] input',
      "new object value",
    );
    expect(events).toContainEqual({
      name: "attribute",
      args: [
        "target",
        "product",
        "text",
        "new object value",
        state.value.target.id,
      ],
    });
  });
  it("renders globals once in sample and emits complete global field scope", async () => {
    const { container, events } = await mountInspector("sample");
    expect(
      container.querySelectorAll('[data-attribute-id="global-note"]'),
    ).toHaveLength(1);
    expect(
      container.querySelector(
        '[data-field="globalAttributes.global.global-note"]',
      ),
    ).not.toBeNull();
    await input(
      container,
      '[data-attribute-id="global-note"] input',
      "sample answer",
    );
    expect(events).toContainEqual({
      name: "attribute",
      args: ["global", "global", "global-note", "sample answer"],
    });
    await input(
      container,
      '[data-field="taskDescription"] textarea',
      "changed task",
    );
    expect(events).toContainEqual({
      name: "episode",
      args: [{ taskDescription: "changed task" }],
    });
  });
  it("forwards invalid raw JSON with stable owner keys and clears validity only on correction", async () => {
    const { container, events, state } = await mountInspector("target");
    await input(container, '[data-attribute-id="json"] textarea', "{");
    const key = `target:${state.value.target.id}:product:json`;
    expect(events).toContainEqual({ name: "invalidDraft", args: [key, true] });
    expect(events).toContainEqual({
      name: "attribute",
      args: ["target", "product", "json", "{", state.value.target.id],
    });
    state.value = { ...state.value, view: "sample" };
    await flush();
    expect(events).not.toContainEqual({
      name: "invalidDraft",
      args: [key, false],
    });
    await input(container, '[data-attribute-id="global-json"] textarea', "{");
    expect(events).toContainEqual({
      name: "invalidDraft",
      args: ["global:global:global-json", true],
    });
    await input(container, '[data-attribute-id="global-json"] textarea', "{}");
    expect(events).toContainEqual({
      name: "invalidDraft",
      args: ["global:global:global-json", false],
    });
    state.value = { ...state.value, view: "target" };
    await flush();
    await input(
      container,
      '[data-attribute-id="json"] textarea',
      '"valid string"',
    );
    expect(events).toContainEqual({ name: "invalidDraft", args: [key, false] });
    expect(events).toContainEqual({
      name: "attribute",
      args: [
        "target",
        "product",
        "json",
        "valid string",
        state.value.target.id,
      ],
    });
    state.value = {
      ...state.value,
      target: { ...state.value.target, id: "other" },
    };
    await flush();
    await input(
      container,
      '.wi-object[data-target-id="other"] [data-attribute-id="json"] textarea',
      "{",
    );
    expect(events).toContainEqual({
      name: "invalidDraft",
      args: ["target:other:product:json", true],
    });
  });
  it("keeps navigation and frame seeking available after locking all edits", async () => {
    const { container, events, state } = await mountInspector("target");
    state.value = { ...state.value, locked: true };
    await flush();
    await input(container, '[data-field="name"] input', "override");
    await input(container, '[data-attribute-id="text"] input', "override");
    await click(container, "删除标注记录");
    expect(events).toEqual([]);
    await click(container, "第 30 帧");
    const tab = [
      ...container.querySelectorAll<HTMLElement>('[role="tab"]'),
    ].find((item) => item.textContent === "操作片段")!;
    tab.click();
    await flush();
    expect(events).toEqual([
      { name: "selectTarget", args: [state.value.target.id] },
      { name: "seek", args: [1000] },
      { name: "inspectorView", args: ["segment"] },
    ]);
  });
});
