import { createApp, defineComponent, h, nextTick, type App } from "vue";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import type {
  ScenarioLayoutMessageProps,
  ScenarioMessage,
  ScenarioCollectHandler,
} from "@/views/scenario-iframe/type";
import ActionPropertyPanel from "./ActionPropertyPanel.vue";

const shared = vi.hoisted(() => ({
  mode: "annotation" as string | undefined,
  load: vi.fn(),
  confirm: vi.fn(),
  error: vi.fn(),
}));
vi.mock("@/utils/format", () => ({ formatDateTime: String }));
vi.mock("@/utils", async () => ({
  default: (await import("@/utils/lodash")).lodashUtils,
}));
vi.mock("vue-router", () => ({
  useRoute: () => ({
    params: { taskId: "1", itemId: "2" },
    query: {
      get mode() {
        return shared.mode;
      },
    },
  }),
}));
vi.mock("@/views/scenario-iframe/api", () => ({
  scenarioIframeApi: { getLabelConfig: shared.load },
}));
vi.mock("@/stores/theme", () => ({ useThemeStore: () => ({ isDark: false }) }));
vi.mock("ant-design-vue", () => ({
  Modal: { confirm: shared.confirm },
  message: { error: shared.error },
}));
vi.mock("@/views/scenario-iframe/templates/PropertyForm.vue", () => ({
  default: defineComponent({
    emits: ["change"],
    setup(_props, { emit, expose }) {
      expose({ validateValues: () => [] });
      return () =>
        h(
          "button",
          {
            "data-property": "",
            onClick: () => emit("change", { hand: "both" }),
          },
          "property",
        );
    },
  }),
}));
let app: App | undefined;
// 补齐 jsdom 缺失的媒体查询，保留真实控件交互。
beforeEach(() => {
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({
      matches: false,
      addListener: vi.fn(),
      removeListener: vi.fn(),
    })),
  );
});
afterEach(() => {
  app?.unmount();
  app = undefined;
  shared.mode = "annotation";
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

it.each([undefined, "annotation", "re", "qc", "readonly"])(
  "%s 模式按权限禁用时段与操作按钮",
  async (mode) => {
    shared.mode = mode;
    shared.load.mockResolvedValue({ labels: [] });

    const root = document.createElement("div");
    let receive: ((event: ScenarioMessage<string>) => void) | undefined;
    const panelProps = {
      openMessage: shared.confirm,
      registerMessageHandler: (
        handler: (event: ScenarioMessage<string>) => void,
      ) => {
        receive = handler;
        return () => {};
      },
    };
    app = createApp(ActionPropertyPanel, panelProps).use(i18n);
    app.mount(root);
    await settle();
    receive?.({
      source: "actions",
      type: "PLATFORM_PROPERTY_FORM_SYNC",
      payload: {
        labelId: null,
        labelName: "",
        start: 0,
        end: 1,
        status: "pending",
        values: {},
      },
    } as ScenarioMessage<string>);
    await nextTick();
    const readonly = mode === "qc" || mode === "readonly";
    expect(root.querySelectorAll<HTMLInputElement>("input")[1]?.disabled).toBe(
      readonly,
    );
    expect(
      root.querySelector<HTMLButtonElement>(
        '[aria-label="使用当前时间作为开始时间"]',
      )?.disabled,
    ).toBeUndefined();
  },
);

it("配置失败不锁死时间输入，重试成功后开放确认并发送初次就绪", async () => {
  shared.load
    .mockRejectedValueOnce(new Error("配置加载失败"))
    .mockResolvedValueOnce({ labels: [] });
  const ready = vi.fn();
  let handler:
    | Parameters<
        NonNullable<ScenarioLayoutMessageProps["registerMessageHandler"]>
      >[0]
    | undefined;
  const panelProps = {
    openMessage: shared.confirm,
    onReady: ready,
    registerMessageHandler: (value: NonNullable<typeof handler>) => {
      handler = value;
      return () => {};
    },
  };
  const root = document.createElement("div");
  app = createApp(ActionPropertyPanel, panelProps).use(i18n);
  app.mount(root);
  await settle();
  handler?.({
    source: "actions",
    type: "PLATFORM_PROPERTY_FORM_SYNC",
    payload: { labelId: null, start: 0, end: 1, status: "pending", values: {} },
  } as ScenarioMessage<string>);
  await nextTick();
  expect(root.querySelectorAll<HTMLInputElement>("input")[1]?.disabled).toBe(
    false,
  );
  const complete = Array.from(root.querySelectorAll("button")).find((button) =>
    button.textContent?.includes("确认完成片段"),
  );
  expect(complete?.disabled).toBe(true);
  expect(ready).not.toHaveBeenCalled();
  Array.from(root.querySelectorAll("button"))
    .find((button) => button.textContent?.includes("重试加载标签配置"))
    ?.click();
  await settle();
  expect(shared.load).toHaveBeenCalledTimes(2);
  expect(complete?.disabled).toBe(false);
  expect(ready).toHaveBeenCalledOnce();
});

/** 等待标签请求及渲染完成，避免以 mounted 误判业务就绪。 */
async function settle() {
  await Promise.resolve();
  await nextTick();
  await nextTick();
}

it.each(["1", ""])(
  "非法结束位置 %s 不经属性编辑泄漏，提交报错，回车修正后同步",
  async (invalid) => {
    shared.load.mockResolvedValue({
      labels: [{ labelId: 1, labelName: "动作", attributes: [] }],
    });
    let receive: ((event: ScenarioMessage<string>) => void) | undefined;
    const collectors = new Map<string, ScenarioCollectHandler>();
    const sync = vi.fn();
    const root = document.createElement("div");
    const panelProps = {
      onSync: sync,
      registerMessageHandler: (handler: NonNullable<typeof receive>) => {
        receive = handler;
        return () => {};
      },
      registerCollector: (purpose: string, handler: ScenarioCollectHandler) => {
        collectors.set(purpose, handler);
        return () => collectors.delete(purpose);
      },
    };
    app = createApp(ActionPropertyPanel, panelProps).use(i18n);
    app.mount(root);
    await settle();
    receive?.({
      source: "scenario",
      type: "SCENARIO_VIDEO_METADATA",
      payload: { duration: 10, totalFrameCount: 241, avgFps: 24 },
    } as ScenarioMessage<string>);
    receive?.({
      source: "actions",
      type: "PLATFORM_PROPERTY_FORM_SYNC",
      payload: {
        labelId: 1,
        start: 2,
        end: 3,
        status: "confirmed",
        values: {},
      },
    } as ScenarioMessage<string>);
    await nextTick();
    const input = root.querySelectorAll<HTMLInputElement>("input")[1]!;
    input.value = invalid;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new FocusEvent("blur"));
    await settle();
    root.querySelector<HTMLButtonElement>("[data-property]")?.click();
    await nextTick();
    expect(sync).not.toHaveBeenCalled();
    expect(collectors.has("annotation-draft")).toBe(false);
    expect(
      await collectors.get("annotation-submit")?.({
        purpose: "annotation-submit",
      }),
    ).toMatchObject({ valid: false });
    input.value = "4";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Enter",
        code: "Enter",
        keyCode: 13,
        which: 13,
        bubbles: true,
      }),
    );
    await settle();
    expect(sync).toHaveBeenLastCalledWith(
      expect.objectContaining({ end: 4, values: { hand: "both" } }),
    );
    expect(
      await collectors.get("annotation-submit")?.({
        purpose: "annotation-submit",
      }),
    ).toEqual({ valid: true });
  },
);

