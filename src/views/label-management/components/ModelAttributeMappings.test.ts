import { createApp, nextTick, ref } from "vue";
import Antd from "ant-design-vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import {
  createDefaultLabelAttribute,
  type LabelEditorItem,
  type LabelModelMatch,
} from "../editor-model";
import ModelAttributeMappings from "./ModelAttributeMappings.vue";

let dispose = () => {};
afterEach(() => {
  dispose();
  document.body.innerHTML = "";
});

/** 下拉框关闭动画期间仍保留DOM，以当前控件的aria-controls定位所属菜单。 */
function dropdown(container: HTMLElement, row: string): HTMLElement {
  const id = container
    .querySelector(`${row} input`)!
    .getAttribute("aria-controls")!;
  return document
    .getElementById(id)!
    .closest<HTMLElement>(".ant-select-dropdown")!;
}

/** 用真实下拉框触发选择，验证级联显示、禁选与子级清理。 */
async function choose(container: HTMLElement, row: string, title: string) {
  container
    .querySelector<HTMLElement>(`${row} .ant-select-selector`)!
    .dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
  await nextTick();
  await vi.waitFor(() =>
    expect(
      dropdown(container, row).querySelector(
        `.ant-select-item-option[title="${title}"]`,
      ),
    ).not.toBeNull(),
  );
  dropdown(container, row)
    .querySelector<HTMLElement>(`.ant-select-item-option[title="${title}"]`)!
    .click();
  await nextTick();
}

describe("模型属性映射交互", () => {
  it("切换选中属性保留配置，切换映射目标清除枚举并限制重复目标", async () => {
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      value: vi.fn(() => ({
        matches: false,
        addListener() {},
        removeListener() {},
      })),
    });
    const paint = {
      ...createDefaultLabelAttribute("paint"),
      displayName: "颜色",
      type: "enum" as const,
      children: [
        {
          id: "red",
          displayName: "红",
          value: "1",
          exportName: "red",
          description: "",
          isDefault: false,
        },
        {
          id: "blue",
          displayName: "蓝",
          value: "2",
          exportName: "blue",
          description: "",
          isDefault: false,
        },
      ],
    };
    const label: LabelEditorItem = {
      id: "car",
      displayName: "汽车",
      exportName: "car",
      color: "#1677ff",
      attributes: [paint, { ...paint, id: "other", displayName: "其他枚举" }],
      keypointAttributes: [],
      constraintMode: "range",
      constraints: {
        length: ["", ""],
        width: ["", ""],
        area: ["", ""],
        points: ["", ""],
      },
    };
    const match = ref<LabelModelMatch>({ labelId: "car", modelLabel: "car" });
    const container = document.createElement("div");
    document.body.append(container);
    const app = createApp(ModelAttributeMappings, {
      label,
      get match() {
        return match.value;
      },
      onChange(value) {
        match.value.attributeMatches = value;
      },
    });
    app.use(Antd).use(i18n).mount(container);
    dispose = () => {
      app.unmount();
      container.remove();
    };
    const row = '[data-model-attribute-row="paint"]';
    expect(container.querySelector("[data-model-enum-row]")).toBeNull();
    await choose(container, row, "颜色（color）");
    expect(container.querySelectorAll("[data-model-enum-row]")).toHaveLength(2);
    await choose(container, '[data-model-enum-row="red"]', "红色（red）");
    expect(match.value.attributeMatches?.[0]?.enumMatches).toEqual([
      { optionId: "red", modelValue: "red" },
    ]);
    container
      .querySelector<HTMLElement>(
        '[data-model-enum-row="blue"] .ant-select-selector',
      )!
      .dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    await nextTick();
    expect(
      dropdown(container, '[data-model-enum-row="blue"]')
        .querySelector('.ant-select-item-option[title="红色（red）"]')
        ?.classList.contains("ant-select-item-option-disabled"),
    ).toBe(true);
    dropdown(container, '[data-model-enum-row="blue"]')
      .querySelector<HTMLElement>(
        '.ant-select-item-option[title="蓝色（blue）"]',
      )!
      .click();
    await nextTick();
    // 右栏跟随选中属性，单纯切换行不应写入或清除已配置的关系。
    container
      .querySelector<HTMLElement>('[data-model-attribute-row="other"] button')!
      .click();
    await nextTick();
    expect(container.querySelector("[data-model-enum-row]")).toBeNull();
    expect(container.textContent).toContain("请先映射模型属性");
    container.querySelector<HTMLElement>(`${row} button`)!.click();
    await nextTick();
    expect(container.querySelectorAll("[data-model-enum-row]")).toHaveLength(2);
    expect(
      container.querySelector('[data-model-enum-row="red"]')?.textContent,
    ).toContain("红色（red）");
    await choose(container, row, "遮挡程度（occlusion）");
    expect(match.value.attributeMatches).toEqual([
      { attributeId: "paint", modelAttribute: "occlusion" },
    ]);
    expect(
      container.querySelector(`${row} .ant-select-selection-item`)?.textContent,
    ).toContain("遮挡程度");
    container
      .querySelector<HTMLElement>(`${row} > .mam-row .ant-select-clear`)!
      .dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    await nextTick();
    expect(match.value.attributeMatches).toEqual([]);
    expect(container.querySelector("[data-model-enum-row]")).toBeNull();
  });
});
