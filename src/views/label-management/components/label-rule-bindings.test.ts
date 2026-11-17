import { createApp, nextTick } from "vue";
import Antd, { message } from "ant-design-vue";
import { createPinia } from "pinia";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import {
  useMockFileStorage,
  readTestMockRecord,
  writeTestMockRecord,
} from "@/test/mock-file-storage";
import { i18n } from "@/locales";
import { getLabelTemplateEditorData } from "../editor-model";
import type { RuleListItem } from "@/api/rule";
import LabelTemplateEditor from "./LabelTemplateEditor.vue";
import LabelRuleBindings from "./LabelRuleBindings.vue";
useMockFileStorage();
const requests = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock("@/api/rule", async (original) => ({
  ...(await original<typeof import("@/api/rule")>()),
  getRuleListApi: requests.list,
}));
const rules: RuleListItem[] = [7, 8].map((id) => ({
  id,
  ruleName: `规则${id}`,
  ruleType: "THEN",
  ruleDescription: "",
  conditionSummary: "",
}));
let dispose = () => {};
/** 共用挂载边界让编辑器和只读配置都执行真实Vue组件。 */
function mountComponent(
  component: Parameters<typeof createApp>[0],
  props: Record<string, unknown>,
) {
  const root = document.createElement("div");
  document.body.append(root);
  const app = createApp(component, props);
  app.use(createPinia()).use(Antd).use(i18n).mount(root);
  dispose = () => {
    app.unmount();
    root.remove();
  };
  return root;
}
beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addListener() {},
    removeListener() {},
  }));
  requests.list
    .mockReset()
    .mockResolvedValue({ code: "0", data: { list: rules, total: 2 } });
});
afterEach(() => {
  dispose();
  message.destroy();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

/** 挂载真实模板编辑器，绑定保存与取消沿用其原底部操作。 */
async function mountEditor() {
  const closed = vi.fn();
  const root = mountComponent(LabelTemplateEditor, {
    templateId: "0001",
    onClose: closed,
  });
  await vi.waitFor(() =>
    expect(root.querySelector("[data-template-name]")).not.toBeNull(),
  );
  root
    .querySelector<HTMLButtonElement>('[data-label-group-tab="rules"]')!
    .click();
  await nextTick();
  await vi.waitFor(() => expect(requests.list).toHaveBeenCalled());
  return { root, closed };
}
/** 多选选择实际API选项，不直接写组件内部草稿。 */
async function selectRules(root: HTMLElement, names: string[]) {
  const selector = root.querySelector<HTMLElement>(
    '[data-rule-label="car"] .ant-select-selector',
  )!;
  selector.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
  await nextTick();
  for (const name of names) {
    const option = [
      ...document.querySelectorAll<HTMLElement>(
        ".ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option",
      ),
    ].find((node) => node.title === name)!;
    expect(option).toBeDefined();
    option.click();
    await nextTick();
  }
}

describe("标签模板规则绑定交互", () => {
  it("复制标签带独立规则绑定，删除原标签不删除复制品和规则", async () => {
    const data = await getLabelTemplateEditorData("0001");
    await writeTestMockRecord("label-template-editor:0001", {
      ...data,
      labelRuleBindings: [{ labelId: "car", enabled: true, ruleIds: [7] }],
    });
    const { root, closed } = await mountEditor();
    root
      .querySelector<HTMLButtonElement>('[data-label-group-tab="label"]')!
      .click();
    await nextTick();
    root
      .querySelector<HTMLButtonElement>(
        '[data-label-row="car"] button[title="复制标签"]',
      )!
      .click();
    await nextTick();
    root.querySelector<HTMLButtonElement>('[data-delete-label="car"]')!.click();
    await nextTick();
    root
      .querySelector<HTMLButtonElement>(
        "[data-editor-footer] .ant-btn-primary",
      )!
      .click();
    await vi.waitFor(() => expect(closed).toHaveBeenCalledOnce());
    const saved = await getLabelTemplateEditorData("0001");
    expect(saved.labelRuleBindings).toEqual([
      { labelId: "car-copy", enabled: true, ruleIds: [7] },
    ]);
    expect(saved.labels.some((label) => label.id === "car")).toBe(false);
    expect(rules.map((rule) => rule.id)).toEqual([7, 8]);
  });
  it("默认关闭、多选保存重读，规则名称变化不改变关联ID", async () => {
    const { root, closed } = await mountEditor();
    const row = root.querySelector<HTMLElement>('[data-rule-label="car"]')!;
    expect(row.querySelector(".ant-switch")?.getAttribute("aria-checked")).toBe(
      "false",
    );
    row.querySelector<HTMLButtonElement>(".ant-switch")!.click();
    await nextTick();
    await selectRules(root, ["规则7", "规则8"]);
    root
      .querySelector<HTMLButtonElement>(
        "[data-editor-footer] .ant-btn-primary",
      )!
      .click();
    await vi.waitFor(() => expect(closed).toHaveBeenCalledOnce());
    expect(
      (await getLabelTemplateEditorData("0001")).labelRuleBindings,
    ).toEqual([{ labelId: "car", enabled: true, ruleIds: [7, 8] }]);
    dispose();
    requests.list.mockResolvedValue({
      code: "0",
      data: {
        list: rules.map((rule) => ({ ...rule, ruleName: `新名称${rule.id}` })),
        total: 2,
      },
    });
    const reopened = await mountEditor();
    expect(
      reopened.root.querySelector('[data-rule-label="car"]')?.textContent,
    ).toContain("新名称7");
  });

  it("启用空选择阻止保存，关闭保留已选内容，取消不落盘", async () => {
    const { root, closed } = await mountEditor();
    const toggle = root.querySelector<HTMLButtonElement>(
      '[data-rule-label="car"] .ant-switch',
    )!;
    toggle.click();
    await nextTick();
    root
      .querySelector<HTMLButtonElement>(
        "[data-editor-footer] .ant-btn-primary",
      )!
      .click();
    await vi.waitFor(() =>
      expect(document.body.textContent).toContain("至少一条有效规则"),
    );
    expect(closed).not.toHaveBeenCalled();
    await selectRules(root, ["规则7"]);
    toggle.click();
    await nextTick();
    toggle.click();
    await nextTick();
    expect(
      root.querySelector('[data-rule-label="car"]')?.textContent,
    ).toContain("规则7");
    const cancel = [
      ...root.querySelectorAll<HTMLButtonElement>(
        "[data-editor-footer] button",
      ),
    ].find((button) => button.textContent?.trim() === "取消")!;
    cancel.click();
    await nextTick();
    expect(
      await readTestMockRecord("label-template-editor:0001"),
    ).toBeUndefined();
  });

  it("失效规则保留ID并阻止启用保存，关闭后可保存", async () => {
    const data = await getLabelTemplateEditorData("0001");
    await writeTestMockRecord("label-template-editor:0001", {
      ...data,
      labelRuleBindings: [{ labelId: "car", enabled: true, ruleIds: [999] }],
    });
    const { root, closed } = await mountEditor();
    expect(root.textContent).toContain("规则已失效（999）");
    root
      .querySelector<HTMLButtonElement>(
        "[data-editor-footer] .ant-btn-primary",
      )!
      .click();
    await vi.waitFor(() =>
      expect(document.body.textContent).toContain("至少一条有效规则"),
    );
    expect(closed).not.toHaveBeenCalled();
    root
      .querySelector<HTMLButtonElement>('[data-rule-label="car"] .ant-switch')!
      .click();
    await nextTick();
    root
      .querySelector<HTMLButtonElement>(
        "[data-editor-footer] .ant-btn-primary",
      )!
      .click();
    await vi.waitFor(() => expect(closed).toHaveBeenCalledOnce());
    expect(
      (await getLabelTemplateEditorData("0001")).labelRuleBindings?.[0],
    ).toEqual({ labelId: "car", enabled: false, ruleIds: [999] });
  });

  it("列表加载失败显示重试，只读不能切换", async () => {
    requests.list.mockRejectedValueOnce(new Error("network"));
    const update = vi.fn();
    const root = mountComponent(LabelRuleBindings, {
      labels: [{ id: "car", displayName: "小轿车" }],
      readonly: true,
      modelValue: [{ labelId: "car", enabled: true, ruleIds: [7] }],
      "onUpdate:modelValue": update,
    });
    await vi.waitFor(() =>
      expect(root.textContent).toContain("规则列表加载失败"),
    );
    [...root.querySelectorAll<HTMLButtonElement>("button")]
      .find((button) => button.textContent?.includes("重新加载"))!
      .click();
    await vi.waitFor(() => expect(root.textContent).toContain("规则7"));
    expect(root.querySelector<HTMLButtonElement>(".ant-switch")?.disabled).toBe(
      true,
    );
    expect(update).not.toHaveBeenCalled();
  });
});
