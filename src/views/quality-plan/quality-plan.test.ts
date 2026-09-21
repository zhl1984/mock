/* eslint-disable vue/one-component-per-file */
import { createApp, h, nextTick, type App } from "vue";
import { createI18n } from "vue-i18n";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { QualityPlan } from "@/api/quality-plan";
import zhCN from "@/locales/messages/zh-CN";

const apiMocks = vi.hoisted(() => ({
  getQualityPlanListApi: vi.fn(),
  getQualityPlanDetailApi: vi.fn(),
  createQualityPlanApi: vi.fn(),
  updateQualityPlanApi: vi.fn(),
  deleteQualityPlanApi: vi.fn(),
}));
const storeMocks = vi.hoisted(() => ({ refresh: vi.fn() }));
const modalMocks = vi.hoisted(() => ({ confirm: vi.fn() }));

vi.mock("@/api/quality-plan", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/api/quality-plan")>();
  return { ...actual, ...apiMocks };
});

vi.mock("@/stores/quality-plan", () => ({
  useQualityPlanStore: () => ({ refresh: storeMocks.refresh }),
}));

vi.mock("ant-design-vue", () => ({
  Modal: modalMocks,
  message: { error: vi.fn(), success: vi.fn() },
}));

vi.mock("ant-design-vue/es", async () => {
  const { defineComponent, h } = await import("vue");
  const passthrough = (name: string) =>
    defineComponent({
      name,
      setup(_, { slots }) {
        return () => h("div", { class: name }, slots.default?.());
      },
    });
  const input = (name: string, tag: "input" | "textarea") =>
    defineComponent({
      name,
      props: { disabled: Boolean, value: { type: null, default: undefined } },
      emits: ["update:value", "change"],
      setup(props, { emit, slots }) {
        return () =>
          h(
            tag,
            {
              disabled: props.disabled,
              type: name.includes("Number") ? "number" : undefined,
              value: props.value as string | number | undefined,
              onChange: (event: Event) => {
                const value = (event.target as HTMLInputElement).value;
                emit("update:value", value);
                emit("change", value);
              },
              onInput: (event: Event) =>
                emit("update:value", (event.target as HTMLInputElement).value),
            },
            slots.default?.(),
          );
      },
    });
  const select = defineComponent({
    name: "ASelect",
    props: { disabled: Boolean, value: { type: String, default: "" } },
    emits: ["update:value", "change"],
    setup(props, { emit, slots }) {
      return () =>
        h(
          "select",
          {
            disabled: props.disabled,
            value: props.value,
            onChange: (event: Event) => {
              const value = (event.target as HTMLSelectElement).value;
              emit("update:value", value);
              emit("change", value);
            },
          },
          slots.default?.(),
        );
    },
  });
  const selectOption = defineComponent({
    name: "ASelectOption",
    props: { value: { type: String, default: "" } },
    setup(props, { slots }) {
      return () => h("option", { value: props.value }, slots.default?.());
    },
  });
  const modal = defineComponent({
    name: "AModal",
    props: { open: Boolean },
    setup(props, { slots }) {
      return () =>
        props.open
          ? h("section", { class: "modal-stub" }, [
              slots.default?.(),
              slots.footer?.(),
            ])
          : null;
    },
  });
  return {
    Button: defineComponent({
      name: "AButton",
      props: { disabled: Boolean },
      emits: ["click"],
      setup(props, { emit, slots }) {
        return () =>
          h(
            "button",
            {
              disabled: props.disabled,
              onClick: (event: MouseEvent) => emit("click", event),
            },
            [slots.icon?.(), slots.default?.()],
          );
      },
    }),
    Card: defineComponent({
      name: "ACard",
      setup(_, { slots }) {
        return () =>
          h("section", { class: "quality-plan-level-card" }, [
            h("header", slots.title?.()),
            slots.extra?.(),
            slots.default?.(),
          ]);
      },
    }),
    Col: passthrough("ACol"),
    Form: defineComponent({
      name: "AForm",
      props: { disabled: Boolean },
      setup(_, { expose, slots }) {
        expose({
          validateFields: () => Promise.resolve(),
          clearValidate: () => undefined,
        });
        return () => h("form", slots.default?.());
      },
    }),
    FormItem: passthrough("AFormItem"),
    Input: input("AInput", "input"),
    InputNumber: input("AInputNumber", "input"),
    InputTextArea: input("ATextarea", "textarea"),
    Textarea: input("ATextarea", "textarea"),
    Row: passthrough("ARow"),
    Select: select,
    SelectOption: selectOption,
    Spin: passthrough("ASpin"),
    Tooltip: passthrough("ATooltip"),
    Modal: modal,
  };
});

