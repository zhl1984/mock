import { createApp, nextTick } from "vue";

import { createI18n } from "vue-i18n";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { LabelAttribute } from "@/api/label";
import zhCN from "@/locales/messages/zh-CN";

const apiMocks = vi.hoisted(() => ({ save: vi.fn() }));
const storeMocks = vi.hoisted(() => ({
  initialize: vi.fn(),
  status: "uninitialized",
  tools: [],
}));
const uiMocks = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn() }));

vi.mock("@/api/label", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/api/label")>();
  return { ...actual, saveLabelPropertyToolBindingsApi: apiMocks.save };
});

vi.mock("@/stores/annotation-tool", () => ({
  useAnnotationToolStore: () => storeMocks,
}));

vi.mock("ant-design-vue", () => ({ message: uiMocks }));

vi.mock("@ant-design/icons-vue", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@ant-design/icons-vue")>();
  const { h } = await import("vue");
  return { ...actual, LinkOutlined: () => h("span", "link") };
});

vi.mock("ant-design-vue/es", async () => {
  const { h } = await import("vue");
  const passthrough = (name: string) => ({
    name,
    setup(_: unknown, { slots }: { slots: Record<string, () => unknown> }) {
      return () => h("div", slots.default?.());
    },
  });

  return {
    Button: passthrough("AButton"),
    Checkbox: passthrough("ACheckbox"),
    Empty: {
      name: "AEmpty",
      props: { description: String },
      setup(props: { description: string }) {
        return () => h("div", props.description);
      },
    },
    Modal: {
      name: "AModal",
      props: {
        okButtonProps: { type: Object, default: () => ({}) },
        open: Boolean,
      },
      emits: ["ok"],
      setup(
        props: { okButtonProps: { disabled?: boolean }; open: boolean },
        {
          emit,
          slots,
        }: {
          emit: (event: "ok") => void;
          slots: Record<string, () => unknown>;
        },
      ) {
        return () =>
          props.open
            ? h("div", [
                slots.title?.(),
                slots.default?.(),
                h(
                  "button",
                  {
                    "data-modal-save": "true",
                    disabled: props.okButtonProps.disabled,
                    onClick: () => emit("ok"),
                  },
                  "save",
                ),
              ])
            : null;
      },
    },
    Select: passthrough("ASelect"),
    SelectOption: passthrough("ASelectOption"),
    Spin: passthrough("ASpin"),
  };
});

import LabelPropertyToolAssociationModal from "./LabelPropertyToolAssociationModal.vue";

const property: LabelAttribute = {
  id: 21,
  attributeName: "长径",
  attributeDescription: null,
  sortOrder: 1,
  toolBindings: [],
  config: {
    valueType: "NUMBER",
    defaultValue: null,
    readOnly: false,
    required: false,
    constraint: {},
  },
};

const mountedApps: Array<() => void> = [];

/** Mount the real association modal with only its network/store boundaries mocked. */
function mountModal(): HTMLDivElement {
  const container = document.createElement("div");
  const app = createApp(LabelPropertyToolAssociationModal, {
    labelId: 2,
    open: true,
    property,
  });
  app.use(
    createI18n({
      legacy: false,
      locale: "zh-CN",
      messages: { "zh-CN": zhCN },
    }),
  );
  app.mount(container);
  mountedApps.push(() => app.unmount());
  return container;
}

beforeEach(() => {
  apiMocks.save.mockReset();
  storeMocks.initialize.mockReset();
  storeMocks.initialize.mockRejectedValue(new Error("工具服务不可用"));
  uiMocks.error.mockReset();
  uiMocks.success.mockReset();
});

afterEach(() => {
  mountedApps.splice(0).forEach((unmount) => unmount());
});

describe("LabelPropertyToolAssociationModal", () => {
  it("surfaces tool load failures and prevents an empty binding save", async () => {
    const container = mountModal();
    await new Promise((resolve) => setTimeout(resolve, 0));
    await nextTick();

    expect(storeMocks.initialize).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain("工具服务不可用");
    expect(
      container.querySelector<HTMLButtonElement>("[data-modal-save]")?.disabled,
    ).toBe(true);
    container.querySelector<HTMLElement>("[data-modal-save]")?.click();
    expect(apiMocks.save).not.toHaveBeenCalled();
  });
});
