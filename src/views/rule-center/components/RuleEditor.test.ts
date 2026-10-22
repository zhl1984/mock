import { createApp, nextTick } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getLabelDetailApi, type LabelAttribute } from "@/api/label";
import { createRuleApi, updateRuleApi, type Rule } from "@/api/rule";
import type { LabelTreeStoreNode } from "@/stores/label";
import { i18n } from "@/locales";
import RuleEditor, { type RuleEditorMode } from "./RuleEditor.vue";

vi.mock("@/api/label", () => ({ getLabelDetailApi: vi.fn() }));
vi.mock("@/api/rule", () => ({
  createRuleApi: vi.fn(),
  updateRuleApi: vi.fn(),
}));
vi.mock("@/stores/label", () => ({ useLabelStore: () => labelStore }));

const firstLabel: LabelTreeStoreNode = {
  id: 2,
  key: 2,
  parentId: 1,
  path: [1, 2],
  nodeType: "LABEL",
  nodeName: "车辆",
  sortOrder: 0,
  children: [],
};
const secondLabel: LabelTreeStoreNode = {
  ...firstLabel,
  id: 3,
  key: 3,
  path: [1, 3],
  nodeName: "行人",
};
const group: LabelTreeStoreNode = {
  ...firstLabel,
  id: 1,
  key: 1,
  parentId: 0,
  path: [1],
  nodeType: "GROUP",
  nodeName: "交通分组",
  children: [firstLabel, secondLabel],
};
const labelStore = {
  tree: [group],
  mapping: new Map(
    [group, firstLabel, secondLabel].map((node) => [node.id, node]),
  ),
};
const attributes: LabelAttribute[] = [
  {
    id: 11,
    attributeName: "是否可见",
    config: {
      valueType: "BOOLEAN",
      defaultValue: null,
      readOnly: false,
      required: false,
      constraint: {},
    },
    sortOrder: 0,
    toolBindings: [],
  },
];
const rule: Rule = {
  id: 7,
  ruleName: "已有规则",
  ruleType: "WHILE_THEN",
  labelId: 2,
  labelName: "车辆",
  ruleDescription: "已有描述",
  conditionSummary: "可见性约束",
  ruleContent: {
    while: {
      logic: "AND",
      conditions: [{ labelAttributeId: 11, operator: "EQUALS", value: false }],
    },
    then: {
      logic: "OR",
      conditions: [
        { labelAttributeId: 11, operator: "IN", value: [true, false] },
      ],
    },
  },
};
const cleanup: Array<() => void> = [];

/** 挂载真实编辑器和树形下拉，验证控件替换后的用户行为与提交协议。 */
async function mountEditor(mode: RuleEditorMode, detail?: Rule) {
  const host = document.createElement("div");
  document.body.append(host);
  const saved = vi.fn();
  const app = createApp(RuleEditor, { mode, rule: detail, onSaved: saved }).use(
    i18n,
  );
  app.mount(host);
  cleanup.push(() => {
    app.unmount();
    host.remove();
  });
  await nextTick();
  return { host, saved };
}

/** 标签下拉位于基础表单的第二个组合框，条件区控件不参与定位。 */
function labelInput(host: HTMLElement): HTMLInputElement {
  return host.querySelectorAll<HTMLInputElement>(
    'form input[role="combobox"]',
  )[1]!;
}

/** 按真实鼠标事件打开下拉，选项挂载在 body 中。 */
async function openLabels(host: HTMLElement): Promise<void> {
  labelInput(host)
    .closest(".ant-select-selector")!
    .dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
  await vi.waitFor(() =>
    expect(document.querySelector('[title="交通分组"]')).not.toBeNull(),
  );
}

