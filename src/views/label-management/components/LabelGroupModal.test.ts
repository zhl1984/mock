import { createApp, nextTick, type Component } from "vue";

import { createPinia } from "pinia";
import { createI18n } from "vue-i18n";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { LabelTreeNodeInput, LabelTreeNodeUpdate } from "@/api/label";
import zhCN from "@/locales/messages/zh-CN";

const apiMocks = vi.hoisted(() => ({
  createLabelTreeNodeApi: vi.fn(),
  getLabelTreeNodeListApi: vi.fn(),
  updateLabelTreeNodeApi: vi.fn(),
}));

vi.mock("@/api/label", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/api/label")>();
  return {
    ...actual,
    createLabelTreeNodeApi: apiMocks.createLabelTreeNodeApi,
    getLabelTreeNodeListApi: apiMocks.getLabelTreeNodeListApi,
    updateLabelTreeNodeApi: apiMocks.updateLabelTreeNodeApi,
  };
});

vi.mock("ant-design-vue", () => ({
  message: { error: vi.fn(), success: vi.fn() },
}));

vi.mock("ant-design-vue/es", async () => {
  const { h } = await import("vue");
  const passthrough = (name: string) => ({
    name,
    setup(_, { slots }) {
      return () => h("div", slots.default?.());
    },
  });

  return {
    Cascader: {
      name: "ACascader",
      props: {
        allowClear: { type: Boolean, default: true },
        options: Array,
        showSearch: Boolean,
        value: Array,
      },
      emits: ["update:value"],
      setup(props) {
        return () =>
          h("div", {
            "data-cascader-allow-clear": String(props.allowClear),
            "data-cascader-options": JSON.stringify(props.options),
            "data-cascader-show-search": String(props.showSearch),
            "data-cascader-value": JSON.stringify(props.value),
          });
      },
    },
    Form: {
      name: "AForm",
      props: { model: Object },
      setup(props, { expose, slots }) {
        expose({
          clearValidate: () => undefined,
          validate: async () => {
            const model = props.model as {
              name?: string;
              parentPath?: unknown[];
            };

            if (!model.name?.trim() || !model.parentPath?.length) {
              throw { errorFields: [] };
            }
          },
        });
        return () => h("form", slots.default?.());
      },
    },
    FormItem: passthrough("AFormItem"),
    Input: {
      name: "AInput",
      props: { value: String },
      emits: ["update:value"],
      setup(props, { emit }) {
        return () =>
          h("input", {
            value: props.value,
            onInput: (event: Event) =>
              emit("update:value", (event.target as HTMLInputElement).value),
          });
      },
    },
    Modal: {
      name: "AModal",
      props: { open: Boolean },
      emits: ["cancel", "ok", "update:open"],
      setup(props, { emit, slots }) {
        return () =>
          props.open
            ? h("div", { "data-modal": "true" }, [
                slots.title?.(),
                slots.default?.(),
                h("button", { "data-ok": "true", onClick: () => emit("ok") }),
              ])
            : null;
      },
    },
    Textarea: {
      name: "ATextarea",
      props: { value: String },
      emits: ["update:value"],
      setup(props, { emit }) {
        return () =>
          h("textarea", {
            value: props.value,
            onInput: (event: Event) =>
              emit("update:value", (event.target as HTMLTextAreaElement).value),
          });
      },
    },
  };
});

import LabelGroupModal from "./LabelGroupModal.vue";

const mountedApps: Array<() => void> = [];

/** 创建弹窗测试应用，避免每个用例重复声明根组件。 */
function createModalTestApp(
  component: Component,
  props: Record<string, unknown>,
) {
  return createApp(component, props);
}

afterEach(() => {
  mountedApps.splice(0).forEach((unmount) => unmount());
  apiMocks.createLabelTreeNodeApi.mockReset();
  apiMocks.getLabelTreeNodeListApi.mockReset();
  apiMocks.updateLabelTreeNodeApi.mockReset();
});

