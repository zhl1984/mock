import { createApp, h, nextTick, reactive } from "vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import AnnotationLabelDisplaySettings from "./AnnotationLabelDisplaySettings.vue";
import {
  DEFAULT_LABEL_DISPLAY_FIELDS,
  type LabelDisplayField,
  type LabelDisplaySelection,
} from "../labelDisplay";

let dispose = () => {};
afterEach(() => {
  dispose();
  document.body.innerHTML = "";
});

/** 通过真实 Modal 和 Checkbox 验证草稿、类别切换及父级提交边界。 */
function mountPanel() {
  const state = reactive({
    open: true,
    selection: {} as LabelDisplaySelection,
    showAttributeNames: true,
    commonFields: [...DEFAULT_LABEL_DISPLAY_FIELDS],
  });
  const confirm = vi.fn(
    (
      selection: LabelDisplaySelection,
      showAttributeNames: boolean,
      commonFields: LabelDisplayField[],
    ) => {
      state.selection = selection;
      state.showAttributeNames = showAttributeNames;
      state.commonFields = commonFields;
      state.open = false;
    },
  );
  const cancel = vi.fn(() => {
    state.open = false;
  });
  const container = document.createElement("div");
  document.body.append(container);
  const app = createApp({
    render: () =>
      h(AnnotationLabelDisplaySettings, {
        ...state,
        light: true,
        onConfirm: confirm,
        onCancel: cancel,
      }),
  });
  app.use(i18n).mount(container);
  dispose = () => app.unmount();
  return { state, confirm, cancel };
}

/** 在当前可见面板点击指定文字对应的复选框。 */
function toggleField(name: string): void {
  const field = [...document.querySelectorAll(".alds-properties label")].find(
    (label) => label.textContent?.trim() === name,
  );
  field?.querySelector<HTMLInputElement>("input")?.click();
}

/** 点击左侧标签，切换右侧对应字段。 */
function selectLabel(name: string): void {
  const label = [
    ...document.querySelectorAll<HTMLButtonElement>('[role="tab"]'),
  ].find((button) => button.textContent?.trim() === name);
  label?.click();
}

describe("显示标签设置", () => {
  it("各标签独立编辑，确认才回传，重开后回显已确认配置", async () => {
    const { state, confirm } = mountPanel();
    await nextTick();
    expect(
      document.querySelector('[role="tab"][aria-selected="true"]')?.textContent,
    ).toContain("通用");
    selectLabel("小轿车");
    await nextTick();
    toggleField("车牌号");
    selectLabel("行人");
    await nextTick();
    expect(
      document.querySelector(".alds-properties")?.textContent,
    ).not.toContain("车牌号");
    toggleField("是否佩戴口罩");
    selectLabel("小轿车");
    await nextTick();
    expect([
      ...document.querySelectorAll<HTMLInputElement>(
        ".alds-properties input:checked",
      ),
    ]).toHaveLength(1);
    expect(state.selection).toEqual({});
    document
      .querySelector<HTMLButtonElement>(".ant-modal-footer .ant-btn-primary")
      ?.click();
    await nextTick();
    expect(confirm).toHaveBeenCalledOnce();
    expect(state.selection.小轿车).toEqual(["licensePlate"]);
    expect(state.selection.行人).toEqual(["wearsMask"]);
    state.open = true;
    await nextTick();
    selectLabel("小轿车");
    await nextTick();
    expect(
      document.querySelectorAll(".alds-properties input:checked"),
    ).toHaveLength(1);
  });

  it("取消及关闭放弃草稿，允许全部取消勾选后确认", async () => {
    const { state, confirm, cancel } = mountPanel();
    await nextTick();
    toggleField("标签类型");
    document
      .querySelector<HTMLButtonElement>(".ant-modal-footer .ant-btn")
      ?.click();
    await nextTick();
    expect(cancel).toHaveBeenCalledOnce();
    expect(confirm).not.toHaveBeenCalled();
    state.open = true;
    await nextTick();
    expect(
      document.querySelectorAll(".alds-properties input:checked"),
    ).toHaveLength(3);
    toggleField("标签类型");
    toggleField("对象名称");
    await nextTick();
    document
      .querySelector<HTMLButtonElement>(".ant-modal-footer .ant-btn-primary")
      ?.click();
    await nextTick();
    expect(state.commonFields).toEqual([]);
  });

  it("通用属性名开关默认勾选，跨页签保留草稿，取消丢弃并在确认重开后回显", async () => {
    const { state, confirm } = mountPanel();
    await nextTick();
    const checkbox = () =>
      document.querySelector<HTMLInputElement>(".alds-properties input")!;
    expect(checkbox().checked).toBe(true);
    toggleField("显示属性名");
    selectLabel("小轿车");
    await nextTick();
    toggleField("车牌号");
    selectLabel("通用");
    await nextTick();
    expect(checkbox().checked).toBe(false);
    expect(state.showAttributeNames).toBe(true);
    document
      .querySelector<HTMLButtonElement>(".ant-modal-footer .ant-btn")!
      .click();
    await nextTick();
    state.open = true;
    await nextTick();
    expect(checkbox().checked).toBe(true);
    toggleField("显示属性名");
    document
      .querySelector<HTMLButtonElement>(".ant-modal-footer .ant-btn-primary")!
      .click();
    await nextTick();
    expect(confirm).toHaveBeenCalledWith({}, false, ["label", "labelName"]);
    expect(state.showAttributeNames).toBe(false);
    state.open = true;
    await nextTick();
    expect(checkbox().checked).toBe(false);
  });

  it("类型和名称只在通用展示，取消勾选跨类别保留且确认后重开回显", async () => {
    const { state } = mountPanel();
    await nextTick();
    toggleField("标签类型");
    toggleField("对象名称");
    for (const name of ["小轿车", "公交车", "行人", "摩托车"]) {
      selectLabel(name);
      await nextTick();
      expect(
        document.querySelector(".alds-properties")?.textContent,
      ).not.toMatch(/标签类型|对象名称/);
    }
    selectLabel("通用");
    await nextTick();
    expect(
      document.querySelectorAll(".alds-properties input:checked"),
    ).toHaveLength(1);
    expect(state.commonFields).toEqual(["label", "labelName"]);
    document
      .querySelector<HTMLButtonElement>(".ant-modal-footer .ant-btn-primary")!
      .click();
    await nextTick();
    expect(state.commonFields).toEqual([]);
    state.open = true;
    await nextTick();
    expect(
      document.querySelectorAll(".alds-properties input:checked"),
    ).toHaveLength(1);
  });
});