vi.mock("@ant-design/icons-vue", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@ant-design/icons-vue")>();
  return {
    ...actual,
    DeleteOutlined: () => h("span", { "data-icon": "delete" }),
    PlusOutlined: () => h("span", { "data-icon": "plus" }),
    SearchOutlined: () => h("span", { "data-icon": "search" }),
  };
});

import QualityPlanModal from "./components/QualityPlanModal.vue";

const mountedApps: App[] = [];

function mountModal(
  mode: "create" | "view" | "edit",
  plan: QualityPlan | null = null,
  page = false,
): HTMLDivElement {
  const container = document.createElement("div");
  document.body.append(container);
  const app = createApp(QualityPlanModal, {
    open: true,
    page,
    mode,
    plan,
    detailLoading: false,
    submitting: false,
  });
  app.use(
    createI18n({ legacy: false, locale: "zh-CN", messages: { "zh-CN": zhCN } }),
  );
  app.mount(container);
  mountedApps.push(app);
  return container;
}

async function flushView() {
  await nextTick();
  await Promise.resolve();
  await nextTick();
}

beforeEach(() => {
  modalMocks.confirm.mockReset();
  modalMocks.confirm.mockImplementation(({ onOk }: { onOk?: () => void }) =>
    onOk?.(),
  );
});

afterEach(() => {
  mountedApps.splice(0).forEach((app) => app.unmount());
  document.body.innerHTML = "";
  vi.clearAllMocks();
});

describe("quality plan modal", () => {
  it("新建页面保留层级操作与底部按钮，不再显示弹窗", async () => {
    const container = mountModal("create", null, true);
    expect(container.querySelector(".modal-stub")).toBeNull();
    expect(container.textContent).toContain("新建方案");
    const add = [
      ...container.querySelectorAll<HTMLButtonElement>("button"),
    ].find((button) => button.textContent?.includes("增加一级"));
    add?.click();
    await flushView();
    expect(container.textContent).toContain("第2级");
    expect(container.querySelector(".afp-actions")?.textContent).toContain(
      "取消",
    );
    expect(container.querySelectorAll("select")).toHaveLength(6);
  });

  it("starts create mode with one initial inspection level", () => {
    const container = mountModal("create");
    expect(
      [...container.querySelectorAll<HTMLInputElement>("input")].some(
        (input) => input.value === "初检",
      ),
    ).toBe(true);
    expect(container.querySelectorAll(".quality-plan-level-card")).toHaveLength(
      1,
    );
  });

  it("appends the next level and keeps at least one level", async () => {
    const container = mountModal("create");
    container.querySelector<HTMLButtonElement>("button")?.click();
    await flushView();

    expect(container.querySelectorAll(".quality-plan-level-card")).toHaveLength(
      2,
    );
    expect(container.textContent).toContain("第2级");
    const removeButtons = container.querySelectorAll<HTMLButtonElement>(
      '[aria-label="删除本级"]',
    );
    expect(removeButtons).toHaveLength(2);
    removeButtons[0]?.click();
    await flushView();
    expect(container.querySelectorAll(".quality-plan-level-card")).toHaveLength(
      1,
    );
    expect(modalMocks.confirm).toHaveBeenCalledTimes(1);
    expect(
      container.querySelector<HTMLButtonElement>('[aria-label="删除本级"]')
        ?.disabled,
    ).toBe(true);
  });

  it("links scope and sample rate", async () => {
    const container = mountModal("create");
    const scope = container.querySelector<HTMLSelectElement>("select");
    expect(scope).not.toBeNull();
    if (!scope) return;

    scope.value = "sample";
    scope.dispatchEvent(new Event("change", { bubbles: true }));
    await flushView();
    const sampleRate = container.querySelector<HTMLInputElement>(
      "input[type='number']",
    );
    expect(sampleRate?.value).toBe("");

    scope.value = "full";
    scope.dispatchEvent(new Event("change", { bubbles: true }));
    await flushView();
    expect(sampleRate?.value).toBe("100");
    expect(sampleRate?.disabled).toBe(true);
  });

  it.each([false, true])(
    "disables fields and hides mutation controls in view mode (page=%s)",
    (page) => {
      const container = mountModal(
        "view",
        {
          id: 1,
          name: "方案",
          description: "描述",
          levels: [
            {
              id: 2,
              draftKey: "level-2",
              name: "初检",
              levelOrder: 1,
              scope: "full",
              sampleRate: 100,
              executionMode: "single",
              assignmentMode: "automatic",
            },
          ],
        },
        page,
      );
      expect(container.querySelector<HTMLInputElement>("input")?.value).toBe(
        "方案",
      );
      expect(container.textContent).not.toContain("增加一级");
      expect(container.querySelector('[aria-label="删除本级"]')).toBeNull();
      expect(container.querySelector<HTMLInputElement>("input")?.disabled).toBe(
        true,
      );
      expect(container.textContent).toContain(page ? "返回列表" : "关闭");
    },
  );
});
