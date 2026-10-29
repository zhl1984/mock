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

import type {
  QualityPlan,
  QualityPlanInput,
  QualityPlanListItem,
} from "@/api/quality-plan";
import type { DmTableColumn, DmTableQuery } from "@/components/Table/types";
import zhCN from "@/locales/messages/zh-CN";

const apiMocks = vi.hoisted(() => ({
  getQualityPlanListApi: vi.fn(),
  getQualityPlanDetailApi: vi.fn(),
  createQualityPlanApi: vi.fn(),
  updateQualityPlanApi: vi.fn(),
  deleteQualityPlanApi: vi.fn(),
}));
const storeMocks = vi.hoisted(() => ({ refresh: vi.fn() }));
const modalMocks = vi.hoisted(() => ({ confirm: vi.fn() }));
const routerMocks = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>();
  return { ...actual, useRouter: () => routerMocks };
});

vi.mock("@/api/quality-plan", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/api/quality-plan")>();
  return { ...actual, ...apiMocks };
});

vi.mock("@/stores/quality-plan", () => ({
  useQualityPlanStore: () => ({ refresh: storeMocks.refresh }),
}));

vi.mock("ant-design-vue", () => ({
  Modal: modalMocks,
  message: { error: vi.fn(), success: vi.fn() },
}));

vi.mock("ant-design-vue/es", async () => {
  const { computed, defineComponent, h, inject, provide } = await import("vue");
  const radioGroupKey = Symbol("radio-group");
  const radioDisabledKey = Symbol("radio-disabled");
  const passthrough = (name: string) =>
    defineComponent({
      name,
      setup(_, { slots }) {
        return () => h("div", { class: name }, slots.default?.());
      },
    });
  const input = (name: string, tag: "input" | "textarea") =>
    defineComponent({
      name,
      props: { disabled: Boolean, value: { type: null, default: undefined } },
      emits: ["update:value", "change"],
      setup(props, { emit, slots }) {
        return () =>
          h(
            tag,
            {
              disabled: props.disabled,
              type: name.includes("Number") ? "number" : undefined,
              value: props.value as string | number | undefined,
              onChange: (event: Event) => {
                const value = (event.target as HTMLInputElement).value;
                emit("update:value", value);
                emit("change", value);
              },
              onInput: (event: Event) =>
                emit("update:value", (event.target as HTMLInputElement).value),
            },
            slots.default?.(),
          );
      },
    });
  const select = defineComponent({
    name: "ASelect",
    props: { disabled: Boolean, value: { type: String, default: "" } },
    emits: ["update:value", "change"],
    setup(props, { emit, slots }) {
      return () =>
        h(
          "select",
          {
            disabled: props.disabled,
            value: props.value,
            onChange: (event: Event) => {
              const value = (event.target as HTMLSelectElement).value;
              emit("update:value", value);
              emit("change", value);
            },
          },
          slots.default?.(),
        );
    },
  });
  const selectOption = defineComponent({
    name: "ASelectOption",
    props: { value: { type: String, default: "" } },
    setup(props, { slots }) {
      return () => h("option", { value: props.value }, slots.default?.());
    },
  });
  const radioGroup = defineComponent({
    name: "ARadioGroup",
    props: { value: { type: String, default: "" }, disabled: Boolean },
    emits: ["update:value", "change"],
    setup(props, { emit, slots }) {
      provide(
        radioGroupKey,
        computed(() => props.value),
      );
      provide(
        radioDisabledKey,
        computed(() => props.disabled),
      );
      return () =>
        h(
          "div",
          {
            onChange: (event: Event) => {
              const value = (event.target as HTMLInputElement).value;
              emit("update:value", value);
              emit("change", value);
            },
          },
          slots.default?.({ value: props.value }),
        );
    },
  });
  const radio = defineComponent({
    name: "ARadio",
    props: {
      value: { type: String, default: "" },
    },
    setup(props, { slots }) {
      const groupValue = inject(
        radioGroupKey,
        computed(() => ""),
      );
      const disabled = inject(
        radioDisabledKey,
        computed(() => false),
      );
      return () =>
        h("label", [
          h("input", {
            disabled: disabled.value,
            checked: groupValue.value === props.value,
            type: "radio",
            value: props.value,
          }),
          slots.default?.(),
        ]);
    },
  });
  const modal = defineComponent({
    name: "AModal",
    props: { open: Boolean },
    setup(props, { slots }) {
      return () =>
        props.open
          ? h("section", { class: "modal-stub" }, [
              slots.default?.(),
              slots.footer?.(),
            ])
          : null;
    },
  });
  const formItem = defineComponent({
    name: "AFormItem",
    inheritAttrs: false,
    props: {
      label: { type: String, default: "" },
      name: { type: null, default: undefined },
      noStyle: Boolean,
      rules: { type: null, default: undefined },
    },
    setup(props, { slots }) {
      return () =>
        props.noStyle
          ? h("span", { style: "display: contents" }, slots.default?.())
          : h("div", [
              props.label ? h("label", props.label) : null,
              slots.default?.(),
            ]);
    },
  });
  return {
    Button: defineComponent({
      name: "AButton",
      inheritAttrs: false,
      props: { disabled: Boolean },
      emits: ["click"],
      setup(props, { attrs, emit, slots }) {
        return () =>
          h(
            "button",
            {
              ...attrs,
              disabled: props.disabled,
              type: "button",
              onClick: (event: MouseEvent) => emit("click", event),
            },
            [slots.icon?.(), slots.default?.()],
          );
      },
    }),
    Card: defineComponent({
      name: "ACard",
      setup(_, { slots }) {
        return () =>
          h("section", { class: "quality-plan-level-card" }, [
            h("header", slots.title?.()),
            slots.extra?.(),
            slots.default?.(),
          ]);
      },
    }),
    Col: passthrough("ACol"),
    Form: defineComponent({
      name: "AForm",
      props: { disabled: Boolean },
      setup(_, { expose, slots }) {
        expose({
          validateFields: () => Promise.resolve(),
          clearValidate: () => undefined,
        });
        return () => h("form", slots.default?.());
      },
    }),
    FormItem: formItem,
    Input: input("AInput", "input"),
    InputNumber: input("AInputNumber", "input"),
    InputTextArea: input("ATextarea", "textarea"),
    Radio: radio,
    RadioGroup: radioGroup,
    Empty: passthrough("AEmpty"),
    Result: passthrough("AResult"),
    Textarea: input("ATextarea", "textarea"),
    Row: passthrough("ARow"),
    Select: select,
    SelectOption: selectOption,
    Spin: passthrough("ASpin"),
    Tooltip: passthrough("ATooltip"),
    Modal: modal,
  };
});

