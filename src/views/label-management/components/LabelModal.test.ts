import { createApp, nextTick, type Component } from "vue";

import { createPinia } from "pinia";
import { createI18n } from "vue-i18n";
import { afterEach, describe, expect, it, vi } from "vitest";

import type {
  LabelTreeNode,
  LabelTreeNodeInput,
  LabelTreeNodeUpdate,
} from "@/api/label";
import zhCN from "@/locales/messages/zh-CN";

const apiMocks = vi.hoisted(() => ({
  createLabelTreeNodeApi: vi.fn(),
  getLabelTreeNodeListApi: vi.fn<() => Promise<LabelTreeNode[]>>(),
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

vi.mock("@ant-design/icons-vue", async () => {
  const { h } = await import("vue");
  return { TagOutlined: () => h("span", { "data-icon": "tag" }) };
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
      props: { options: Array, value: Array },
      emits: ["update:value"],
      setup(props) {
        return () =>
          h("div", {
            "data-cascader-options": JSON.stringify(props.options),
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
              code?: string;
              name?: string;
              parentPath?: unknown[];
            };

            if (
              !model.name?.trim() ||
              !model.code?.trim() ||
              !model.parentPath?.length
            ) {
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
      emits: ["cancel", "ok"],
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

import LabelModal from "./LabelModal.vue";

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

describe("LabelModal", () => {
  it("creates a label in the selected group and refreshes the store", async () => {
    const nodes: LabelTreeNode[] = [
      {
        description: "",
        id: "group-root",
        name: "根分组",
        pid: null,
        type: "group",
      },
      {
        description: "",
        id: "group-child",
        name: "子分组",
        pid: "group-root",
        type: "group",
      },
    ];
    const created = {
      code: "ct_nodule",
      description: "标签说明",
      id: "label-new",
      name: "结节",
      pid: "group-child",
      type: "label" as const,
    };
    apiMocks.getLabelTreeNodeListApi
      .mockResolvedValueOnce(nodes)
      .mockResolvedValueOnce([...nodes, created]);
    apiMocks.createLabelTreeNodeApi.mockResolvedValue(created);
    const emitted: unknown[] = [];
    const container = document.createElement("div");
    const app = createModalTestApp(LabelModal as Component, {
      labelVisible: true,
      mode: "create",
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

    expect(
      container
        .querySelector("[data-cascader-value]")
        ?.getAttribute("data-cascader-value"),
    ).toBe('["group-root","group-child"]');

    const inputs = container.querySelectorAll("input");
    const textarea = container.querySelector("textarea");
    if (inputs.length !== 2 || !textarea) {
      throw new Error("Expected create label fields");
    }
    inputs[0]!.value = "  结节  ";
    inputs[0]!.dispatchEvent(new Event("input", { bubbles: true }));
    inputs[1]!.value = "  ct_nodule  ";
    inputs[1]!.dispatchEvent(new Event("input", { bubbles: true }));
    textarea.value = "  标签说明  ";
    textarea.dispatchEvent(new Event("input", { bubbles: true }));
    container.querySelector<HTMLButtonElement>("[data-ok]")?.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    await nextTick();

    expect(apiMocks.createLabelTreeNodeApi).toHaveBeenCalledWith({
      code: "ct_nodule",
      description: "标签说明",
      name: "结节",
      pid: "group-child",
      type: "label",
    } satisfies LabelTreeNodeInput);
    expect(apiMocks.getLabelTreeNodeListApi).toHaveBeenCalledTimes(2);
    expect(emitted).toEqual([created]);
  });

  it("backfills and updates an existing label", async () => {
    const nodes: LabelTreeNode[] = [
      {
        description: "",
        id: "group-root",
        name: "根分组",
        pid: null,
        type: "group",
      },
      {
        description: "",
        id: "group-child",
        name: "子分组",
        pid: "group-root",
        type: "group",
      },
      {
        code: "OLD_CODE",
        description: "原说明",
        id: "label-child",
        name: "原标签",
        pid: "group-child",
        type: "label",
      },
    ];
    const updated = {
      ...nodes[2],
      code: "EDITED_LABEL",
      description: "编辑后的说明",
      name: "编辑后的标签",
    };
    apiMocks.getLabelTreeNodeListApi
      .mockResolvedValueOnce(nodes)
      .mockResolvedValueOnce([nodes[0], nodes[1], updated]);
    apiMocks.updateLabelTreeNodeApi.mockResolvedValue(updated);
    const emitted: unknown[] = [];
    const container = document.createElement("div");
    const app = createModalTestApp(LabelModal as Component, {
      labelVisible: true,
      mode: "edit",
      nodeId: "label-child",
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

    expect(container.textContent).toContain("编辑标签");
    const inputs = container.querySelectorAll("input");
    const textarea = container.querySelector("textarea");
    if (inputs.length !== 2 || !textarea) {
      throw new Error("Expected edit label fields");
    }
    expect(inputs[0]!.value).toBe("原标签");
    expect(inputs[1]!.value).toBe("OLD_CODE");
    expect(textarea.value).toBe("原说明");
    expect(
      container
        .querySelector("[data-cascader-value]")
        ?.getAttribute("data-cascader-value"),
    ).toBe('["group-root","group-child"]');

    inputs[0]!.value = "  编辑后的标签  ";
    inputs[0]!.dispatchEvent(new Event("input", { bubbles: true }));
    inputs[1]!.value = "  EDITED_LABEL  ";
    inputs[1]!.dispatchEvent(new Event("input", { bubbles: true }));
    textarea.value = "  编辑后的说明  ";
    textarea.dispatchEvent(new Event("input", { bubbles: true }));
    container.querySelector<HTMLButtonElement>("[data-ok]")?.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    await nextTick();

    expect(apiMocks.updateLabelTreeNodeApi).toHaveBeenCalledWith(
      "label-child",
      {
        code: "EDITED_LABEL",
        description: "编辑后的说明",
        name: "编辑后的标签",
        pid: "group-child",
      } satisfies LabelTreeNodeUpdate,
    );
    expect(emitted).toEqual([updated]);
  });
});
