import { createApp, nextTick } from "vue";
import Antd, { Modal, message } from "ant-design-vue";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import {
  useMockFileStorage,
  readTestMockRecord,
  failMockFileWrites,
} from "@/test/mock-file-storage";
import { i18n } from "@/locales";
import RuleModal from "./RuleModal.vue";
import type { Rule } from "@/api/rule";
useMockFileStorage();
let dispose = () => {};
beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addListener() {},
    removeListener() {},
  }));
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  dispose();
  Modal.destroyAll();
  message.destroy();
  vi.restoreAllMocks();
});

/** 使用真实表单、条件面板和文件存储，验证无标签的完整新建过程。 */
async function mount(mode: "create" | "edit" | "view" = "create", rule?: Rule) {
  const root = document.createElement("div");
  document.body.append(root);
  const saved = vi.fn(),
    closed = vi.fn();
  const app = createApp(RuleModal, {
    open: true,
    page: true,
    mode,
    rule,
    onSaved: saved,
    "onUpdate:open": closed,
  });
  app.use(Antd).use(i18n).mount(root);
  dispose = () => {
    app.unmount();
    root.remove();
  };
  await nextTick();
  return { root, saved, closed };
}
/** 通过真实控件输入，不直接访问组件内部方法或状态。 */
async function input(root: ParentNode, selector: string, value: string) {
  const control = root.querySelector<HTMLInputElement>(selector)!;
  expect(control, selector).not.toBeNull();
  control.value = value;
  control.dispatchEvent(new Event("input", { bubbles: true }));
  control.dispatchEvent(new Event("change", { bubbles: true }));
  await nextTick();
}
/** 选择已打开且可见的下拉选项，避免命中历史隐藏浮层。 */
async function select(root: ParentNode, selector: string, text: string) {
  root
    .querySelector<HTMLElement>(`${selector} .ant-select-selector`)!
    .dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
  await nextTick();
  const matches = [
    ...document.querySelectorAll<HTMLElement>(
      ".ant-select-dropdown .ant-select-item-option",
    ),
  ].filter((item) => item.title === text || item.textContent?.trim() === text);
  const option = matches.at(-1)!;
  expect(option, text).toBeDefined();
  option.click();
  await nextTick();
  await new Promise((resolve) => setTimeout(resolve, 0));
}
/** 文字按钮用于当前页实际操作，不依赖私有组件接口。 */
async function click(root: ParentNode, text: string) {
  const button = [...root.querySelectorAll<HTMLButtonElement>("button")].find(
    (item) =>
      item.textContent?.replace(/\s/g, "") === text ||
      item.getAttribute("aria-label") === text,
  )!;
  expect(button, text).toBeDefined();
  button.click();
  await nextTick();
}