vi.mock("@ant-design/icons-vue", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@ant-design/icons-vue")>();
  return {
    ...actual,
    DeleteOutlined: () => h("span", { "data-icon": "delete" }),
    PlusOutlined: () => h("span", { "data-icon": "plus" }),
    SearchOutlined: () => h("span", { "data-icon": "search" }),
  };
});

import QualityPlanModal from "./components/QualityPlanModal.vue";
import QualityPlanList from "./index.vue";

const mountedApps: App[] = [];

/** 挂载真实方案表单，按需接收提交副本验证页面数据流转。 */
function mountModal(
  mode: "create" | "view" | "edit",
  plan: QualityPlan | null = null,
  page = false,
  onSubmit?: (input: QualityPlanInput) => void,
): HTMLDivElement {
  const container = document.createElement("div");
  document.body.append(container);
  const app = createApp(QualityPlanModal, {
    open: true,
    page,
    mode,
    plan,
    detailLoading: false,
    submitting: false,
    onSubmit,
  });
  app.use(
    createI18n({ legacy: false, locale: "zh-CN", messages: { "zh-CN": zhCN } }),
  );
  app.mount(container);
  mountedApps.push(app);
  return container;
}

let emitTableQuery: ((query: DmTableQuery) => void) | undefined;

const tableStub = defineComponent({
  name: "DmAppTable",
  props: {
    columns: {
      type: Array as PropType<DmTableColumn<QualityPlanListItem>[]>,
      default: () => [],
    },
    dataSource: {
      type: Array as PropType<
        Array<QualityPlanListItem & Record<string, unknown>>
      >,
      default: () => [],
    },
  },
  emits: ["filter"],
  setup(props, { emit, slots }) {
    // 从表格边界触发真实页面筛选，避免在测试中复制页面过滤逻辑。
    emitTableQuery = (query) => emit("filter", query);
    const emitOriginalReviewFilter = () =>
      emit("filter", {
        filters: { dataFlow: ["original"] },
        pagination: { current: 1, pageSize: 20 },
      } satisfies DmTableQuery);

    return () =>
      h("section", { class: "quality-plan-table-stub" }, [
        h(
          "div",
          { class: "quality-plan-table-headers" },
          props.columns.map((column) =>
            h(
              "span",
              {
                "data-column-key": String(column.key),
                "data-filter-options":
                  column.dmFilter?.options
                    ?.map((option) => option.label)
                    .join(",") ?? "",
              },
              String(column.title),
            ),
          ),
        ),
        h(
          "div",
          { class: "quality-plan-table-rows" },
          props.dataSource.map((record) =>
            h("div", { class: "quality-plan-table-row" }, [
              String(record.name),
              String(record.levelCount),
              String(record.dataFlowDisplay ?? ""),
              String(record.description),
              slots.bodyCell?.({
                column: props.columns.find(
                  (column) => column.key === "actions",
                ),
                record,
              }),
            ]),
          ),
        ),
        h(
          "button",
          { type: "button", onClick: emitOriginalReviewFilter },
          "筛选原人复审",
        ),
      ]);
  },
});