it("手动输入限制精度并在失焦时补零和限制视频时长", async () => {
  shared.load.mockResolvedValue({ labels: [] });
  let receive: ((event: ScenarioMessage<string>) => void) | undefined;
  const sync = vi.fn();
  const root = document.createElement("div");
  const panelProps = {
    onSync: sync,
    registerMessageHandler: (handler: NonNullable<typeof receive>) => {
      receive = handler;
      return () => {};
    },
  };
  app = createApp(ActionPropertyPanel, panelProps).use(i18n);
  app.mount(root);
  await settle();
  receive?.({
    source: "scenario",
    type: "SCENARIO_VIDEO_METADATA",
    payload: { duration: 10, totalFrameCount: 241, avgFps: 24 },
  } as ScenarioMessage<string>);
  receive?.({
    source: "actions",
    type: "PLATFORM_PROPERTY_FORM_SYNC",
    payload: { labelId: null, start: 0, end: 1, status: "pending", values: {} },
  } as ScenarioMessage<string>);
  await nextTick();
  const input = root.querySelectorAll<HTMLInputElement>("input")[1]!;
  input.value = "5.12345";
  input.dispatchEvent(new Event("input", { bubbles: true }));
  expect(input.value).toBe("5.123");
  input.value = "5.12";
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.dispatchEvent(new FocusEvent("blur"));
  await settle();
  expect(input.value).toBe("5.120");
  expect(sync).toHaveBeenLastCalledWith(expect.objectContaining({ end: 5.12 }));
  input.value = "11";
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.dispatchEvent(new FocusEvent("blur"));
  await settle();
  expect(input.value).toBe("10.000");
  expect(sync).toHaveBeenLastCalledWith(expect.objectContaining({ end: 10 }));
});

