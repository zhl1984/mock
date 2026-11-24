import {
  createApp,
  defineComponent,
  h,
  nextTick,
  type App,
  type PropType,
} from "vue";
import { afterEach, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import type { ScenarioIframeLabelConfig } from "@/views/scenario-iframe/api";
import { validateSchemaValues } from "@/views/scenario-iframe/templates/propertyForm";
import type { DynamicFormField } from "@/dynamic-form/types";
import GlobalLabelPanel from "./GlobalLabelPanel.vue";
import type {
  ScenarioCollectHandler,
  ScenarioMessage,
} from "@/views/scenario-iframe/type";

const shared = await vi.hoisted(async () => {
  const { reactive } = await import("vue");
  return {
    route: reactive({
      params: { taskId: "1", itemId: "1" },
      query: { mode: "annotation" as string | undefined },
    }),
    load: vi.fn(),
    query: vi.fn().mockResolvedValue({ GLOBAL: [] }),
    error: vi.fn(),
  };
});
vi.mock("vue-router", () => ({ useRoute: () => shared.route }));
vi.mock("@/views/scenario-iframe/api", () => ({
  scenarioIframeApi: {
    getLabelConfig: shared.load,
    queryAnnotations: shared.query,
  },
}));
vi.mock("@/stores/theme", () => ({ useThemeStore: () => ({ isDark: false }) }));
vi.mock("ant-design-vue", () => ({ message: { error: shared.error } }));
vi.mock("@/utils/format", () => ({ formatDateTime: String }));
// 只替换表单边界，验证面板的分组编辑与任务切换，不绑定控件内部 DOM。
vi.mock("@/views/scenario-iframe/templates/PropertyForm.vue", () => ({
  default: defineComponent({
    props: {
      disabled: Boolean,
      schema: {
        type: Array as PropType<DynamicFormField[]>,
        default: () => [],
      },
      values: {
        type: Object as PropType<Record<string, unknown>>,
        required: true,
      },
    },
    emits: ["change"],
    setup(props, { emit, expose }) {
      // 保留真实字段规则，替换的只是表单渲染边界。
      expose({
        validateValues: () => validateSchemaValues(props.schema, props.values),
      });
      return () =>
        h(
          "button",
          {
            disabled: props.disabled,
            onClick: () => emit("change", { "7": "edited" }),
          },
          String(props.values["7"] ?? "empty"),
        );
    },
  }),
}));

/** 共用真实面板挂载，测试只替换表单边界。 */
function mountPanel(props: Record<string, unknown>) {
  return createApp(GlobalLabelPanel, props).use(i18n);
}

let app: App | undefined;
let root: HTMLDivElement;
afterEach(() => {
  app?.unmount();
  root?.remove();
  vi.clearAllMocks();
  shared.route.query.mode = "annotation";
});

it("提交校验每组必填属性，暂存允许不完整，补齐后可提交", async () => {
  const labels = config();
  for (const label of labels.labels) {
    label.attributes = [
      {
        attributeId: 7,
        attributeName: "环境",
        attributeDescription: null,
        sortOrder: null,
        config: { valueType: "TEXT", required: true },
      },
    ];
  }
  shared.load.mockResolvedValue(labels);
  const collectors = new Map<string, ScenarioCollectHandler>();
  root = document.createElement("div");
  app = mountPanel({
    registerCollector: (purpose: string, handler: ScenarioCollectHandler) => {
      collectors.set(purpose, handler);
      return () => collectors.delete(purpose);
    },
  });
  app.mount(root);
  await settle();
  expect(
    await collectors.get("annotation-draft")?.({ purpose: "annotation-draft" }),
  ).toHaveProperty("data.GLOBAL");
  const submit = () =>
    collectors.get("annotation-submit")?.({ purpose: "annotation-submit" });
  expect(await submit()).toMatchObject({
    valid: false,
    errors: [{ field: "GLOBAL.1.7" }, { field: "GLOBAL.2.7" }],
  });
  root.querySelectorAll("button")[0]?.click();
  await nextTick();
  expect(await submit()).toMatchObject({
    valid: false,
    errors: [{ field: "GLOBAL.2.7" }],
  });
  root.querySelectorAll("button")[1]?.click();
  await nextTick();
  expect(await submit()).toHaveProperty("data.GLOBAL");
});

it.each([undefined, "annotation", "re", "qc", "readonly", "unknown"])(
  "%s 模式正确控制编辑，切换模式时拦截只读变更并保留快照",
  async (mode) => {
    shared.route.query.mode = mode;
    shared.load.mockResolvedValue(config());
    root = document.createElement("div");
    document.body.append(root);

    const panelProps = {
      registerMessageHandler: (
        handler: (event: ScenarioMessage<string>) => void,
      ) => {
        void handler;
        return () => {};
      },
    };
    app = mountPanel(panelProps);
    app.mount(root);
    await settle();
    expect(root.querySelector(".ant-spin")).toBeNull();
    await nextTick();
    const button = root.querySelector("button")!;
    expect(button.disabled).toBe(
      ![undefined, "annotation", "re"].includes(mode),
    );
    for (const readonlyMode of ["qc", "readonly"]) {
      shared.route.query.mode = readonlyMode;
      await nextTick();
      expect(button.disabled).toBe(true);
      // 直接分发事件模拟迟到的子表单回调，不能绕过面板写入权限。
      button.dispatchEvent(new MouseEvent("click"));
      await nextTick();
      expect(button.textContent).toBe("empty");
    }
    shared.route.query.mode = "re";
    await nextTick();
    expect(button.disabled).toBe(false);
    button.click();
    await nextTick();
    expect(button.textContent).toBe("edited");
    shared.route.query.mode = "readonly";
    await nextTick();
    expect(button.disabled).toBe(true);
    expect(button.textContent).toBe("edited");
    expect(shared.load).toHaveBeenCalledTimes(1);
  },
);

/** 构造两组使用相同属性 ID 的配置，防止分组之间串值。 */
function config(name = "环境"): ScenarioIframeLabelConfig {
  return {
    taskId: 1,
    projectCode: "p",
    labelTemplateId: 1,
    labelTemplateVersionId: 1,
    labels: [
      ...[1, 2]
        .map((id) => ({
          labelId: id,
          labelName: `${name}${id}`,
          labelColor: null,
          toolBinding: null,
          attributes: [],
        }))
        .map((label) => ({ ...label, labelType: "GLOBAL" as const })),
    ],
  };
}

/** 等待加载 Promise 与 Vue 渲染队列完成。 */
async function settle() {
  await Promise.resolve();
  await new Promise((resolve) => setTimeout(resolve, 0));
  await nextTick();
}

it("全局标签独立编辑，切换任务清空旧值且忽略过期响应", async () => {
  let resolveOld: ((value: ScenarioIframeLabelConfig) => void) | undefined;
  shared.route.params.taskId = "1";
  shared.load
    .mockResolvedValueOnce(config())
    .mockImplementationOnce(
      () =>
        new Promise<ScenarioIframeLabelConfig>((resolve) => {
          resolveOld = resolve;
        }),
    )
    .mockResolvedValueOnce(config("新任务"));
  root = document.createElement("div");
  document.body.append(root);
  const collectors = new Map<string, ScenarioCollectHandler>();
  const unregister = vi.fn();
  const panelProps = {
    registerMessageHandler: (
      handler: (event: ScenarioMessage<string>) => void,
    ) => {
      receive = handler;
      return vi.fn();
    },
    registerCollector: (purpose: string, handler: ScenarioCollectHandler) => {
      collectors.set(purpose, handler);
      return unregister;
    },
  };

  app = mountPanel(panelProps);
  app.mount(root);
  await settle();
  expect(root.querySelector(".ant-spin")).toBeNull();
  expect(shared.load).toHaveBeenCalledWith("1", "GLOBAL");
  const buttons = root.querySelectorAll("button");
  buttons[0]?.click();
  await nextTick();
  expect(
    Array.from(root.querySelectorAll("button"), (button) => button.textContent),
  ).toEqual(["edited", "empty"]);
  for (const purpose of ["annotation-draft", "annotation-submit"]) {
    expect(await collectors.get(purpose)?.({ purpose })).toEqual({
      data: {
        GLOBAL: [
          {
            frontId: "global:1",
            reviewAction: "ADD",
            classAttributes: { modelObject: null, frontObject: null },
            labelId: 1,
            name: "环境1",
            labelAttributes: { "7": "edited" },
          },
          {
            frontId: "global:2",
            reviewAction: "ADD",
            classAttributes: { modelObject: null, frontObject: null },
            labelId: 2,
            name: "环境2",
            labelAttributes: {},
          },
        ],
      },
    });
  }
  shared.route.params.taskId = "2";
  await settle();
  expect(root.querySelectorAll("button")).toHaveLength(0);
  expect(
    await collectors.get("annotation-draft")?.({ purpose: "annotation-draft" }),
  ).toMatchObject({ valid: false });
  shared.route.params.taskId = "3";
  await settle();
  resolveOld?.(config("过期"));
  await settle();
  expect(root.querySelector(".ant-spin")).toBeNull();
  await nextTick();
  expect(root.textContent).toContain("新任务1");
  expect(root.textContent).not.toContain("过期");
  expect(
    Array.from(root.querySelectorAll("button"), (button) => button.textContent),
  ).toEqual(["empty", "empty"]);
  app.unmount();
  app = undefined;
  expect(unregister).toHaveBeenCalledTimes(2);
});

it("自主查询 GLOBAL 并保留历史属性供收集，不向场景发送状态", async () => {
  shared.load.mockResolvedValue(config());
  shared.query.mockResolvedValueOnce({
    GLOBAL: [{ id: 9, labelId: 2, labelAttributes: { "7": "history" } }],
  });
  const collectors = new Map<string, ScenarioCollectHandler>();
  const state = vi.fn();
  root = document.createElement("div");
  app = mountPanel({
    onState: state,
    registerCollector: (purpose: string, handler: ScenarioCollectHandler) => {
      collectors.set(purpose, handler);
      return () => collectors.delete(purpose);
    },
  });
  app.mount(root);
  await settle();
  expect(shared.query).toHaveBeenCalledWith(
    shared.route.params.taskId,
    shared.route.params.itemId,
    { scope: { targetTypes: ["GLOBAL"] } },
  );
  expect(root.querySelectorAll("button")[1]?.textContent).toBe("history");
  expect(
    await collectors.get("annotation-draft")?.({ purpose: "annotation-draft" }),
  ).toMatchObject({
    data: {
      GLOBAL: [
        { labelId: 1 },
        { id: 9, labelId: 2, labelAttributes: { "7": "history" } },
      ],
    },
  });
  expect(state).not.toHaveBeenCalled();
});
