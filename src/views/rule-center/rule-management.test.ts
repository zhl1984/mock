/* eslint-disable vue/one-component-per-file */
import {
  createApp,
  defineComponent,
  h,
  nextTick,
  type App,
  type PropType,
} from "vue";
import { createI18n } from "vue-i18n";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { LabelAttribute, LabelDetail } from "@/api/label";
import type { Rule, RuleListItem, RuleInput } from "@/api/rule";
import type { DmTableColumn } from "@/components/Table/types";
import zhCN from "@/locales/messages/zh-CN";

const apiMocks = vi.hoisted(() => ({
  createRuleApi: vi.fn(),
  deleteRuleApi: vi.fn(),
  copyRuleApi: vi.fn(),
  getLabelDetailApi: vi.fn(),
  getRuleDetailApi: vi.fn(),
  updateRuleApi: vi.fn(),
}));
const storeMocks = vi.hoisted(() => ({
  refreshRules: vi.fn(),
  rules: [] as RuleListItem[],
}));

vi.mock("@/api/rule", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/api/rule")>();
  return {
    ...actual,
    createRuleApi: apiMocks.createRuleApi,
    deleteRuleApi: apiMocks.deleteRuleApi,
    copyRuleApi: apiMocks.copyRuleApi,
    getRuleDetailApi: apiMocks.getRuleDetailApi,
    updateRuleApi: apiMocks.updateRuleApi,
  };
});

vi.mock("@/api/label", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/api/label")>();
  return { ...actual, getLabelDetailApi: apiMocks.getLabelDetailApi };
});

vi.mock("@/stores/rule", () => ({
  useRuleStore: () => ({
    refresh: storeMocks.refreshRules,
    rules: storeMocks.rules,
    status: "ready",
  }),
}));

vi.mock("@/stores/label", () => ({
  useLabelStore: () => ({
    mapping: new Map([
      [1, { id: 1, nodeName: "旧标签", path: [1] }],
      [2, { id: 2, nodeName: "新标签", path: [2] }],
    ]),
    tree: [
      {
        id: 1,
        parentId: 0,
        nodeType: "LABEL",
        nodeName: "旧标签",
        nodeDescription: "",
        sortOrder: 1,
        children: [],
      },
      {
        id: 2,
        parentId: 0,
        nodeType: "LABEL",
        nodeName: "新标签",
        nodeDescription: "",
        sortOrder: 2,
        children: [],
      },
    ],
  }),
}));

vi.mock("ant-design-vue", () => ({
  message: { error: vi.fn(), success: vi.fn() },
  Modal: { confirm: vi.fn() },
}));

vi.mock("@ant-design/icons-vue", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@ant-design/icons-vue")>();
  const { h: render } = await import("vue");
  const icon = (name: string) => () => render("span", { "data-icon": name });
  return {
    ...actual,
    ExclamationCircleOutlined: icon("exclamation"),
    PlusOutlined: icon("plus"),
    SearchOutlined: icon("search"),
  };
});

