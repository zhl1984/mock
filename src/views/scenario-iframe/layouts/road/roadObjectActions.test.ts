import { createApp, h, nextTick, type App, type SetupContext } from "vue";
import Antd from "ant-design-vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import Pc from "./Pc.vue";
import type { RoadSnapshot } from "./types";
import type { ScenarioRegisterMessageHandler } from "../../type";
import {
  SCENARIO_MESSAGE_CHANNEL,
  SCENARIO_PROTOCOL_VERSION,
} from "../../config";

let labelsEmbedded = true;

vi.mock("vue-router", () => ({
  useRoute: () => ({
    params: { taskId: "task-1", itemId: "item-1" },
    query: {
      taskMode: "ANNOTATION",
      itemMode: "1",
      panel: labelsEmbedded ? "labels" : undefined,
    },
  }),
}));
vi.mock("@/utils", async () => {
  const { lodashUtils } = await import("@/utils/lodash");
  return { default: lodashUtils };
});
// 本批受控属性入口不调用旧质检 API，隔离网络层及其路由初始化。
vi.mock("@/views/scenario-iframe/api", () => ({ scenarioIframeApi: {} }));
vi.mock("@/stores/theme", () => ({
  useThemeStore: () => ({ isDark: false }),
}));
// 仅隔离标签展开；保留真实 ObjectForm 和 Ant 控件，检查开关及事件契约。
vi.mock("../../templates/LabelForm.vue", () => ({
  __esModule: true,
  default: {
    setup(_props: unknown, { slots }: SetupContext) {
      return () => h("div", slots.default?.({ label: { id: 1 } }));
    },
  },
}));

let app: App | undefined;
let host: HTMLDivElement | undefined;

/** 测试结束后释放真实组件、watch 及页面容器，避免跨用例状态残留。 */
afterEach(() => {
  app?.unmount();
  host?.remove();
  app = undefined;
  host = undefined;
});

/** 从消息入口载入两个对象；始终选中 A，用 B 的按钮验证目标不会串写。 */
async function mountPanel(
  readOnly = false,
  allowMultipleAnnotationsPerObject = false,
  embedded = true,
) {
  labelsEmbedded = embedded;
  let receive: Parameters<ScenarioRegisterMessageHandler>[0] | undefined;
  const intent = vi.fn();
  const snapshot: RoadSnapshot = {
    context: {
      taskId: "task-1",
      itemId: "item-1",
      frameId: "frame-1",
      revision: 1,
    },
    labels: [{ id: 1, label: "车辆", schema: [] }],
    objects: ["car-1", "car-2"].map((id) => ({
      id,
      label: id,
      labelKey: 1,
      annotations: [`${id}-annotation`],
      form: {},
    })),
    labelId: 1,
    objectId: "car-1",
    annotationId: null,
    dirty: false,
    readOnly,
    allowMultipleAnnotationsPerObject,
    annotationNames: { "car-2-annotation": "标注 B" },
  };
  host = document.createElement("div");
  document.body.append(host);
  app = createApp(Pc, {
    registerMessageHandler: (
      handler: Parameters<ScenarioRegisterMessageHandler>[0],
    ) => {
      receive = handler;
      return () => {
        receive = undefined;
      };
    },
    onRoadIntent: intent,
  });
  app.use(i18n);
  app.use(Antd);
  app.mount(host);
  receive?.({
    channel: SCENARIO_MESSAGE_CHANNEL,
    protocolVersion: SCENARIO_PROTOCOL_VERSION,
    source: "scenario",
    target: "label",
    type: "ROAD_PANEL_SYNC",
    payload: snapshot,
  });
  await nextTick();
  await vi.dynamicImportSettled();
  await nextTick();
  return { host, intent, snapshot };
}

/** 按用户可见的操作名称取第二个对象的按钮，缺少入口即失败。 */
function objectAction(host: HTMLElement, title: string) {
  const buttons = [
    ...host.querySelectorAll<HTMLButtonElement>("button"),
  ].filter((button) => button.title === title);
  const button = buttons[1];
  if (!button) throw new Error(`第二个对象缺少操作：${title}`);
  return button;
}

