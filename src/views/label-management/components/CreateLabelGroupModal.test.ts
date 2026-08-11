import { createApp, h, nextTick, type Component } from "vue";

import { createPinia } from "pinia";
import { createI18n } from "vue-i18n";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { LabelTreeNodeInput } from "@/api/label";
import zhCN from "@/locales/messages/zh-CN";

const apiMocks = vi.hoisted(() => ({
  createLabelTreeNodeApi: vi.fn(),
  getLabelTreeNodeListApi: vi.fn(),
}));

vi.mock("@/api/label", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/api/label")>();
  return {
    ...actual,
    createLabelTreeNodeApi: apiMocks.createLabelTreeNodeApi,
    getLabelTreeNodeListApi: apiMocks.getLabelTreeNodeListApi,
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

import CreateLabelGroupModal from "./CreateLabelGroupModal.vue";

const mountedApps: Array<() => void> = [];

afterEach(() => {
  mountedApps.splice(0).forEach((unmount) => unmount());
  apiMocks.createLabelTreeNodeApi.mockReset();
  apiMocks.getLabelTreeNodeListApi.mockReset();
});

describe("CreateLabelGroupModal", () => {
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
    const app = createApp({
      render: () =>
        h(CreateLabelGroupModal as Component, {
          createGroupVisible: true,
          nodeId: "label-child",
          onCreated: (node: unknown) => emitted.push(node),
        }),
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
});