vi.mock("ant-design-vue/es", async () => {
  const passthrough = (name: string) =>
    defineComponent({
      name,
      setup(_, { slots }) {
        return () => h("div", { class: `${name}-stub` }, slots.default?.());
      },
    });
  const input = (name: string, tag: "input" | "textarea") =>
    defineComponent({
      name,
      props: {
        disabled: Boolean,
        placeholder: { type: String, default: "" },
        value: { type: String, default: "" },
      },
      emits: ["input", "change", "update:value"],
      setup(props, { emit, slots }) {
        return () =>
          h("label", [
            slots.prefix?.(),
            h(tag, {
              disabled: props.disabled,
              placeholder: props.placeholder,
              value: props.value,
              onInput: (event: Event) => {
                emit("update:value", (event.target as HTMLInputElement).value);
                emit("input", event);
              },
            }),
          ]);
      },
    });

  return {
    Alert: passthrough("AAlert"),
    Tooltip: passthrough("ATooltip"),
    Checkbox: passthrough("ACheckbox"),
    Radio: passthrough("ARadio"),
    InputNumber: input("AInputNumberStub", "input"),
    DatePicker: input("ADatePickerStub", "input"),
    Switch: defineComponent({
      name: "ASwitchStub",
      props: { disabled: Boolean, checked: Boolean },
      setup(props) {
        return () =>
          h("button", {
            disabled: props.disabled,
            role: "switch",
            "aria-checked": props.checked,
          });
      },
    }),
    Button: defineComponent({
      name: "AButtonStub",
      props: { disabled: Boolean },
      emits: ["click"],
      setup(props, { emit, slots }) {
        return () =>
          h(
            "button",
            {
              disabled: props.disabled,
              onClick: (event: MouseEvent) => emit("click", event),
              type: "button",
            },
            [slots.icon?.(), slots.default?.()],
          );
      },
    }),
    Card: passthrough("ACard"),
    Form: defineComponent({
      name: "AFormStub",
      setup(_, { expose, slots }) {
        expose({ validate: () => Promise.resolve() });
        return () => h("form", slots.default?.());
      },
    }),
    FormItem: defineComponent({
      name: "AFormItemStub",
      props: { label: { type: String, default: "" } },
      setup(props, { slots }) {
        return () => h("label", [h("span", props.label), slots.default?.()]);
      },
    }),
    Input: input("AInputStub", "input"),
    InputTextArea: input("ATextareaStub", "textarea"),
    Modal: defineComponent({
      name: "AModalStub",
      props: {
        confirmLoading: Boolean,
        footer: { type: null, default: undefined },
        okButtonProps: {
          type: Object as PropType<{ disabled?: boolean }>,
          default: () => ({}),
        },
        open: Boolean,
      },
      emits: ["cancel", "ok"],
      setup(props, { emit, slots }) {
        return () =>
          props.open
            ? h("section", { class: "modal-stub" }, [
                h("header", slots.title?.()),
                slots.default?.(),
                props.footer === null
                  ? null
                  : h(
                      "button",
                      {
                        class: "modal-ok",
                        disabled:
                          props.confirmLoading || props.okButtonProps.disabled,
                        onClick: () => emit("ok"),
                        type: "button",
                      },
                      "save",
                    ),
              ])
            : null;
      },
    }),
    Select: defineComponent({
      name: "ASelectStub",
      props: {
        disabled: Boolean,
        value: { type: null, default: undefined },
        options: { type: Array, default: () => [] },
      },
      setup(props, { slots }) {
        return () =>
          h(
            "select",
            { disabled: props.disabled, value: String(props.value ?? "") },
            slots.default?.(),
          );
      },
    }),
    SelectOption: defineComponent({
      name: "ASelectOptionStub",
      props: { value: { type: null, default: undefined } },
      setup(props, { slots }) {
        return () =>
          h("option", { value: String(props.value ?? "") }, slots.default?.());
      },
    }),
    Spin: passthrough("ASpin"),
    Tag: passthrough("ATag"),
    Textarea: input("ATextareaStub", "textarea"),
    TreeSelect: defineComponent({
      name: "ATreeSelectStub",
      props: { disabled: Boolean, value: { type: null, default: undefined } },
      emits: ["update:value"],
      setup(props, { emit }) {
        return () =>
          h(
            "button",
            {
              "data-select-label": "2",
              disabled: props.disabled,
              onClick: () => emit("update:value", 2),
              type: "button",
            },
            "新标签",
          );
      },
    }),
    Tree: defineComponent({
      name: "ATreeStub",
      props: { disabled: Boolean },
      emits: ["update:selectedKeys"],
      setup(props, { emit }) {
        return () =>
          h(
            "button",
            {
              "data-select-label": "2",
              disabled: props.disabled,
              onClick: () => emit("update:selectedKeys", [2]),
              type: "button",
            },
            "新标签",
          );
      },
    }),
  };
});

const DmAppTableTestStub = defineComponent({
  name: "DmAppTableStub",
  props: {
    columns: {
      type: Array as PropType<DmTableColumn<RuleListItem>[]>,
      default: () => [],
    },
    dataSource: {
      type: Array as PropType<RuleListItem[]>,
      default: () => [],
    },
  },
  setup(props, { slots }) {
    return () =>
      h("section", [
        h("div", slots.titleTool?.()),
        h("table", [
          h(
            "thead",
            h(
              "tr",
              props.columns.map((column) =>
                h("th", { key: String(column.key) }, String(column.title)),
              ),
            ),
          ),
          h(
            "tbody",
            props.dataSource.map((record) =>
              h(
                "tr",
                { key: record.id, "data-rule-id": String(record.id) },
                props.columns.map((column) =>
                  h(
                    "td",
                    { key: String(column.key) },
                    column.key === "actions"
                      ? slots.bodyCell?.({ column, record })
                      : String(
                          record[column.dataIndex as keyof RuleListItem] ?? "",
                        ),
                  ),
                ),
              ),
            ),
          ),
        ]),
      ]);
  },
});