describe("LabelGroupModal", () => {
  it("derives the selected label parent and group options before creation", async () => {
    const nodes = [
      {
        description: "",
        id: "group-root",
        name: "根分组",
        pid: null,
        type: "group" as const,
      },
      {
        description: "",
        id: "group-child",
        name: "子分组",
        pid: "group-root",
        type: "group" as const,
      },
      {
        code: "LABEL_CHILD",
        description: "",
        id: "label-child",
        name: "标签",
        pid: "group-child",
        type: "label" as const,
      },
    ];
    const created = {
      description: "说明",
      id: "group-new",
      name: "新分组",
      pid: "group-child",
      type: "group" as const,
    };
    apiMocks.getLabelTreeNodeListApi
      .mockResolvedValueOnce(nodes)
      .mockResolvedValueOnce([...nodes, created]);
    apiMocks.createLabelTreeNodeApi.mockResolvedValue(created);
    const emitted: unknown[] = [];
    const container = document.createElement("div");
    const app = createModalTestApp(LabelGroupModal as Component, {
      groupVisible: true,
      mode: "create",
      nodeId: "label-child",
      onSaved: (node: unknown) => emitted.push(node),
    });
    app.use(
      createI18n({
        legacy: false,
        locale: "zh-CN",
        messages: { "zh-CN": zhCN },
      }),
    );
    app.use(createPinia());
    app.mount(container);
    mountedApps.push(() => app.unmount());
    await nextTick();
    await new Promise((resolve) => setTimeout(resolve, 0));
    await nextTick();

    expect(
      container
        .querySelector("[data-cascader-value]")
        ?.getAttribute("data-cascader-value"),
    ).toBe('["group-root","group-child"]');
    expect(
      container
        .querySelector("[data-cascader-options]")
        ?.getAttribute("data-cascader-options"),
    ).not.toContain("label-child");
    expect(
      container
        .querySelector("[data-cascader-allow-clear]")
        ?.getAttribute("data-cascader-allow-clear"),
    ).toBe("false");
    expect(
      container
        .querySelector("[data-cascader-show-search]")
        ?.getAttribute("data-cascader-show-search"),
    ).toBe("true");

    const input = container.querySelector("input");
    const textarea = container.querySelector("textarea");
    if (!input || !textarea) throw new Error("Expected create group fields");
    input.value = "  新分组  ";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    textarea.value = "  说明  ";
    textarea.dispatchEvent(new Event("input", { bubbles: true }));
    container.querySelector<HTMLButtonElement>("[data-ok]")?.click();
    await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 0));
    await nextTick();

    expect(apiMocks.createLabelTreeNodeApi).toHaveBeenCalledWith({
      description: "说明",
      name: "新分组",
      pid: "group-child",
      type: "group",
    } satisfies LabelTreeNodeInput);
    expect(apiMocks.getLabelTreeNodeListApi).toHaveBeenCalledTimes(2);
    expect(emitted).toEqual([created]);
  });

  it("backfills and updates an existing group", async () => {
    const nodes = [
      {
        description: "",
        id: "group-root",
        name: "根分组",
        pid: null,
        type: "group" as const,
      },
      {
        description: "原说明",
        id: "group-child",
        name: "原分组",
        pid: "group-root",
        type: "group" as const,
      },
      {
        description: "",
        id: "group-target",
        name: "目标分组",
        pid: null,
        type: "group" as const,
      },
    ];
    const updated = {
      ...nodes[1],
      description: "编辑后的说明",
      name: "编辑后的分组",
      pid: "group-target",
    };
    apiMocks.getLabelTreeNodeListApi
      .mockResolvedValueOnce(nodes)
      .mockResolvedValueOnce([nodes[0], nodes[2], updated]);
    apiMocks.updateLabelTreeNodeApi.mockResolvedValue(updated);
    const emitted: unknown[] = [];
    const container = document.createElement("div");
    const app = createModalTestApp(LabelGroupModal as Component, {
      groupVisible: true,
      mode: "edit",
      nodeId: "group-child",
      onSaved: (node: unknown) => emitted.push(node),
    });
    app.use(createPinia());
    app.use(
      createI18n({
        legacy: false,
        locale: "zh-CN",
        messages: { "zh-CN": zhCN },
      }),
    );
    app.mount(container);
    mountedApps.push(() => app.unmount());
    await new Promise((resolve) => setTimeout(resolve, 0));
    await nextTick();

    expect(container.textContent).toContain("编辑分组");
    const input = container.querySelector("input");
    const textarea = container.querySelector("textarea");
    if (!input || !textarea) throw new Error("Expected edit group fields");
    expect(input.value).toBe("原分组");
    expect(textarea.value).toBe("原说明");
    expect(
      container
        .querySelector("[data-cascader-value]")
        ?.getAttribute("data-cascader-value"),
    ).toBe('["group-root"]');

    input.value = "  编辑后的分组  ";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    textarea.value = "  编辑后的说明  ";
    textarea.dispatchEvent(new Event("input", { bubbles: true }));
    container.querySelector<HTMLButtonElement>("[data-ok]")?.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    await nextTick();

    expect(apiMocks.updateLabelTreeNodeApi).toHaveBeenCalledWith(
      "group-child",
      {
        description: "编辑后的说明",
        name: "编辑后的分组",
        pid: "group-root",
      } satisfies LabelTreeNodeUpdate,
    );
    expect(emitted).toEqual([updated]);
  });
});