describe("通用规则实际表单", () => {
  it.each(["edit", "view"] as const)(
    "%s的JSON属性展开同样不展示默认值输入",
    async (mode) => {
      const rule: Rule = {
        id: -1,
        ruleName: "JSON规则",
        ruleType: "THEN",
        ruleDescription: null,
        conditionSummary: "",
        genericProperties: [
          {
            id: 1,
            attributeName: "结构",
            sortOrder: 0,
            toolBindings: [],
            config: {
              valueType: "JSON",
              defaultValue: null,
              readOnly: false,
              required: false,
              constraint: {},
            },
          },
        ],
        ruleContent: {
          then: {
            logic: "AND",
            conditions: [
              { labelAttributeId: 1, operator: "EQUALS", value: "{}" },
            ],
          },
        },
      };
      const { root } = await mount(mode, rule);
      await vi.waitFor(() =>
        expect(root.querySelector("[data-toggle-attribute]")).not.toBeNull(),
      );
      root.querySelector<HTMLButtonElement>("[data-toggle-attribute]")!.click();
      await nextTick();
      expect(
        root.querySelector('[data-attribute-value-config="json"]')?.textContent,
      ).toContain("不设置默认值");
      expect(
        root.querySelector(
          '[data-attribute-value-config="json"] [aria-label="默认值"]',
        ),
      ).toBeNull();
      expect(root.querySelector(".rcp--then input.ant-input")).not.toBeNull();
    },
  );
  it("JSON展开与标签模版一致，仅提示不设置默认值，切换其他类型仍可配置", async () => {
    const { root } = await mount();
    await click(root, "新增属性");
    await select(root, ".label-editor-attribute-row .ant-select", "JSON");
    const config = root.querySelector('[data-attribute-value-config="json"]')!;
    expect(config.textContent).toContain(
      "JSON 类型由标注端按结构录入，不设置默认值。",
    );
    expect(config.querySelector('[aria-label="默认值"]')).toBeNull();
    await select(root, ".label-editor-attribute-row .ant-select", "文本");
    expect(root.querySelector('[aria-label="默认值"]')).not.toBeNull();
    await select(root, ".label-editor-attribute-row .ant-select", "JSON");
    expect(root.querySelector('[aria-label="默认值"]')).toBeNull();
  });
  it("属性列表支持必填、折叠保留、数值默认值单位范围保存及只读回显", async () => {
    const { root, saved } = await mount();
    await input(root, ".rcm-form input", "范围规则");
    await click(root, "新增属性");
    await input(root, '[aria-label="属性名称"]', "长径");
    await select(root, ".label-editor-attribute-row .ant-select", "数值");
    await input(root, '[aria-label="默认值"]', "0");
    await input(root, '[aria-label="最小值"]', "0");
    await input(root, '[aria-label="最大值"]', "100");
    await input(root, '[aria-label="单位"]', "mm");
    root.querySelector<HTMLButtonElement>('[aria-label="是否必填"]')!.click();
    await nextTick();
    root
      .querySelector<HTMLButtonElement>('[aria-label="收起属性配置"]')!
      .click();
    await nextTick();
    expect(root.querySelector('[aria-label="默认值"]')).toBeNull();
    root
      .querySelector<HTMLButtonElement>('[aria-label="展开属性配置"]')!
      .click();
    await nextTick();
    expect(
      root.querySelector<HTMLInputElement>('[aria-label="默认值"]')?.value,
    ).toBe("0");
    expect(
      root.querySelector<HTMLInputElement>('[aria-label="单位"]')?.value,
    ).toBe("mm");
    for (const variant of ["while", "then"]) {
      await select(root, `.rcp--${variant} .rcp-item .ant-select`, "长径");
      await input(root, `.rcp--${variant} .ant-input-number-input`, "2");
    }
    await click(root, "确认");
    await vi.waitFor(() => expect(saved).toHaveBeenCalledOnce());
    const data = (await readTestMockRecord("generic-rule-design-v1")) as {
      rules: Rule[];
    };
    const rule = data.rules[0]!;
    expect(rule.genericProperties?.[0]?.config).toMatchObject({
      required: true,
      defaultValue: 0,
      constraint: { min: 0, max: 100, unit: "mm" },
    });
    dispose();
    const view = await mount("view", rule);
    await vi.waitFor(() =>
      expect(
        view.root.querySelector('[aria-label="展开属性配置"]'),
      ).not.toBeNull(),
    );
    view.root
      .querySelector<HTMLButtonElement>('[aria-label="展开属性配置"]')!
      .click();
    await nextTick();
    expect(
      view.root.querySelector<HTMLInputElement>('[aria-label="单位"]')?.value,
    ).toBe("mm");
    expect(
      view.root.querySelector<HTMLInputElement>('[aria-label="单位"]')
        ?.disabled,
    ).toBe(true);
  });
  it("枚举是否多选默认关闭，开启后条件多选可保存重开及只读回显", async () => {
    const { root, saved } = await mount();
    await input(root, ".rcm-form input", "枚举约束");
    await click(root, "新增属性");
    expect(root.querySelector('[aria-label="是否多选"]')).toBeNull();
    await input(root, '[aria-label="属性名称"]', "密度类型");
    await select(root, ".label-editor-attribute-row .ant-select", "枚举");
    await input(root, '[aria-label="选项名称"]', "实性");
    await input(root, '[aria-label="选项值"]', "solid");
    await click(root, "添加枚举项");
    const names = root.querySelectorAll<HTMLInputElement>(
      '[aria-label="选项名称"]',
    );
    names[1]!.value = "毛玻璃";
    names[1]!.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    const values =
      root.querySelectorAll<HTMLInputElement>('[aria-label="选项值"]');
    values[1]!.value = "ground";
    values[1]!.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    const toggle = root.querySelector<HTMLButtonElement>(
      '[aria-label="是否多选"]',
    )!;
    expect(toggle.getAttribute("aria-checked")).toBe("false");
    toggle.click();
    await nextTick();
    const defaults = () => [
      ...root.querySelectorAll<HTMLInputElement>(
        '[data-attribute-option] input[type="checkbox"], [data-attribute-option] input[type="radio"]',
      ),
    ];
    defaults()[0]!.click();
    await nextTick();
    defaults()[1]!.click();
    await nextTick();
    expect(defaults().map((item) => item.checked)).toEqual([true, true]);
    for (const variant of ["while", "then"]) {
      await select(root, `.rcp--${variant} .rcp-item .ant-select`, "密度类型");
      const valueSelector = `.rcp--${variant} .rcp-cell:nth-child(3) .ant-select`;
      await select(root, valueSelector, "实性");
      await select(root, valueSelector, "毛玻璃");
      expect(
        root.querySelectorAll(`${valueSelector} .ant-select-selection-item`),
      ).toHaveLength(2);
    }
    // 回到单选不能擅自保留两项中的第一项；再次开启后可重新填写。
    toggle.click();
    await nextTick();
    expect(defaults().map((item) => item.checked)).toEqual([true, false]);
    expect(
      root.querySelector(
        ".rcp--then .rcp-cell:nth-child(3) .ant-select-selection-item",
      ),
    ).toBeNull();
    toggle.click();
    await nextTick();
    for (const variant of ["while", "then"]) {
      const selector = `.rcp--${variant} .rcp-cell:nth-child(3) .ant-select`;
      await select(root, selector, "实性");
      await select(root, selector, "毛玻璃");
      expect(
        root.querySelectorAll(`${selector} .ant-select-selection-item`),
      ).toHaveLength(2);
    }
    await click(root, "确认");
    await vi.waitFor(() =>
      expect(saved, document.body.textContent ?? "").toHaveBeenCalledOnce(),
    );
    const state = (await readTestMockRecord("generic-rule-design-v1")) as {
      rules: Rule[];
    };
    const rule = state.rules[0]!;
    expect(rule.genericProperties?.[0]?.optionsMultiple).toBe(true);
    expect(rule.ruleContent.then.conditions[0]?.value).toEqual([
      "solid",
      "ground",
    ]);
    dispose();
    const view = await mount("view", rule);
    await vi.waitFor(() =>
      expect(
        view.root
          .querySelector('[aria-label="是否多选"]')
          ?.getAttribute("aria-checked"),
      ).toBe("true"),
    );
    expect(
      view.root.querySelector<HTMLButtonElement>('[aria-label="是否多选"]')
        ?.disabled,
    ).toBe(true);
    expect(
      view.root.querySelectorAll(
        ".rcp--then .rcp-cell:nth-child(3) .ant-select-selection-item",
      ),
    ).toHaveLength(2);
    dispose();
    const edit = await mount("edit", rule);
    await vi.waitFor(() =>
      expect(
        edit.root
          .querySelector('[aria-label="是否多选"]')
          ?.getAttribute("aria-checked"),
      ).toBe("true"),
    );
    expect(
      edit.root.querySelector<HTMLButtonElement>('[aria-label="是否多选"]')
        ?.disabled,
    ).toBe(false);
  });
  it("从空白定义属性、配置IF/THEN并保存，无标签选择且不调用旧接口", async () => {
    const { root, saved } = await mount();
    expect(root.textContent).not.toContain("选择标签");
    await input(root, ".rcm-form input", "速度规则");
    await click(root, "新增属性");
    await input(root, '[aria-label="属性名称"]', "速度");
    await select(root, ".label-editor-attribute-row .ant-select", "数值");
    for (const variant of ["while", "then"]) {
      await select(root, `.rcp--${variant} .rcp-item .ant-select`, "速度");
      await input(root, `.rcp--${variant} .ant-input-number-input`, "2");
    }
    await click(root, "确认");
    await vi.waitFor(() => expect(saved).toHaveBeenCalledOnce());
    const state = (await readTestMockRecord("generic-rule-design-v1")) as {
      rules: Rule[];
    };
    expect(state.rules[0]).toMatchObject({
      ruleName: "速度规则",
      genericProperties: [
        { attributeName: "速度", config: { valueType: "NUMBER" } },
      ],
    });
    expect(state.rules[0]).not.toHaveProperty("labelId");
    const rule = state.rules[0]!;
    dispose();
    const view = await mount("view", rule);
    expect(view.root.textContent).not.toContain("选择标签");
    expect(
      view.root.querySelector<HTMLInputElement>('[aria-label="属性名称"]')
        ?.value,
    ).toBe("速度");
    expect(
      view.root.querySelector<HTMLInputElement>('[aria-label="属性名称"]')
        ?.disabled,
    ).toBe(true);
  });

  it("属性切换清空受影响条件，保存失败不关闭且保留输入", async () => {
    const { root, saved, closed } = await mount();
    await input(root, ".rcm-form input", "草稿");
    await click(root, "新增属性");
    await input(root, '[aria-label="属性名称"]', "结果");
    for (const variant of ["while", "then"]) {
      await select(root, `.rcp--${variant} .rcp-item .ant-select`, "结果");
      await input(root, `.rcp--${variant} .rcp-cell input.ant-input`, "成功");
    }
    await select(root, ".label-editor-attribute-row .ant-select", "数值");
    expect(
      root.querySelector<HTMLInputElement>(".rcp--then .ant-input-number-input")
        ?.value,
    ).toBe("");
    for (const variant of ["while", "then"])
      await input(root, `.rcp--${variant} .ant-input-number-input`, "0");
    failMockFileWrites();
    await click(root, "确认");
    await vi.waitFor(() =>
      expect(document.body.textContent).toContain("file storage unavailable"),
    );
    expect(saved).not.toHaveBeenCalled();
    expect(closed).not.toHaveBeenCalled();
    expect(
      root.querySelector<HTMLInputElement>('[aria-label="属性名称"]')?.value,
    ).toBe("结果");
  });

  it("文字false不变成布尔值，引用属性删除先确认且取消保留条件", async () => {
    const { root } = await mount();
    await input(root, ".rcm-form input", "文本约束");
    await click(root, "新增属性");
    await input(root, '[aria-label="属性名称"]', "结果");
    for (const variant of ["while", "then"]) {
      await select(root, `.rcp--${variant} .rcp-item .ant-select`, "结果");
      await input(root, `.rcp--${variant} .rcp-cell input.ant-input`, "false");
    }
    root.querySelector<HTMLButtonElement>('[aria-label="删除属性"]')!.click();
    await nextTick();
    await vi.waitFor(() =>
      expect(document.body.textContent).toContain("删除被引用的属性"),
    );
    const cancel = [
      ...document.body.querySelectorAll<HTMLButtonElement>(
        ".ant-modal-confirm-btns button",
      ),
    ].find((button) => button.textContent?.replace(/\s/g, "") === "取消")!;
    cancel.click();
    await nextTick();
    expect(
      root.querySelector<HTMLInputElement>(
        ".rcp--then .rcp-cell input.ant-input",
      )?.value,
    ).toBe("false");
    await click(root, "确认");
    await vi.waitFor(async () =>
      expect(await readTestMockRecord("generic-rule-design-v1")).toBeDefined(),
    );
    const state = (await readTestMockRecord("generic-rule-design-v1")) as {
      rules: Rule[];
    };
    expect(state.rules[0]?.ruleContent.then.conditions[0]?.value).toBe("false");
  });
});
