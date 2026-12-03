import { createApp, h, nextTick, ref, type VNode } from "vue";
import { createI18n } from "vue-i18n";
import Antd from "ant-design-vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useMockFileStorage } from "@/test/mock-file-storage";
useMockFileStorage();
import zhCN from "@/locales/messages/zh-CN";
import {
  buildMultiviewCameras,
  buildTeleopGripperSeries,
} from "@/api/embodied-annotation-workbench/seed-open";
import { buildOpenVocabularyTemplate } from "@/api/embodied-annotation-workbench/template";
import EpisodePlayer from "./components/EpisodePlayer.vue";
import ActionTimeline from "./components/ActionTimeline.vue";
import WorkbenchInspector from "./components/WorkbenchInspector.vue";
import { embodiedEpisodeMock } from "@/api/embodied-annotation-workbench/seed";

let cleanup: (() => void) | undefined;

beforeEach(() => {
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
});

afterEach(() => {
  cleanup?.();
  cleanup = undefined;
  vi.restoreAllMocks();
});

function mountHarness(render: () => VNode) {
  const container = document.createElement("div");
  document.body.append(container);
  const app = createApp({ render });
  const i18n = createI18n({
    legacy: false,
    locale: "zh-CN",
    messages: { "zh-CN": zhCN },
  });
  app.use(i18n).use(Antd).mount(container);
  cleanup = () => {
    app.unmount();
    container.remove();
  };
  return container;
}