/** 按可见按钮文本点击，避免直接调用编辑器内部提交方法。 */
function confirmButton(host: HTMLElement): HTMLButtonElement {
  return Array.from(host.querySelectorAll("button")).find(
    (button) => button.textContent?.replace(/\s/g, "") === "确认",
  )!;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addListener: vi.fn(),
    removeListener: vi.fn(),
  }));
  vi.mocked(getLabelDetailApi).mockImplementation(async (id) => ({
    id,
    labelName: id === 2 ? "车辆" : "行人",
    attributes,
  }));
  vi.mocked(updateRuleApi).mockResolvedValue({
    code: "0",
    message: "",
    data: rule,
  });
});
afterEach(() => {
  cleanup.splice(0).forEach((unmount) => unmount());
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

describe("规则编辑器标签下拉", () => {
  it("分组不可选但可展开，选择叶子只加载一次标签属性", async () => {
    const { host } = await mountEditor("create");
    await openLabels(host);
    document.querySelector<HTMLElement>('[title="交通分组"]')!.click();
    await nextTick();
    expect(getLabelDetailApi).not.toHaveBeenCalled();
    document.querySelector<HTMLElement>(".ant-select-tree-switcher")!.click();
    await vi.waitFor(() =>
      expect(document.querySelector('[title="车辆"]')).not.toBeNull(),
    );
    document.querySelector<HTMLElement>('[title="车辆"]')!.click();
    await vi.waitFor(() =>
      expect(getLabelDetailApi).toHaveBeenCalledExactlyOnceWith(2),
    );
    expect(labelInput(host).closest(".ant-select")!.textContent).toContain(
      "车辆",
    );
  });

  it("编辑时回显标签和条件，保存继续使用原类型与布尔值协议", async () => {
    const { host, saved } = await mountEditor("edit", structuredClone(rule));
    await vi.waitFor(() => expect(host.textContent).toContain("是否可见"));
    expect(labelInput(host).closest(".ant-select")!.textContent).toContain(
      "车辆",
    );
    confirmButton(host).click();
    await vi.waitFor(() => expect(updateRuleApi).toHaveBeenCalledOnce());
    expect(updateRuleApi).toHaveBeenCalledWith(7, {
      ruleName: rule.ruleName,
      ruleType: "WHILE_THEN",
      labelId: 2,
      ruleDescription: rule.ruleDescription,
      ruleContent: rule.ruleContent,
    });
    expect(createRuleApi).not.toHaveBeenCalled();
    expect(saved).toHaveBeenCalledOnce();
  });

  it("切换标签后清空旧条件，不能把旧标签条件误保存到新标签", async () => {
    const { host } = await mountEditor("edit", structuredClone(rule));
    await vi.waitFor(() => expect(host.textContent).toContain("是否可见"));
    await openLabels(host);
    await vi.waitFor(() =>
      expect(document.querySelector('[title="行人"]')).not.toBeNull(),
    );
    document.querySelector<HTMLElement>('[title="行人"]')!.click();
    await vi.waitFor(() =>
      expect(getLabelDetailApi).toHaveBeenLastCalledWith(3),
    );
    expect(getLabelDetailApi).toHaveBeenCalledTimes(2);
    confirmButton(host).click();
    // 当前校验通过面板错误态提示；等待两个面板进入错误态后核对未提交。
    await vi.waitFor(() =>
      expect(host.querySelectorAll(".rcp--invalid")).toHaveLength(2),
    );
    expect(updateRuleApi).not.toHaveBeenCalled();
  });

  it("查看模式回显标签但不允许修改或提交", async () => {
    const { host } = await mountEditor("view", structuredClone(rule));
    await vi.waitFor(() => expect(host.textContent).toContain("是否可见"));
    expect(labelInput(host).disabled).toBe(true);
    expect(labelInput(host).closest(".ant-select")!.textContent).toContain(
      "车辆",
    );
    expect(confirmButton(host)).toBeUndefined();
    expect(createRuleApi).not.toHaveBeenCalled();
    expect(updateRuleApi).not.toHaveBeenCalled();
  });
});