it("帧模式只编辑结束帧，定位换算为精确秒数，切回时间不改写数据", async () => {
  shared.load.mockResolvedValue({
    labels: [{ labelId: 1, labelName: "动作", attributes: [] }],
  });
  let handler:
    | Parameters<
        NonNullable<ScenarioLayoutMessageProps["registerMessageHandler"]>
      >[0]
    | undefined;
  const sync = vi.fn();
  const root = document.createElement("div");
  const panelProps = {
    registerMessageHandler: (value: typeof handler) => {
      handler = value;
      return () => {};
    },
    onSync: sync,
  };
  app = createApp(ActionPropertyPanel, panelProps).use(i18n);
  app.mount(root);
  await settle();
  const send = (type: string, payload: unknown, source = "scenario") =>
    handler?.({ type, payload, source } as ScenarioMessage<string>);
  send(
    "PLATFORM_PROPERTY_FORM_SYNC",
    { labelId: 1, start: 0, end: 1, status: "pending", values: {} },
    "actions",
  );
  send("SCENARIO_CURRENT_TIME", { type: "fps", time: 1 / 24, fps: 2 });
  await nextTick();
  expect(root.textContent).toContain("开始帧");
  expect(root.querySelectorAll<HTMLInputElement>("input")[1]?.disabled).toBe(
    true,
  );
  send("SCENARIO_VIDEO_METADATA", {
    duration: 10,
    totalFrameCount: 240,
    avgFps: 24,
  });
  send("SCENARIO_CURRENT_TIME", { type: "fps", time: 1 / 24, fps: 2 });
  await nextTick();
  expect(root.querySelector<HTMLInputElement>("input")?.value).toBe("1");
  expect(root.querySelector<HTMLInputElement>("input")?.disabled).toBe(true);
  root
    .querySelector<HTMLButtonElement>('[aria-label="使用当前帧作为结束帧"]')
    ?.click();
  await settle();
  expect(sync).toHaveBeenLastCalledWith(
    expect.objectContaining({ start: 0, end: 1 / 24 }),
  );
  expect(root.querySelectorAll<HTMLInputElement>("input")[1]?.value).toBe("2");
  sync.mockClear();
  send("SCENARIO_CURRENT_TIME", { type: "time", time: 1, fps: 25 });
  await nextTick();
  expect(root.textContent).toContain("结束时间 / 秒");
  expect(sync).not.toHaveBeenCalled();
});

it("完整初始化不回发，确认后编辑撤销确认，删除仅通知场景并清空", async () => {
  shared.load.mockResolvedValue({
    labels: [
      ...[{ labelId: 1, labelName: "定位商品", attributes: [] }].map(
        (label) => ({ ...label, labelType: "NORMAL" as const }),
      ),
    ],
  });
  let handler:
    | Parameters<
        NonNullable<ScenarioLayoutMessageProps["registerMessageHandler"]>
      >[0]
    | undefined;
  const change = vi.fn();
  const sync = vi.fn();
  const remove = vi.fn();
  const ready = vi.fn();
  const unregister = vi.fn();
  const root = document.createElement("div");
  const panelProps = {
    openMessage: shared.confirm,
    registerMessageHandler: (value: typeof handler) => {
      handler = value;
      return unregister;
    },
    onSync: (value: unknown) => {
      change(value);
      sync(value);
    },
    onRemove: remove,
    onReady: ready,
  };
  app = createApp(ActionPropertyPanel, panelProps).use(i18n);
  app.mount(root);
  await settle();
  expect(root.textContent).toContain("暂无操作片段，请新建片段开始标注。");
  expect(ready).toHaveBeenCalledOnce();
  // 测试只构造管理器已校验后转交的业务载荷。
  handler?.({
    source: "actions",
    type: "PLATFORM_PROPERTY_FORM_SYNC",
    payload: {
      labelId: 1,
      start: 0,
      end: 1,
      status: "pending",
      values: {},
    },
  } as ScenarioMessage<string>);
  await nextTick();
  expect(change).not.toHaveBeenCalled();
  expect(root.textContent).toContain("定位商品");
  handler?.({
    source: "scenario",
    type: "SCENARIO_CURRENT_TIME",
    payload: { time: 1.123 },
  } as ScenarioMessage<string>);
  await nextTick();
  root
    .querySelector<HTMLButtonElement>('[aria-label="使用当前时间作为结束时间"]')
    ?.click();
  await settle();
  expect(root.querySelector<HTMLInputElement>("input")?.disabled).toBe(true);
  expect(change).toHaveBeenLastCalledWith(
    expect.objectContaining({ end: 1.123 }),
  );
  const complete = Array.from(root.querySelectorAll("button")).find((button) =>
    button.textContent?.includes("确认完成片段"),
  );
  complete?.click();
  await nextTick();
  expect(change).toHaveBeenLastCalledWith({
    labelId: 1,
    start: 0,
    end: 1.123,
    status: "confirmed",
    labelName: "",
    values: {},
  });
  root.querySelector<HTMLButtonElement>("[data-property]")?.click();
  await nextTick();
  expect(sync).toHaveBeenLastCalledWith(
    expect.objectContaining({ status: "pending", values: { hand: "both" } }),
  );

  root
    .querySelector<HTMLButtonElement>('button[aria-label="删除片段"]')
    ?.click();
  shared.confirm.mock.calls[0]?.[0].on.confirm();
  expect(remove).toHaveBeenCalledWith();
  app.unmount();
  app = undefined;
});
