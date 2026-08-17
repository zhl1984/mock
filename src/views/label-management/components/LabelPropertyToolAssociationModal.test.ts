import { createApp, h, nextTick, ref, type Component } from "vue";

import { createPinia, type Pinia } from "pinia";
import { createI18n } from "vue-i18n";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { LabelProperty } from "@/api/label";
import zhCN from "@/locales/messages/zh-CN";
import { useLabelToolStore } from "@/stores/label-tool";

vi.mock("ant-design-vue/es", async () => {
  const { h } = await import("vue");

  return {
    Modal: {
      name: "AModal",
      props: { open: Boolean, title: String },
      emits: ["cancel", "ok"],
      setup(props, { emit, slots }) {
        return () =>
          props.open
            ? h("section", { "data-modal": "true" }, [
                slots.title?.(),
                h("h1", props.title),
                slots.default?.(),
                h(
                  "button",
                  { "data-cancel": "true", onClick: () => emit("cancel") },
                  "cancel",
                ),
                h(
                  "button",
                  { "data-submit": "true", onClick: () => emit("ok") },
                  "submit",
                ),
              ])
            : null;
      },
    },
    Checkbox: {
      name: "ACheckbox",
      props: { checked: Boolean },
      emits: ["change"],
      setup(props, { emit }) {
        return () =>
          h("button", {
            "data-checkbox": "true",
            "data-checked": String(props.checked),
            onClick: () =>
              emit("change", { target: { checked: !props.checked } }),
          });
      },
    },
    Select: {
      name: "ASelect",
      props: { disabled: Boolean, value: String },
      emits: ["change"],
      setup(props, { attrs, emit, slots }) {
        return () =>
          h(
            "button",
            {
              ...attrs,
              "data-disabled": String(props.disabled),
              "data-value": props.value,
              disabled: props.disabled,
              onClick: () => {
                const toolValue = attrs["data-tool-value"];
                emit(
                  "change",
                  toolValue === "bbox" ? "long_diameter" : "outline",
                );
              },
            },
            slots.default?.(),
          );
      },
    },
    SelectOption: {
      name: "ASelectOption",
      setup(_, { slots }) {
        return () => h("span", slots.default?.());
      },
    },
  };
});

import LabelPropertyToolAssociationModal from "./LabelPropertyToolAssociationModal.vue";

const property: LabelProperty = {
  id: "prop-size",
  labelId: "label-a",
  name: "密度类型",
  type: "text",
  defaultValue: null,
  readonly: false,
  required: false,
};

type MountedModal = {
  container: HTMLDivElement;
  open: ReturnType<typeof ref<boolean>>;
  pinia: Pinia;
  unmount: () => void;
};

const mountedModals: MountedModal[] = [];

/** 使用真实 Pinia 和国际化挂载弹窗，Ant 组件桩只暴露交互契约。 */
function mountModal(): MountedModal {
  const container = document.createElement("div");
  const open = ref(true);
  const pinia = createPinia();
  const Root = {
    setup() {
      return () =>
        h(LabelPropertyToolAssociationModal as Component, {
          open: open.value,
          property,
          "onUpdate:open": (value: boolean) => {
            open.value = value;
          },
        });
    },
  };
  const app = createApp(Root);
  app.use(pinia);
  app.use(
    createI18n({
      legacy: false,
      locale: "zh-CN",
      messages: { "zh-CN": zhCN },
    }),
  );
  app.mount(container);

  const mounted = { container, open, pinia, unmount: () => app.unmount() };
  mountedModals.push(mounted);
  return mounted;
}

afterEach(() => {
  mountedModals.splice(0).forEach(({ unmount }) => unmount());
});

describe("LabelPropertyToolAssociationModal", () => {
  it("renders the property target and one disabled select per tool", () => {
    const { container } = mountModal();

    expect(container.textContent).toContain("编辑关联工具");
    expect(container.textContent).toContain("密度类型");
    expect(container.textContent).toContain("共 5 个工具");
    expect(container.querySelectorAll(".lptam-tool-row")).toHaveLength(5);
    expect(
      [...container.querySelectorAll(".lptam-tool-select")].every(
        (item) => item.getAttribute("data-disabled") === "true",
      ),
    ).toBe(true);
  });

  it("enables a checked tool and saves its selected tool property", async () => {
    const { container, pinia } = mountModal();

    container.querySelector<HTMLButtonElement>("[data-checkbox]")?.click();
    await nextTick();

    const bboxSelect = container.querySelector<HTMLButtonElement>(
      '[data-tool-value="bbox"]',
    );
    expect(bboxSelect?.getAttribute("data-disabled")).toBe("false");
    bboxSelect?.click();
    container.querySelector<HTMLButtonElement>("[data-submit]")?.click();
    await nextTick();

    expect(
      useLabelToolStore(pinia).getPropertyAssociations(property.id),
    ).toEqual([{ toolValue: "bbox", toolPropertyCode: "long_diameter" }]);
  });

  it("cancels without replacing saved associations", async () => {
    const { container, pinia } = mountModal();
    const store = useLabelToolStore(pinia);
    store.setPropertyAssociations(property.id, [
      { toolValue: "bbox", toolPropertyCode: "region" },
    ]);

    container.querySelector<HTMLButtonElement>("[data-cancel]")?.click();
    await nextTick();

    expect(store.getPropertyAssociations(property.id)).toEqual([
      { toolValue: "bbox", toolPropertyCode: "region" },
    ]);
  });
});