function mountList(): HTMLDivElement {
  const container = document.createElement("div");
  document.body.append(container);
  const app = createApp(QualityPlanList);
  app.component("DmAppTable", tableStub);
  app.use(
    createI18n({ legacy: false, locale: "zh-CN", messages: { "zh-CN": zhCN } }),
  );
  app.mount(container);
  mountedApps.push(app);
  return container;
}

async function flushView() {
  await nextTick();
  await Promise.resolve();
  await nextTick();
}

beforeEach(() => {
  modalMocks.confirm.mockReset();
  modalMocks.confirm.mockImplementation(({ onOk }: { onOk?: () => void }) =>
    onOk?.(),
  );
  apiMocks.getQualityPlanListApi.mockResolvedValue({
    list: [
      {
        id: 1,
        name: "默认方案",
        description: "方案说明",
        levelCount: 1,
      },
    ],
    page: 1,
    pageSize: 20,
    total: 1,
  });
});

afterEach(() => {
  mountedApps.splice(0).forEach((app) => app.unmount());
  document.body.innerHTML = "";
  vi.clearAllMocks();
});

describe("quality plan modal", () => {
  it("新建页面使用工作流节点表格替换质检层级卡片", () => {
    const container = mountModal("create", null, true);
    expect(container.querySelector(".modal-stub")).toBeNull();
    expect(container.textContent).not.toContain("新建方案");
    expect(container.textContent).not.toContain("节点配置");
    expect(container.textContent).toContain("节点名称");
    expect(container.textContent).toContain("抽样比例");
    expect(container.textContent).toContain("数据流转");
    expect(container.textContent).not.toContain("质检层级与顺序");
    expect(
      container.querySelectorAll(".quality-plan-workflow-row"),
    ).toHaveLength(1);
    const inputValues = [
      ...container.querySelectorAll<HTMLInputElement>("input"),
    ].map((input) => input.value);
    expect(inputValues).toContain("一审");
    expect(inputValues).not.toContain("质检");
    expect(container.textContent).toContain("团队复审");
    expect(container.textContent).not.toContain("随机复审");
    expect(container.textContent).toContain("描述");
    expect(container.textContent).not.toContain("质检方案描述");
    const pageText = container.textContent ?? "";
    expect(pageText.indexOf("描述")).toBeGreaterThan(
      pageText.indexOf("添加工作流节点"),
    );
    expect(container.querySelector(".afp-actions")?.textContent).toContain(
      "取消",
    );
    expect(container.querySelector(".afp-actions")?.textContent).toContain(
      "确认",
    );
  });

  it("仅支持添加和删除工作流节点，不提供复制入口", async () => {
    const container = mountModal("create", null, true);
    expect(container.querySelector('[aria-label="复制节点"]')).toBeNull();
    const addButton = [
      ...container.querySelectorAll<HTMLButtonElement>("button"),
    ].find((button) => button.textContent?.includes("添加工作流节点"));
    addButton?.click();
    await flushView();
    expect(
      container.querySelectorAll(".quality-plan-workflow-row"),
    ).toHaveLength(2);

    container
      .querySelectorAll<HTMLButtonElement>('[aria-label="删除节点"]')[1]
      ?.click();
    await flushView();
    expect(
      container.querySelectorAll(".quality-plan-workflow-row"),
    ).toHaveLength(1);
  });

  it("默认原人复审，可选择专家复审提交，追加节点仍默认原人复审", async () => {
    const submit = vi.fn();
    const container = mountModal("create", null, true, submit);
    const rows = () => [
      ...container.querySelectorAll(".quality-plan-workflow-row"),
    ];
    const radios = (row: Element) => [
      ...row.querySelectorAll<HTMLInputElement>('input[type="radio"]'),
    ];
    expect(radios(rows()[0]).map((input) => input.value)).toEqual([
      "original",
      "expert",
      "automatic",
    ]);
    expect(
      radios(rows()[0]).map((input) =>
        input.parentElement?.textContent?.trim(),
      ),
    ).toEqual(["原人复审", "专家复审", "团队复审"]);
    expect(radios(rows()[0]).find((input) => input.checked)?.value).toBe(
      "original",
    );
    const name = container.querySelector<HTMLInputElement>(
      'input:not([type="radio"]):not([type="number"])',
    )!;
    name.value = "专家复审方案";
    name.dispatchEvent(new Event("input", { bubbles: true }));
    radios(rows()[0])
      .find((input) => input.value === "expert")!
      .click();
    await flushView();
    expect(radios(rows()[0]).find((input) => input.checked)?.value).toBe(
      "expert",
    );
    [...container.querySelectorAll<HTMLButtonElement>("button")]
      .find((button) => button.textContent?.includes("添加工作流节点"))!
      .click();
    await flushView();
    expect(rows()).toHaveLength(2);
    expect(radios(rows()[1]).find((input) => input.checked)?.value).toBe(
      "original",
    );
    [...container.querySelectorAll<HTMLButtonElement>(".afp-actions button")]
      .find((button) => button.textContent?.trim() === "确认")!
      .click();
    await flushView();
    expect(submit).toHaveBeenCalledOnce();
    const data = submit.mock.calls[0][0] as QualityPlanInput;
    expect(data.levels.map((level) => level.assignmentMode)).toEqual([
      "expert",
      "original",
    ]);
  });

  it.each(["view", "edit"] as const)(
    "%s 页按原有数据回显三种复审方式",
    (mode) => {
      const container = mountModal(
        mode,
        {
          id: 1,
          name: "方案",
          description: "",
          levels: ["original", "expert", "automatic"].map(
            (assignmentMode, index) => ({
              id: index + 1,
              draftKey: `level-${index}`,
              name: `节点${index + 1}`,
              levelOrder: index + 1,
              scope: "sample",
              sampleRate: 100,
              executionMode: "single",
              assignmentMode,
            }),
          ),
        },
        true,
      );
      const rows = [
        ...container.querySelectorAll(".quality-plan-workflow-row"),
      ];
      expect(
        rows.map(
          (row) =>
            row.querySelector<HTMLInputElement>('input[type="radio"]:checked')
              ?.value,
        ),
      ).toEqual(["original", "expert", "automatic"]);
      expect(
        [
          ...container.querySelectorAll<HTMLInputElement>(
            'input[type="radio"]',
          ),
        ].every((input) => input.disabled === (mode === "view")),
      ).toBe(true);
    },
  );

  it.each(["view", "edit"] as const)(
    "%s 二级页使用与新建页一致的工作流节点布局",
    (mode) => {
      const container = mountModal(
        mode,
        {
          id: 1,
          name: "方案",
          description: "描述",
          levels: [
            {
              id: 2,
              draftKey: "level-2",
              name: "一审",
              levelOrder: 1,
              scope: "sample",
              sampleRate: 30,
              executionMode: "single",
              assignmentMode: "automatic",
            },
          ],
        },
        true,
      );

      expect(
        container.querySelectorAll(".quality-plan-workflow-row"),
      ).toHaveLength(1);
      expect(
        container.querySelector("form .quality-plan-level-card"),
      ).toBeNull();
      expect(container.textContent).toContain("节点名称");
      expect(container.textContent).toContain("抽样比例");
      expect(container.textContent).toContain("数据流转");
      if (mode === "view") {
        expect(container.textContent).not.toContain("添加工作流节点");
        expect(container.querySelector('[aria-label="复制节点"]')).toBeNull();
        expect(container.querySelector('[aria-label="删除节点"]')).toBeNull();
      } else {
        expect(container.textContent).toContain("添加工作流节点");
        expect(container.querySelector('[aria-label="复制节点"]')).toBeNull();
        expect(
          container.querySelector('[aria-label="删除节点"]'),
        ).not.toBeNull();
      }
    },
  );

  it("starts create mode with one initial inspection level", () => {
    const container = mountModal("create");
    expect(
      [...container.querySelectorAll<HTMLInputElement>("input")].some(
        (input) => input.value === "初检",
      ),
    ).toBe(true);
    expect(container.querySelectorAll(".quality-plan-level-card")).toHaveLength(
      1,
    );
  });

  it("appends the next level and keeps at least one level", async () => {
    const container = mountModal("create");
    container.querySelector<HTMLButtonElement>("button")?.click();
    await flushView();

    expect(container.querySelectorAll(".quality-plan-level-card")).toHaveLength(
      2,
    );
    expect(container.textContent).toContain("第2级");
    const removeButtons = container.querySelectorAll<HTMLButtonElement>(
      '[aria-label="删除本级"]',
    );
    expect(removeButtons).toHaveLength(2);
    removeButtons[0]?.click();
    await flushView();
    expect(container.querySelectorAll(".quality-plan-level-card")).toHaveLength(
      1,
    );
    expect(modalMocks.confirm).toHaveBeenCalledTimes(1);
    expect(
      container.querySelector<HTMLButtonElement>('[aria-label="删除本级"]')
        ?.disabled,
    ).toBe(true);
  });

  it("links scope and sample rate", async () => {
    const container = mountModal("create");
    const scope = container.querySelector<HTMLSelectElement>("select");
    expect(scope).not.toBeNull();
    if (!scope) return;

    scope.value = "sample";
    scope.dispatchEvent(new Event("change", { bubbles: true }));
    await flushView();
    const sampleRate = container.querySelector<HTMLInputElement>(
      "input[type='number']",
    );
    expect(sampleRate?.value).toBe("");

    scope.value = "full";
    scope.dispatchEvent(new Event("change", { bubbles: true }));
    await flushView();
    expect(sampleRate?.value).toBe("100");
    expect(sampleRate?.disabled).toBe(true);
  });

  it.each([false, true])(
    "disables fields and hides mutation controls in view mode (page=%s)",
    (page) => {
      const container = mountModal(
        "view",
        {
          id: 1,
          name: "方案",
          description: "描述",
          levels: [
            {
              id: 2,
              draftKey: "level-2",
              name: "初检",
              levelOrder: 1,
              scope: "full",
              sampleRate: 100,
              executionMode: "single",
              assignmentMode: "automatic",
            },
          ],
        },
        page,
      );
      expect(container.querySelector<HTMLInputElement>("input")?.value).toBe(
        "方案",
      );
      expect(container.textContent).not.toContain("增加一级");
      expect(container.querySelector('[aria-label="删除本级"]')).toBeNull();
      expect(container.querySelector<HTMLInputElement>("input")?.disabled).toBe(
        true,
      );
      if (page) {
        expect(container.textContent).not.toContain("返回列表");
        expect(container.querySelector(".afp-actions")?.textContent).toBe("");
        expect(container.querySelectorAll(".afp-actions button")).toHaveLength(
          0,
        );
      } else {
        expect(container.textContent).toContain("关闭");
      }
    },
  );
});

