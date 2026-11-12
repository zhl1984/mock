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
    error: vi.fn(),
  };
});
vi.mock("vue-router", () => ({ useRoute: () => shared.route }));
vi.mock("@/views/scenario-iframe/api", () => ({
  scenarioIframeApi: { getLabelConfig: shared.load },
}));
vi.mock("@/stores/theme", () => ({ useThemeStore: () => ({ isDark: false }) }));
vi.mock("ant-design-vue", () => ({ message: { error: shared.error } }));
vi.mock("@/utils/format", () => ({ formatDateTime: String }));
// 只替换表单边界，验证面板的分组编辑与任务切换，不绑定控件内部 DOM。
vi.mock("@/views/scenario-iframe/templates/PropertyForm.vue", () => ({
  default: defineComponent({
    props: {
      disabled: Boolean,
      values: {
        type: Object as PropType<Record<string, unknown>>,
        required: true,
      },
    },
    emits: ["change"],
    setup(props, { emit }) {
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

let app: App | undefined;
let root: HTMLDivElement;
afterEach(() => {
  app?.unmount();
  root?.remove();
  vi.clearAllMocks();
  shared.route.query.mode = "annotation";
});

it.each([undefined, "annotation", "re", "qc", "readonly", "unknown"])(
  "%s 模式正确控制编辑，切换模式时拦截只读变更并保留快照",
  async (mode) => {
    shared.route.query.mode = mode;
    shared.load.mockResolvedValue(config());
    root = document.createElement("div");
    document.body.append(root);
    let receive: (event: ScenarioMessage<string>) => void = () => {};
    const panelProps = {
      registerMessageHandler: (handler: typeof receive) => {
        receive = handler;
        return () => {};
      },
    };
    app = createApp(GlobalLabelPanel, panelProps).use(i18n);
    app.mount(root);
    await settle();
    expect(root.querySelector(".ant-spin")).not.toBeNull();
    expect(root.querySelector("button")).toBeNull();
    receive({
      channel: "scenario-annotation",
      protocolVersion: "1.0",
      source: "scenario",
      target: "label",
      type: "SCENARIO_DATA_INIT",
      payload: null,
    });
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
          toolBindings: null,
          attributes: [],
        }))
        .map((label) => ({ ...label, labelType: "GLOBAL" as const })),
    ],
  };
}

/** 等待加载 Promise 与 Vue 渲染队列完成。 */
async function settle() {
  await Promise.resolve();
  await nextTick();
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
  let receive: (event: ScenarioMessage<string>) => void = () => {};
  app = createApp(GlobalLabelPanel, panelProps).use(i18n);
  app.mount(root);
  await settle();
  expect(root.querySelector(".ant-spin")).not.toBeNull();
  receive({
    channel: "scenario-annotation",
    protocolVersion: "1.0",
    source: "scenario",
    target: "label",
    type: "SCENARIO_DATA_INIT",
    payload: null,
  });
  expect(shared.load).toHaveBeenCalledWith("1", "GLOBAL");
  // 历史结果直接使用数组；不包装，非法载荷不得覆盖已有有效数据。
  receive({
    channel: "scenario-annotation",
    protocolVersion: "1.0",
    source: "scenario",
    target: "label",
    type: "SCENARIO_DATA_INIT",
    payload: [{ labelId: 2, labelAttributes: { "7": "history" } }],
  });
  await nextTick();
  expect(root.querySelectorAll("button")[1]?.textContent).toBe("history");
  receive({
    channel: "scenario-annotation",
    protocolVersion: "1.0",
    source: "scenario",
    target: "label",
    type: "SCENARIO_DATA_INIT",
    payload: {},
  });
  await nextTick();
  expect(root.querySelectorAll("button")[1]?.textContent).toBe("history");
  receive({
    channel: "scenario-annotation",
    protocolVersion: "1.0",
    source: "scenario",
    target: "label",
    type: "SCENARIO_DATA_INIT",
    payload: [],
  });
  await nextTick();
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
  expect(root.querySelector(".ant-spin")).not.toBeNull();
  receive({
    channel: "scenario-annotation",
    protocolVersion: "1.0",
    source: "scenario",
    target: "label",
    type: "SCENARIO_DATA_INIT",
    payload: null,
  });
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
