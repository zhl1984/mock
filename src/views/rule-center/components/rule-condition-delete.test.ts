import { createApp, defineComponent, h, nextTick, ref } from "vue";
import Antd from "ant-design-vue";
import { afterEach, describe, expect, it } from "vitest";
import { i18n } from "@/locales";
import RuleConditionPanel from "./RuleConditionPanel.vue";
import {
  createConditionGroup,
  resetConditionItem,
  type ConditionFormGroup,
} from "./rule-condition-panel";

const cleanups: Array<() => void> = [];

afterEach(() => {
  cleanups.splice(0).forEach((cleanup) => cleanup());
});

/**
 * 挂载真实组件及双向绑定父组件，验证增删后的按钮状态。
 * 两个条件区使用独立模型，避免测试掩盖跨卡片数量耦合。
 * 使用真实 Ant Design 按钮，保留原生 disabled 行为。
 */
function mountPanels(readonly = false) {
  const whileGroup = ref(createConditionGroup());
  const thenGroup = ref(createConditionGroup());
  const updates: ConditionFormGroup[] = [];
  // 只读场景使用多条条件，验证禁用并非仅由数量引起。
  if (readonly) {
    whileGroup.value.conditions.push(resetConditionItem());
    thenGroup.value.conditions.push(resetConditionItem());
  }
  const host = defineComponent({
    setup: () => () =>
      h("div", [
        ...(["while", "then"] as const).map((variant) => {
          const model = variant === "while" ? whileGroup : thenGroup;
          return h(RuleConditionPanel, {
            modelValue: model.value,
            properties: [],
            variant,
            disabled: readonly,
            "onUpdate:modelValue": (value: ConditionFormGroup) => {
              model.value = value;
              updates.push(value);
            },
          });
        }),
      ]),
  });
  const container = document.createElement("div");
  document.body.append(container);
  const app = createApp(host);
  app.use(Antd).use(i18n).mount(container);
  cleanups.push(() => {
    app.unmount();
    container.remove();
  });
  return { container, whileGroup, thenGroup, updates };
}

/** 返回指定条件区的真实删除按钮，不读取组件源码或样式声明。 */
function deleteButtons(container: HTMLElement, variant: "while" | "then") {
  return Array.from(
    container.querySelectorAll<HTMLButtonElement>(
      `.rcp--${variant} .rcp-delete`,
    ),
  );
}

describe("rule condition deletion", () => {
  it.each(["while", "then"] as const)(
    "%s keeps its last condition and re-enables deletion after adding",
    async (variant) => {
      const { container, whileGroup, thenGroup, updates } = mountPanels();
      const model = variant === "while" ? whileGroup : thenGroup;
      const first = model.value.conditions[0];
      expect(deleteButtons(container, variant)[0].disabled).toBe(true);
      deleteButtons(container, variant)[0].click();
      await nextTick();
      expect(updates).toHaveLength(0);

      // 添加第二条后，两条都允许删除。
      container
        .querySelector<HTMLButtonElement>(`.rcp--${variant} .rcp-add`)!
        .click();
      await nextTick();
      expect(
        deleteButtons(container, variant).map((button) => button.disabled),
      ).toEqual([false, false]);
      deleteButtons(container, variant)[1].click();
      await nextTick();

      // 删除新增行保留原条件，并重新禁用最后一条。
      expect(model.value.conditions).toEqual([first]);
      expect(deleteButtons(container, variant)[0].disabled).toBe(true);
      deleteButtons(container, variant)[0].click();
      await nextTick();
      expect(updates).toHaveLength(2);
    },
  );

  it("counts IF and THEN conditions independently", async () => {
    const { container } = mountPanels();
    container.querySelector<HTMLButtonElement>(".rcp--then .rcp-add")!.click();
    await nextTick();
    expect(deleteButtons(container, "while")[0].disabled).toBe(true);
    expect(
      deleteButtons(container, "then").map((button) => button.disabled),
    ).toEqual([false, false]);
  });

  it("keeps multiple conditions disabled in readonly mode", async () => {
    const { container, updates } = mountPanels(true);
    for (const variant of ["while", "then"] as const) {
      const buttons = deleteButtons(container, variant);
      expect(buttons).toHaveLength(2);
      expect(buttons.every((button) => button.disabled)).toBe(true);
      buttons[0].click();
    }
    await nextTick();
    expect(updates).toHaveLength(0);
    expect(container.querySelector(".rcp-add")).toBeNull();
  });
});