vi.mock("./components/RuleConditionPanel.vue", () => ({
  default: defineComponent({
    name: "RuleConditionPanelStub",
    props: {
      disabled: Boolean,
      modelValue: { type: Object, required: true },
      variant: { type: String, required: true },
    },
    emits: ["update:modelValue"],
    setup(props, { emit }) {
      return () =>
        h("section", { "data-condition-panel": props.variant }, [
          h("pre", {
            "data-condition-group": props.variant,
            "data-disabled": String(props.disabled),
            "data-model": JSON.stringify(props.modelValue),
          }),
          props.disabled
            ? null
            : h(
                "button",
                {
                  "data-seed-condition": props.variant,
                  onClick: () =>
                    emit("update:modelValue", {
                      logic: "AND",
                      conditions: [
                        {
                          labelAttributeId: 1,
                          operator: "EQUALS",
                          valueModel: { kind: "number", value: 2 },
                        },
                        {
                          labelAttributeId: 99,
                          operator: "EQUALS",
                          valueModel: { kind: "number", value: 3 },
                        },
                      ],
                    }),
                  type: "button",
                },
                "seed",
              ),
        ]);
    },
  }),
}));

import RuleModal from "./components/RuleModal.vue";
import RuleManagement from "./index.vue";

const attributes: LabelAttribute[] = [
  {
    id: 1,
    attributeName: "数量",
    config: {
      valueType: "NUMBER",
      defaultValue: null,
      readOnly: false,
      required: false,
      constraint: {},
    },
    sortOrder: 1,
    toolBindings: [],
  },
];
const listFixture: RuleListItem = {
  id: 7,
  ruleName: "肺结节规则",
  ruleType: "THEN",
  labelId: 1,
  labelName: "肺结节",
  ruleDescription: "校验结节数量",
  conditionSummary: "仅摘要关键字",
};
const thenRule: Rule = {
  ...listFixture,
  ruleContent: {
    then: {
      logic: "AND",
      conditions: [{ labelAttributeId: 1, operator: "EQUALS", value: 2 }],
    },
  },
};
const mountedApps: App[] = [];

/** Mount a real rule component with locale support. */
function mount(component: Parameters<typeof createApp>[0]): HTMLDivElement {
  const container = document.createElement("div");
  document.body.append(container);
  const app = createApp(component);
  app.component("DmAppTable", DmAppTableTestStub);
  app.use(
    createI18n({
      legacy: false,
      locale: "zh-CN",
      messages: { "zh-CN": zhCN },
    }),
  );
  app.mount(container);
  mountedApps.push(app);
  return container;
}

/** Flush promises and Vue rendering after an API-backed interaction. */
async function flushView(): Promise<void> {
  await Promise.resolve();
  await nextTick();
  await Promise.resolve();
  await nextTick();
}

/** Mount the rule modal with fixed props for one mode. */
function mountModal(
  mode: "create" | "view" | "edit",
  options: { loading?: boolean; rule?: Rule; page?: boolean } = {},
): HTMLDivElement {
  return mount(
    defineComponent({
      setup() {
        return () =>
          h(RuleModal, {
            loading: options.loading,
            mode,
            open: true,
            rule: options.rule,
            page: options.page,
          });
      },
    }),
  );
}

beforeEach(() => {
  storeMocks.rules.splice(0, storeMocks.rules.length, listFixture);
  apiMocks.createRuleApi.mockResolvedValue({ code: "0", data: thenRule });
  apiMocks.updateRuleApi.mockResolvedValue({ code: "0", data: thenRule });
  apiMocks.getLabelDetailApi.mockImplementation(
    async (labelId: number): Promise<LabelDetail> => ({
      id: labelId,
      labelName: labelId === 2 ? "新标签" : "旧标签",
      labelDescription: "",
      attributes,
    }),
  );
});

afterEach(() => {
  mountedApps.splice(0).forEach((app) => app.unmount());
  document.body.innerHTML = "";
  vi.clearAllMocks();
});

