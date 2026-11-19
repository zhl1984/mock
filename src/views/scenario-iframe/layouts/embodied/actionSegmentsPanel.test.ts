import { createApp, nextTick } from "vue";
import { expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import type {
  ScenarioMessage,
  ScenarioCollectHandler,
} from "@/views/scenario-iframe/type";
import Panel from "./ActionSegmentsPanel.vue";
import { emptyAction } from "./actionProperty";

const shared = vi.hoisted(() => ({
  query: vi.fn().mockResolvedValue({ SEGMENT: [] }),
}));

vi.mock("vue-router", () => ({
  useRoute: () => ({ params: { taskId: "1", itemId: "2" } }),
}));
vi.mock("@/utils", async () => ({
  default: (await import("@/utils/lodash")).lodashUtils,
}));
vi.mock("@/views/scenario-iframe/api", () => ({
  scenarioIframeApi: {
    getLabelConfig: vi.fn().mockResolvedValue({ labels: [] }),
    queryAnnotations: shared.query,
  },
}));

/** 共用真实组件挂载，保持组件生命周期验证一致。 */
function mountPanel(props: Record<string, unknown>) {
  return createApp(Panel, props).use(i18n);
}

it("无默认激活，点击同步表单，属性只更新当前项，外部切换与 READY 不循环", async () => {
  let receive: (event: ScenarioMessage<string>) => void = () => {};
  const stop = vi.fn();
  const sync = vi.fn();
  const activate = vi.fn();
  const collectors = new Map<string, ScenarioCollectHandler>();
  const root = document.createElement("div");
  const app = mountPanel({
    registerMessageHandler: (handler: typeof receive) => {
      receive = handler;
      return stop;
    },
    onSync: sync,
    onState: activate,
    registerCollector: (purpose: string, handler: ScenarioCollectHandler) => {
      collectors.set(purpose, handler);
      return () => collectors.delete(purpose);
    },
  });
  app.mount(root);
  /** 模拟管理器已经验证来源的业务消息。 */
  function send(
    type: string,
    payload: unknown,
    source: "scenario" | "actionProperties" = "scenario",
  ) {
    receive({
      channel: "scenario-annotation",
      protocolVersion: "1.0",
      source,
      target: "actions",
      type,
      payload,
    });
  }
  try {
    await nextTick();
    expect(root.querySelector("button")).toBeNull();
    expect(root.querySelector(".ant-spin")).not.toBeNull();
    expect(
      await collectors.get("annotation-draft")?.({
        purpose: "annotation-draft",
      }),
    ).toMatchObject({ valid: false });
    await new Promise((resolve) => setTimeout(resolve, 0));
    send("SCENARIO_STATE_CHANGE", {
      segmentList: [1, 2].map((id) => ({ id, name: "", ...emptyAction() })),
      segmentId: null,
    });
    await nextTick();
    expect(root.querySelector('[aria-pressed="true"]')).toBeNull();
    expect(sync).toHaveBeenLastCalledWith(null);
    send("PLATFORM_READY", undefined, "actionProperties");
    root.querySelector<HTMLButtonElement>("button")?.click();
    expect(activate).toHaveBeenLastCalledWith({ segmentId: 1 });
    send("SCENARIO_STATE_CHANGE", {
      segmentId: 1,
      segmentList: [1, 2].map((id) => ({ id, ...emptyAction() })),
    });
    send(
      "PLATFORM_PROPERTY_FORM_SYNC",
      { ...emptyAction(), values: { hand: "left" }, status: "confirmed" },
      "actionProperties",
    );
    send("SCENARIO_STATE_CHANGE", {
      segmentId: 2,
      segmentList: [1, 2].map((id) => ({ id, ...emptyAction() })),
    });
    expect(sync).toHaveBeenLastCalledWith(emptyAction());
    send("SCENARIO_STATE_CHANGE", {
      segmentId: 1,
      segmentList: [1, 2].map((id) => ({
        id,
        ...emptyAction(),
        status: id === 1 ? "confirmed" : "pending",
      })),
    });
    expect(sync.mock.lastCall?.[0].values).toEqual({ hand: "left" });
    // 标签与名称变动必须通知场景；旧场景回传省略名称后仍保留名称缓存。
    send(
      "PLATFORM_PROPERTY_FORM_SYNC",
      {
        ...emptyAction(),
        labelId: 285,
        labelName: "行走",
        status: "confirmed",
      },
      "actionProperties",
    );
    expect(activate.mock.lastCall?.[0].segmentList[0]).toMatchObject({
      labelId: 285,
      labelName: "行走",
    });
    send("SCENARIO_STATE_CHANGE", {
      segmentId: 1,
      segmentList: [
        { id: 1, labelId: 285, start: null, end: null, status: "confirmed" },
        { id: 2, ...emptyAction() },
      ],
    });
    send("PLATFORM_READY", undefined, "actionProperties");
    expect(sync.mock.lastCall?.[0].labelName).toBe("行走");
    send(
      "PLATFORM_PROPERTY_FORM_SYNC",
      {
        ...emptyAction(),
        labelId: 285,
        labelName: "步行",
        status: "confirmed",
      },
      "actionProperties",
    );
    expect(activate.mock.lastCall?.[0].segmentList[0].labelName).toBe("步行");
    // 恢复本测试后续收集所需的动态属性。
    send(
      "PLATFORM_PROPERTY_FORM_SYNC",
      { ...emptyAction(), values: { hand: "left" }, status: "confirmed" },
      "actionProperties",
    );
    send("PLATFORM_READY", undefined, "actionProperties");
    expect(sync.mock.lastCall?.[0].status).toBe("confirmed");
    expect(
      await collectors.get("annotation-draft")?.({
        purpose: "annotation-draft",
      }),
    ).toMatchObject({
      data: {
        SEGMENT: [
          { reviewAction: "ADD", labelAttributes: { hand: "left" } },
          { reviewAction: "ADD" },
        ],
      },
    });
    expect(
      await collectors.get("annotation-submit")?.({
        purpose: "annotation-submit",
      }),
    ).toMatchObject({ valid: false });
    send("PLATFORM_PROPERTY_DELETE", undefined, "actionProperties");
    expect(sync).toHaveBeenLastCalledWith(null);
    expect(activate).toHaveBeenLastCalledWith({
      segmentId: null,
      segmentList: [expect.objectContaining({ id: 2 })],
    });
    send("SCENARIO_STATE_CHANGE", {
      segmentId: 1,
      segmentList: [
        { id: 1, ...emptyAction(), status: "confirmed" },
        { id: 2, ...emptyAction() },
      ],
    });
    // 首次真实查询完成也会发布一次完整状态。
    expect(activate).toHaveBeenCalledTimes(7);
    await nextTick();
    expect(root.querySelector('[aria-pressed="true"]')?.textContent).toContain(
      "1",
    );
    send("SCENARIO_VIDEO_METADATA", {
      duration: 10,
      totalFrameCount: 240,
      avgFps: 24,
    });
    send("SCENARIO_CURRENT_TIME", { type: "fps", time: 0, fps: 1 });
    send("SCENARIO_STATE_CHANGE", {
      segmentId: 1,
      segmentList: [
        {
          id: 1,
          ...emptyAction(),
          start: 0,
          end: 4 / 24,
          labelId: 1,
          status: "confirmed",
        },
      ],
    });
    await nextTick();
    expect(root.textContent).toContain("1-5 f");
    const frameResult = await collectors.get("annotation-submit")?.({
      purpose: "annotation-submit",
    });
    expect(frameResult).toMatchObject({
      data: {
        SEGMENT: expect.arrayContaining([
          expect.objectContaining({
            classAttributes: expect.objectContaining({
              frontObject: expect.objectContaining({
                startSeconds: 0,
                endSeconds: 4 / 24,
              }),
            }),
          }),
        ]),
      },
    });
    send("SCENARIO_CURRENT_TIME", { type: "time", time: 0, fps: 1 });
    await nextTick();
    expect(root.textContent).toContain("0.000 – 0.167 s");
  } finally {
    app.unmount();
  }
  expect(stop).toHaveBeenCalledOnce();
});

it("自主查询 SEGMENT 并将历史区间转换成完整片段状态，无需场景初始化", async () => {
  shared.query.mockResolvedValueOnce({
    SEGMENT: [
      {
        id: 12,
        name: "walk",
        labelId: 4,
        labelAttributes: { speed: "slow" },
        classAttributes: {
          frontObject: {
            type: "TIME_INTERVAL",
            startSeconds: 1.2,
            endSeconds: 3.4,
            confirmationStatus: "CONFIRMED",
          },
        },
      },
    ],
  });
  const state = vi.fn();
  const sync = vi.fn();
  const root = document.createElement("div");
  const app = createApp(Panel, { onState: state, onSync: sync }).use(i18n);
  app.mount(root);
  try {
    await new Promise((resolve) => setTimeout(resolve, 0));
    await nextTick();
    expect(shared.query).toHaveBeenCalledWith("1", "2", {
      scope: { targetTypes: ["SEGMENT"] },
    });
    expect(state).toHaveBeenCalledWith({
      segmentId: null,
      segmentList: [
        {
          id: 12,
          labelId: 4,
          labelName: "walk",
          start: 1.2,
          end: 3.4,
          status: "confirmed",
        },
      ],
    });
    expect(root.querySelector("button")?.textContent).toContain("1.200");
    expect(sync).toHaveBeenLastCalledWith(null);
  } finally {
    app.unmount();
  }
});