describe("road 公共对象操作契约", () => {
  it.each([false, true])(
    "编辑属性独立于对象选择，只读=%s 时仍可打开指定对象",
    async (readOnly) => {
      const { host, intent, snapshot } = await mountPanel(readOnly);
      const object = [
        ...host.querySelectorAll<HTMLButtonElement>("button"),
      ].find((button) => button.textContent?.trim() === "car-2");
      if (!object) throw new Error("未显示第二个对象");
      object.click();
      await nextTick();
      expect(intent).toHaveBeenCalledExactlyOnceWith({
        context: snapshot.context,
        action: { type: "select-object", objectId: "car-2" },
      });
      intent.mockClear();
      objectAction(
        host,
        i18n.global.t("scenarioTemplates.editProperty"),
      ).click();
      await nextTick();
      expect(intent).toHaveBeenCalledExactlyOnceWith({
        context: snapshot.context,
        action: { type: "open-object-properties", objectId: "car-2" },
      });
    },
  );

  it("多标注模式显示真实名称，子标注点击只发送其归属对象的定位意图", async () => {
    const { host, intent, snapshot } = await mountPanel(false, true);
    const annotation = host.querySelector<HTMLButtonElement>(
      'button[title="car-2-annotation"]',
    );
    expect(annotation?.textContent).toBe("标注 B");
    annotation?.click();
    await nextTick();
    await vi.dynamicImportSettled();
    await nextTick();
    expect(intent).toHaveBeenCalledExactlyOnceWith({
      context: snapshot.context,
      action: {
        type: "select-annotation",
        objectId: "car-2",
        annotationId: "car-2-annotation",
      },
    });
  });

  it("单标注模式保留关系但不渲染子层级入口", async () => {
    const { host, snapshot } = await mountPanel();
    expect(snapshot.objects[1]?.annotations).toEqual(["car-2-annotation"]);
    expect(host.querySelector('button[title="car-2-annotation"]')).toBeNull();
  });

  it("独立面板的改名入口提交单对象补丁，不改变当前选中对象", async () => {
    const { host, intent, snapshot } = await mountPanel(false, false, false);
    objectAction(host, i18n.global.t("scenarioTemplates.rename")).click();
    await nextTick();
    await vi.dynamicImportSettled();
    await nextTick();
    const input = host.querySelector<HTMLInputElement>(
      `input[aria-label="${i18n.global.t("scenarioTemplates.objectName")}"]`,
    );
    if (!input) throw new Error("未显示对象名称输入框");
    input.value = "  车辆2  ";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    await vi.dynamicImportSettled();
    await nextTick();
    const save = [...host.querySelectorAll<HTMLButtonElement>("button")].find(
      (button) => button.title === i18n.global.t("scenarioTemplates.saveName"),
    );
    if (!save) throw new Error("未显示名称保存按钮");
    save.click();
    await nextTick();
    await vi.dynamicImportSettled();
    await nextTick();
    expect(intent).toHaveBeenCalledExactlyOnceWith({
      context: snapshot.context,
      action: { type: "rename-object", objectId: "car-2", name: "车辆2" },
    });
    // 宿主确认之前保留原名称，不把模板输入当作已持久化业务状态。
    expect(host.textContent).toContain("car-2");
  });

  it("真实删除入口只发送被点击对象的一次删除意图", async () => {
    const { host, intent, snapshot } = await mountPanel();
    objectAction(host, i18n.global.t("scenarioTemplates.deleteObject")).click();
    await nextTick();
    await vi.dynamicImportSettled();
    await nextTick();
    expect(intent).toHaveBeenCalledExactlyOnceWith({
      context: snapshot.context,
      action: { type: "delete-object", objectId: "car-2" },
    });
    // 删除结果由宿主回填，布局不抢先删除对象。
    expect(host.textContent).toContain("car-2");
  });

  it("只读独立面板保留禁用入口，不发送改名和删除意图", async () => {
    const { host, intent } = await mountPanel(true, false, false);
    for (const key of ["rename", "deleteObject"]) {
      const button = objectAction(
        host,
        i18n.global.t(`scenarioTemplates.${key}`),
      );
      expect(button.disabled).toBe(true);
      button.click();
    }
    await nextTick();
    await vi.dynamicImportSettled();
    await nextTick();
    expect(
      host.querySelector(
        `input[aria-label="${i18n.global.t("scenarioTemplates.objectName")}"]`,
      ),
    ).toBeNull();
    expect(intent).not.toHaveBeenCalled();
  });

  it.each([false, true])(
    "嵌入对象栏隐藏改名入口，只读=%s",
    async (readOnly) => {
      const { host } = await mountPanel(readOnly);
      const titles = [...host.querySelectorAll("button")].map(
        (button) => button.title,
      );
      expect(titles).not.toContain(i18n.global.t("scenarioTemplates.rename"));
    },
  );
});