describe("多视角、夹爪曲线与开放词表检查器组件行为", () => {
  it("多视角左右分栏展示主视角与两路腕部辅视角，点击辅视角可互换为主画布", async () => {
    const cameras = buildMultiviewCameras();
    const onCameraChange = vi.fn();
    const container = mountHarness(() =>
      h(EpisodePlayer, {
        episodeId: "EP-MV-01",
        cameras,
        openVocabulary: true,
        durationMs: 8000,
        fps: 50,
        currentMs: 1200,
        targets: [],
        drawing: false,
        locked: false,
        onCameraChange,
      }),
    );
    await nextTick();

    const sideCards = [
      ...container.querySelectorAll<HTMLButtonElement>(
        ".ep-side-views button.ep-subview-card",
      ),
    ];
    expect(sideCards.length).toBe(2);
    expect(
      container.querySelector(".ep-heading strong")?.textContent,
    ).toContain("CAM_HEAD");

    sideCards[0]!.click();
    await nextTick();
    expect(onCameraChange).toHaveBeenCalledWith("CAM_LEFT");
    expect(
      container.querySelector(".ep-heading strong")?.textContent,
    ).toContain("CAM_LEFT");
    expect(
      container.querySelector(".ep-visual video")?.getAttribute("src"),
    ).toContain("cam_left_wrist.mp4");
  });

  it("开放工作台加载单视角样本时同样展现右侧多视角通道槽位提示", async () => {
    const container = mountHarness(() =>
      h(EpisodePlayer, {
        episodeId: "EP-EGO-01",
        cameras: [
          {
            id: "CAM_HEAD",
            label: "头部主视角 (Ego RGB)",
            role: "head",
            url: "media/embodied-annotation/ego-retail-item-grasping.mp4",
          },
        ],
        openVocabulary: true,
        durationMs: 8986,
        fps: 30,
        currentMs: 500,
        targets: [],
        drawing: false,
        locked: false,
      }),
    );
    await nextTick();

    expect(container.querySelectorAll(".ep-subview-card--empty").length).toBe(
      2,
    );
    expect(container.textContent).toContain("单视角样本未采集此路流");
  });

  it("时间轴渲染夹爪曲线、未覆盖空白间隙填补、吸附空白间隙及边缘拖拽调界", async () => {
    const onFillGap = vi.fn();
    const onAiPreCut = vi.fn();
    const onSnapGaps = vi.fn();
    const onUpdate = vi.fn();
    const actions = [
      {
        ...embodiedEpisodeMock.actions[0]!,
        id: "seg-1",
        code: "A01",
        verb: "接近",
        startMs: 0,
        endMs: 2000,
      },
      {
        ...embodiedEpisodeMock.actions[1]!,
        id: "seg-2",
        code: "A02",
        verb: "抓取",
        startMs: 4000,
        endMs: 7000,
      },
    ];
    const container = mountHarness(() =>
      h(ActionTimeline, {
        actions,
        targets: [],
        gripperSeries: buildTeleopGripperSeries(9000),
        openVocabulary: true,
        actionId: "seg-1",
        currentMs: 1000,
        durationMs: 9000,
        fps: 30,
        locked: false,
        unit: "seconds",
        onFillGap,
        onAiPreCut,
        onSnapGaps,
        onUpdate,
      }),
    );
    await nextTick();

    expect(
      container.querySelector(".at-row--gripper svg polyline"),
    ).toBeTruthy();
    const gaps = [...container.querySelectorAll<HTMLButtonElement>(".at-gap")];
    expect(gaps.length).toBe(2);
    gaps[0]!.click();
    expect(onFillGap).toHaveBeenCalledWith({ startMs: 2000, endMs: 4000 });

    // 验证 AI 智能预切分与吸附空白间隙按钮均可见且可触发
    const aiBtn = container.querySelector<HTMLButtonElement>(
      "button[aria-label='AI 智能预切分']",
    );
    expect(aiBtn).toBeTruthy();
    aiBtn!.click();
    expect(onAiPreCut).toHaveBeenCalledTimes(1);

    const snapBtn = container.querySelector<HTMLButtonElement>(
      "button[aria-label='吸附空白间隙']",
    );
    expect(snapBtn).toBeTruthy();
    snapBtn!.click();
    expect(onSnapGaps).toHaveBeenCalledTimes(1);

    // 验证边缘拖拽手柄更新片段起止边界
    const track = container.querySelector<HTMLElement>(
      ".at-row:not(.at-row--ruler):not(.at-row--gripper) [data-seek-track]",
    )!;
    vi.spyOn(track, "getBoundingClientRect").mockReturnValue({
      left: 0,
      top: 0,
      width: 900,
      height: 48,
      right: 900,
      bottom: 48,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
    const endHandle = container.querySelector<HTMLElement>(
      "[data-resize-id='seg-1'][data-resize-field='endMs']",
    )!;
    endHandle.dispatchEvent(
      new PointerEvent("pointerdown", {
        bubbles: true,
        button: 0,
        clientX: 200,
        pointerId: 1,
      }),
    );
    const scroller = container.querySelector<HTMLElement>(
      "[data-timeline-scroll]",
    )!;
    scroller.dispatchEvent(
      new PointerEvent("pointermove", {
        bubbles: true,
        clientX: 300,
        pointerId: 1,
      }),
    );
    scroller.dispatchEvent(
      new PointerEvent("pointerup", {
        bubbles: true,
        clientX: 300,
        pointerId: 1,
      }),
    );
    expect(onUpdate).toHaveBeenCalledWith("seg-1", {
      startMs: 0,
      endMs: 3000,
    });
  });

  it("开放模式检查器渲染原子动词、Narration、失败清洗原因与标配手/物 2D 框标签", async () => {
    const view = ref<"segment" | "target" | "sample">("segment");
    const action = ref({
      ...embodiedEpisodeMock.actions[0]!,
      verb: "抓取",
      narration: "右臂夹爪抓取目标商品",
      qualityStatus: "failed" as const,
      failReason: "抓取滑脱，需二次重抓",
    });
    const onAction = vi.fn((patch) => {
      action.value = { ...action.value, ...patch };
    });
    const container = mountHarness(() =>
      h(WorkbenchInspector, {
        episode: {
          ...embodiedEpisodeMock,
          embodiedMode: "open-vocabulary",
          actions: [action.value],
        },
        action: action.value,
        template: buildOpenVocabularyTemplate(),
        view: view.value,
        unit: "seconds",
        currentMs: 500,
        locked: false,
        issues: [],
        onAction,
      }),
    );
    await nextTick();

    expect(container.textContent).toContain(
      "原子动词（可点选或自由输入，不拦截）",
    );
    expect(container.textContent).toContain("自然语言动作指令 (Narration)");
    expect(container.textContent).toContain("片段质量标记");
    expect(container.textContent).toContain("失败原因");

    // 点击原子动词快捷按钮填充并允许切换到有效动作
    const placeBtn = [
      ...container.querySelectorAll<HTMLButtonElement>(
        ".wi-verb-presets button",
      ),
    ].find((btn) => btn.textContent?.replace(/\s+/g, "") === "放置");
    expect(placeBtn).toBeTruthy();
    placeBtn!.click();
    expect(onAction).toHaveBeenCalledWith({ verb: "放置", label: "放置" });

    view.value = "target";
    await nextTick();
    const labelButtons = [
      ...container.querySelectorAll<HTMLButtonElement>(".wi-label-option"),
    ].map((btn) => btn.textContent?.trim());
    expect(labelButtons).toEqual(["手部 / 末端执行器", "交互物体"]);
  });

  it("多视角 2D 框按当前主画布视角隔离显示，且对象记录显示并可切换所属视角", async () => {
    const cameras = buildMultiviewCameras();
    const activeCam = ref("CAM_HEAD");
    const targets = [
      {
        ...embodiedEpisodeMock.targets[0]!,
        id: "t-head",
        trackId: "T01",
        name: "头部视野目标",
        cameraId: "CAM_HEAD",
        keyframes: [
          {
            frame: 50,
            timeMs: 1000,
            box: { x: 10, y: 10, width: 20, height: 20 },
            visible: true,
          },
        ],
      },
      {
        ...embodiedEpisodeMock.targets[0]!,
        id: "t-left",
        trackId: "T02",
        name: "左腕视野目标",
        cameraId: "CAM_LEFT",
        keyframes: [
          {
            frame: 50,
            timeMs: 1000,
            box: { x: 30, y: 30, width: 25, height: 25 },
            visible: true,
          },
        ],
      },
    ];
    const container = mountHarness(() =>
      h(EpisodePlayer, {
        episodeId: "EP-MV-BOX",
        cameras,
        activeCameraId: activeCam.value,
        openVocabulary: true,
        durationMs: 8000,
        fps: 50,
        currentMs: 1000,
        targets,
        drawing: false,
        locked: false,
        onCameraChange: (cam) => {
          activeCam.value = cam;
        },
      }),
    );
    await nextTick();

    const renderedInHead = [
      ...container.querySelectorAll<HTMLElement>(".ep-target"),
    ].map((el) => el.textContent);
    expect(renderedInHead.some((text) => text?.includes("头部视野目标"))).toBe(
      true,
    );
    expect(renderedInHead.some((text) => text?.includes("左腕视野目标"))).toBe(
      false,
    );

    activeCam.value = "CAM_LEFT";
    await nextTick();
    const renderedInLeft = [
      ...container.querySelectorAll<HTMLElement>(".ep-target"),
    ].map((el) => el.textContent);
    expect(renderedInLeft.some((text) => text?.includes("头部视野目标"))).toBe(
      false,
    );
    expect(renderedInLeft.some((text) => text?.includes("左腕视野目标"))).toBe(
      true,
    );
  });

  it("开放检查器对象页签显示当前绘制视角与对象视角标签，点击标签触发视角切换", async () => {
    const cameras = buildMultiviewCameras();
    const onSelectCamera = vi.fn();
    const action = {
      ...embodiedEpisodeMock.actions[0]!,
      id: "act-mv",
      startMs: 0,
      endMs: 4000,
      targetIds: ["t-left"],
    };
    const targets = [
      {
        ...embodiedEpisodeMock.targets[0]!,
        id: "t-left",
        trackId: "T04",
        labelId: "open_object",
        name: "左腕塑料杯",
        cameraId: "CAM_LEFT",
        keyframes: [
          {
            frame: 50,
            timeMs: 1000,
            box: { x: 25, y: 25, width: 20, height: 20 },
            visible: true,
          },
        ],
      },
    ];
    const container = mountHarness(() =>
      h(WorkbenchInspector, {
        episode: {
          ...embodiedEpisodeMock,
          embodiedMode: "open-vocabulary",
          cameras,
          actions: [action],
          targets,
        },
        action,
        cameras,
        activeCameraId: "CAM_HEAD",
        template: buildOpenVocabularyTemplate(),
        view: "target",
        unit: "seconds",
        currentMs: 1000,
        locked: false,
        issues: [],
        onSelectCamera,
      }),
    );
    await nextTick();

    expect(container.textContent).toContain("绘制视角：头部主视角");
    const camTag = container.querySelector<HTMLElement>(".oar-camera-tag")!;
    expect(camTag.textContent?.trim()).toBe("左腕相机");
    camTag.click();
    expect(onSelectCamera).toHaveBeenCalledWith("CAM_LEFT");
  });
});