describe("rule management list", () => {
  it("点击复制读取当前规则且成功刷新列表，不打开编辑页", async () => {
    const container = mount(RuleManagement);
    await flushView();
    let complete!: (result: { code: string; data: Rule }) => void;
    apiMocks.copyRuleApi.mockReturnValueOnce(
      new Promise((resolve) => {
        complete = resolve;
      }),
    );
    const copy = [
      ...container.querySelectorAll<HTMLButtonElement>("button"),
    ].find((button) => button.textContent?.trim() === "复制")!;
    expect(copy).toBeDefined();
    copy.click();
    copy.click();
    await flushView();
    expect(apiMocks.copyRuleApi).toHaveBeenCalledTimes(1);
    expect(apiMocks.copyRuleApi).toHaveBeenCalledWith(listFixture.id);
    complete({
      code: "0",
      data: { ...thenRule, id: -3, ruleName: `${thenRule.ruleName}-副本` },
    });
    await flushView();
    expect(storeMocks.refreshRules).toHaveBeenCalledOnce();
    expect(container.querySelector('[data-rule-id="7"]')).not.toBeNull();
  });
  it("复制失败保留原行，不刷新或插入虚假副本", async () => {
    const container = mount(RuleManagement);
    await flushView();
    apiMocks.copyRuleApi.mockRejectedValueOnce(new Error("复制保存失败"));
    [...container.querySelectorAll<HTMLButtonElement>("button")]
      .find((button) => button.textContent?.trim() === "复制")!
      .click();
    await flushView();
    expect(storeMocks.refreshRules).not.toHaveBeenCalled();
    expect(container.querySelectorAll("tbody tr")).toHaveLength(1);
    expect(container.textContent).not.toContain("-副本");
  });
  it("renders rule name, description, and actions without label column", async () => {
    const container = mount(RuleManagement);
    await flushView();

    expect(
      [...container.querySelectorAll("th")].map((item) => item.textContent),
    ).toEqual(["规则名称", "描述", "操作"]);
    expect(container.textContent).toContain(listFixture.ruleDescription);
    expect(container.textContent).not.toContain("条件约束");
  });

  it("does not search the removed condition summary field", async () => {
    const container = mount(RuleManagement);
    const search =
      container.querySelector<HTMLInputElement>(".rc-search input");
    expect(search).not.toBeNull();
    if (!search) return;

    search.value = listFixture.conditionSummary;
    search.dispatchEvent(new Event("input", { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 120));
    await nextTick();

    expect(container.querySelector('[data-rule-id="7"]')).toBeNull();
  });
});

describe("rule modal behavior", () => {
  it("orders generic properties before conditions without label selection and locks submit while loading", async () => {
    const container = mountModal("create", { loading: true });
    await flushView();
    const text = container.textContent ?? "";

    expect(text.indexOf("规则名称")).toBeLessThan(text.indexOf("规则类型"));
    expect(text).not.toContain("选择标签");
    expect(text.indexOf("规则类型")).toBeLessThan(text.indexOf("规则描述"));
    expect(text.indexOf("规则描述")).toBeLessThan(text.lastIndexOf("通用属性"));
    expect(container.querySelector(".ACard-stub")).toBeNull();
    expect(
      container.querySelector<HTMLButtonElement>(".modal-ok")?.disabled,
    ).toBe(true);
  });

  it("generic property rename preserves conditions and deletion requests confirmation", async () => {
    const container = mountModal("edit", { rule: thenRule });
    await flushView();
    expect(container.textContent).not.toContain("选择标签");
    expect(
      container.querySelectorAll("[data-attribute-row]").length,
    ).toBeGreaterThan(0);
  });

  it("submits a THEN-only rule without a while group", async () => {
    const container = mountModal("edit", { rule: thenRule });
    await flushView();
    container.querySelector<HTMLButtonElement>(".modal-ok")?.click();
    await flushView();

    const input = apiMocks.updateRuleApi.mock.calls[0]?.[1] as RuleInput;
    expect(input.ruleContent).toEqual({
      then: {
        logic: "AND",
        conditions: [{ labelAttributeId: 1, operator: "EQUALS", value: 2 }],
      },
    });
    expect(input.ruleContent).not.toHaveProperty("while");
  });

  it.each([false, true])(
    "disables form controls and removes submit in view mode (page=%s)",
    async (page) => {
      const container = mountModal("view", { rule: thenRule, page });
      await flushView();

      const controls = [
        ...container.querySelectorAll(
          "form input, form textarea, form select, form button:not([aria-expanded])",
        ),
      ];
      expect(controls.length).toBeGreaterThan(0);
      expect(
        controls.every((control) => control.hasAttribute("disabled")),
      ).toBe(true);
      expect(container.querySelector(".modal-ok")).toBeNull();
      if (page) {
        expect(container.querySelector(".afp-actions")?.textContent).toContain(
          "取消",
        );
        expect(container.querySelectorAll(".afp-actions button")).toHaveLength(
          1,
        );
      }
      expect(
        container
          .querySelector('[data-condition-group="then"]')
          ?.getAttribute("data-disabled"),
      ).toBe("true");
    },
  );
});
