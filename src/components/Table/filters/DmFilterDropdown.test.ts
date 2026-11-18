import { createApp, h, nextTick } from "vue";
import { Button, Checkbox, Input } from "ant-design-vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import Dropdown from "./DmFilterDropdown.vue";
import type { DmFilterConfig } from "../types";

const cleanup: (() => void)[] = [];
afterEach(() => cleanup.splice(0).forEach((dispose) => dispose()));

/** 使用真实控件验证勾选、搜索及提交契约，防止迁移后丢失多选值。 */
function mountDropdown(multiple?: boolean, selectedKeys: unknown[] = []) {
  const root = document.createElement("div");
  document.body.append(root);
  const setSelectedKeys = vi.fn();
  const confirm = vi.fn();
  const clearFilters = vi.fn();
  const config: DmFilterConfig = {
    type: "enum",
    multiple,
    options: [
      { label: "Alpha", value: 0 },
      { label: "Beta", value: "beta" },
      { label: "Disabled", value: "disabled", disabled: true },
    ],
  };
  const app = createApp({
    render: () =>
      h(Dropdown, {
        config,
        selectedKeys,
        setSelectedKeys,
        confirm,
        clearFilters,
      }),
  });
  app
    .use(i18n)
    .component("AInput", Input)
    .component("ACheckbox", Checkbox)
    .component("AButton", Button);
  app.mount(root);
  cleanup.push(() => {
    app.unmount();
    root.remove();
  });
  const boxes = () =>
    Array.from(
      root.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'),
    );
  /** 模拟用户输入候选关键词。 */
  async function search(value: string) {
    const input = root.querySelector<HTMLInputElement>('input[type="text"]')!;
    input.value = value;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
  }
  /** 点击底部确认或重置按钮。 */
  function action(index: number) {
    root.querySelectorAll<HTMLButtonElement>("button")[index]!.click();
  }
  return {
    root,
    boxes,
    search,
    action,
    setSelectedKeys,
    confirm,
    clearFilters,
  };
}

describe("枚举筛选交互", () => {
  it("默认多选，搜索和 clear 保留隐藏的选择并提交完整集合", async () => {
    const panel = mountDropdown();
    panel.boxes()[0]!.click();
    await nextTick();
    await panel.search(" BETA ");
    expect(panel.boxes()).toHaveLength(1);
    panel.boxes()[0]!.click();
    await nextTick();
    panel.root.querySelector<HTMLElement>(".ant-input-clear-icon")!.click();
    await nextTick();
    expect(panel.boxes().map((box) => box.checked)).toEqual([
      true,
      true,
      false,
    ]);
    expect(panel.boxes()[2]!.disabled).toBe(true);
    expect(panel.confirm).not.toHaveBeenCalled();
    panel.action(1);
    expect(panel.setSelectedKeys).toHaveBeenLastCalledWith([[0, "beta"]]);
  });
  it("显式 false 单选替换旧项，再次点击可清空", async () => {
    const panel = mountDropdown(false, [0]);
    expect(panel.boxes()[0]!.checked).toBe(true);
    panel.boxes()[1]!.click();
    await nextTick();
    expect(panel.boxes()[0]!.checked).toBe(false);
    panel.action(1);
    expect(panel.setSelectedKeys).toHaveBeenLastCalledWith(["beta"]);
    panel.boxes()[1]!.click();
    await nextTick();
    panel.action(1);
    expect(panel.setSelectedKeys).toHaveBeenLastCalledWith([]);
  });
  it("重置仅清空勾选并保留关键词，确定后才提交空条件", async () => {
    const panel = mountDropdown(true, [[0, "beta"]]);
    expect(panel.boxes().map((box) => box.checked)).toEqual([
      true,
      true,
      false,
    ]);
    await panel.search("missing");
    expect(panel.boxes()).toHaveLength(0);
    expect(panel.root.textContent).toContain("暂无数据");
    panel.action(0);
    await nextTick();
    expect(
      panel.root.querySelector<HTMLInputElement>('input[type="text"]')!.value,
    ).toBe("missing");
    expect(panel.boxes()).toHaveLength(0);
    expect(panel.setSelectedKeys).not.toHaveBeenCalled();
    expect(panel.clearFilters).not.toHaveBeenCalled();
    expect(panel.confirm).not.toHaveBeenCalled();
    await panel.search("");
    expect(panel.boxes()).toHaveLength(3);
    expect(panel.boxes().every((box) => !box.checked)).toBe(true);
    panel.action(1);
    expect(panel.setSelectedKeys).toHaveBeenLastCalledWith([]);
    expect(panel.confirm).toHaveBeenCalledOnce();
  });
  it("多选全部取消后确定提交空数组", async () => {
    const panel = mountDropdown(undefined, [[0]]);
    panel.boxes()[0]!.click();
    await nextTick();
    panel.action(1);
    expect(panel.setSelectedKeys).toHaveBeenLastCalledWith([]);
  });
});
