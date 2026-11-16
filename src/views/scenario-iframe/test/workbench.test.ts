import {
  createApp,
  defineComponent,
  h,
  nextTick,
  shallowRef,
  type App,
} from "vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import { ScenarioMessageClient } from "@/views/scenario-iframe/messages/scenario";
import { useWorkbench } from "./useWorkbench";
import type { WorkbenchConfig, WorkbenchContext } from "./types";

vi.mock("ant-design-vue", () => ({
  message: {
    error: vi.fn(),
    warning: vi.fn(),
    info: vi.fn(),
    success: vi.fn(),
  },
}));
let app: App | undefined;
afterEach(() => {
  app?.unmount();
  app = undefined;
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

/** 用组件生命周期驱动 composable，防止样本切换遗漏资源释放。 */
async function mountWorkbench() {
  const context = shallowRef<WorkbenchContext>({
    taskId: "1",
    itemId: "2",
    mode: "annotation",
  });
  const panel = {
    id: "objects",
    layoutId: "annotation-objects-panel",
    platformType: "label" as const,
    width: 320,
    createBy: "init" as const,
  };
  const config: WorkbenchConfig = {
    scenarioType: "embodied",
    header: { component: defineComponent(() => () => h("div")) },
    viewer: { component: defineComponent(() => () => h("div")), minWidth: 360 },
    panels: { width: 700, items: [panel] },
    requiredFor: {
      "annotation-draft": [panel.id],
      "annotation-submit": [panel.id],
    },
  };
  let workbench: ReturnType<typeof useWorkbench> | undefined;
  app = createApp(
    defineComponent({
      setup() {
        workbench = useWorkbench(
          () => context.value,
          () => config,
        );
        return () => h("div");
      },
    }),
  );
  app.use(i18n);
  const root = document.createElement("div");
  document.body.append(root);
  app.mount(root);
  if (!workbench) throw new Error("Workbench not mounted");
  const client = workbench.sdk.value;
  if (!client) throw new Error("SDK not created");
  // 测试通用宿主时只注入通信契约，不依赖任何场景状态实现。
  const scene = {
    onMessage: vi.fn(),
    onAnnotationsRemove: vi.fn(),
    onAnnotationActive: vi.fn(),
    initData: vi.fn(),
    setTracking: vi.fn(),
    destroy: vi.fn(),
  };
  workbench.connectScene(scene);
  workbench.session.value?.open(panel, root);
  await workbench.handleReady(panel.layoutId);
  return { workbench, context, scene };
}

describe("workbench default actions", () => {
  it("preserves Viewer handlers and iframe instances when only theme changes", async () => {
    const { workbench, context, scene } = await mountWorkbench();
    const session = workbench.session.value;
    context.value = { ...context.value, theme: "dark", locale: "en-US" };
    await nextTick();
    expect(workbench.session.value).toBe(session);
    expect(scene.destroy).not.toHaveBeenCalled();
    expect(scene.initData).toHaveBeenCalledTimes(1);
  });
  it("collects and validates without invoking persistence aggregators", async () => {
    const collect = vi
      .spyOn(ScenarioMessageClient.prototype, "collectData")
      .mockResolvedValue([
        {
          iframeId: 0,
          platformType: "label",
          status: true,
          message: "",
          data: { FRAME: [] },
        },
      ]);
    const save = vi.spyOn(ScenarioMessageClient.prototype, "saveAnnotations");
    const submit = vi.spyOn(
      ScenarioMessageClient.prototype,
      "submitAnnotations",
    );
    const review = vi.spyOn(ScenarioMessageClient.prototype, "reviewSample");
    const quality = vi.spyOn(
      ScenarioMessageClient.prototype,
      "saveQualityIssue",
    );
    const { workbench } = await mountWorkbench();
    await workbench.handleAction("draft");
    await workbench.handleAction("submit");
    await workbench.handleAction("pass");
    await workbench.handleAction("reject");
    expect(collect.mock.calls.map(([purpose]) => purpose)).toEqual([
      "annotation-draft",
      "annotation-submit",
    ]);
    expect(workbench.results.value[0]?.data).toEqual({ FRAME: [] });
    for (const method of [save, submit, review, quality])
      expect(method).not.toHaveBeenCalled();
  });
  it("discards a late result after switching the sample", async () => {
    let resolve: ((value: []) => void) | undefined;
    vi.spyOn(ScenarioMessageClient.prototype, "collectData").mockImplementation(
      () =>
        new Promise((done) => {
          resolve = done;
        }),
    );
    const { workbench, context } = await mountWorkbench();
    const old = workbench.session.value;
    const pending = workbench.handleAction("draft");
    context.value = { ...context.value, itemId: "3" };
    await nextTick();
    resolve?.([]);
    await pending;
    expect(workbench.session.value).not.toBe(old);
    expect(workbench.results.value).toEqual([]);
    expect(workbench.resultOpen.value).toBe(false);
    expect(document.querySelectorAll("iframe")).toHaveLength(0);
  });
});