describe("quality plan list", () => {
  it("节点层级按实际记录生成去重升序选项，并支持精确多选及清空", async () => {
    apiMocks.getQualityPlanListApi.mockResolvedValueOnce({
      list: [
        { id: 1, name: "三层方案", description: "", levelCount: 3 },
        { id: 2, name: "单层方案", description: "", levelCount: 1 },
        { id: 3, name: "双层方案", description: "", levelCount: 2 },
        { id: 4, name: "另一单层方案", description: "", levelCount: 1 },
      ],
      page: 1,
      pageSize: 20,
      total: 4,
    });
    const container = mountList();
    await flushView();
    expect(
      container
        .querySelector('[data-column-key="levels"]')
        ?.getAttribute("data-filter-options"),
    ).toBe("1 级,2 级,3 级");

    emitTableQuery?.({
      filters: { levels: [[1]] },
      pagination: { current: 1, pageSize: 20 },
    });
    await flushView();
    expect(container.querySelectorAll(".quality-plan-table-row")).toHaveLength(
      2,
    );
    expect(
      container.querySelector(".quality-plan-table-rows")?.textContent,
    ).not.toContain("双层方案");

    emitTableQuery?.({
      filters: { levels: [[1, 3]] },
      pagination: { current: 1, pageSize: 20 },
    });
    await flushView();
    expect(container.querySelectorAll(".quality-plan-table-row")).toHaveLength(
      3,
    );
    expect(
      container.querySelector(".quality-plan-table-rows")?.textContent,
    ).toContain("三层方案");

    emitTableQuery?.({
      filters: { levels: [[3]] },
      pagination: { current: 1, pageSize: 20 },
    });
    await flushView();
    expect(container.querySelectorAll(".quality-plan-table-row")).toHaveLength(
      1,
    );
    expect(
      container.querySelector(".quality-plan-table-rows")?.textContent,
    ).toContain("三层方案");

    emitTableQuery?.({
      filters: { levels: [] },
      pagination: { current: 1, pageSize: 20 },
    });
    await flushView();
    expect(container.querySelectorAll(".quality-plan-table-row")).toHaveLength(
      4,
    );
    expect(
      container
        .querySelector('[data-column-key="levels"]')
        ?.getAttribute("data-filter-options"),
    ).toBe("1 级,2 级,3 级");
  });

  it("按指定顺序展示字段并支持数据流转筛选", async () => {
    const container = mountList();
    await flushView();

    const headers = [
      ...container.querySelectorAll<HTMLElement>("[data-column-key]"),
    ].map((element) => element.textContent);
    expect(headers).toEqual([
      "方案名称",
      "节点层级",
      "数据流转",
      "描述",
      "操作",
    ]);
    expect(
      container.querySelector(".quality-plan-table-rows")?.textContent,
    ).toContain("团队复审");
    expect(
      container
        .querySelector('[data-column-key="dataFlow"]')
        ?.getAttribute("data-filter-options"),
    ).toBe("团队复审,原人复审");
    expect(
      [...container.querySelectorAll<HTMLButtonElement>("button")].map(
        (button) => button.textContent?.trim(),
      ),
    ).toEqual(expect.arrayContaining(["查看", "编辑", "删除"]));
    const filterButton = [...container.querySelectorAll("button")].find(
      (button) => button.textContent === "筛选原人复审",
    );
    filterButton?.click();
    await flushView();
    expect(container.querySelectorAll(".quality-plan-table-row")).toHaveLength(
      0,
    );
  });
});
