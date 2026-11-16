import { computed, onBeforeUnmount, ref, shallowRef, watch } from "vue";
import { useI18n } from "vue-i18n";
import { message } from "ant-design-vue";
import { ScenarioMessageClient } from "@/views/scenario-iframe/messages/scenario";
import type { ScenarioCollectedData } from "@/views/scenario-iframe/messages/scenario";
import type {
  WorkbenchConfig,
  WorkbenchContext,
  SceneController,
  WorkbenchConnection,
} from "./types";
import { createWorkbenchSession, type WorkbenchSession } from "./session";
import { validateCollection } from "./actions";
import { validatePanels } from "./config";

/** 宿主管理面板会话与通用收集，场景流程由 Viewer 注册。 */
export function useWorkbench(
  context: () => WorkbenchContext | null,
  config: () => WorkbenchConfig | undefined,
) {
  const { t, te } = useI18n();
  const session = shallowRef<WorkbenchSession>();
  const sdk = shallowRef<WorkbenchConnection>();
  const opened = ref<string[]>([]);
  const ready = ref<string[]>([]);
  const busy = ref(false),
    tracking = ref(false),
    elapsed = ref("00:00:00");
  const results = shallowRef<ScenarioCollectedData[]>([]);
  const resultOpen = ref(false);
  let scene: SceneController | undefined;
  let client: WorkbenchConnection | undefined;
  let generation = 0;
  let identity = "";
  const panels = computed(
    () =>
      config()?.panels.items.filter((panel) =>
        opened.value.includes(panel.id),
      ) ?? [],
  );
  const buttons = computed(
    () =>
      config()?.panels.items.filter((panel) => panel.createBy !== "init") ?? [],
  );

  /** 只翻译本模块错误 key，平台校验消息保留原文。 */
  function notify(error: unknown) {
    const text =
      error instanceof Error ? error.message : "scenarioWorkbench.failed";
    message.error(te(text) ? t(text) : text);
  }
  /** 先终止旧会话，防止迟到回执和心跳写入新样本。 */
  function cleanup() {
    generation++;
    tracking.value = false;
    elapsed.value = "00:00:00";
    scene?.destroy();
    scene = undefined;
    sdk.value = undefined;
    session.value?.destroy();
    session.value = undefined;
    client = undefined;
    opened.value = [];
    ready.value = [];
    busy.value = false;
    results.value = [];
    resultOpen.value = false;
  }
  watch(
    [context, config],
    ([current, definition]) => {
      const nextIdentity =
        current && definition
          ? JSON.stringify([
              definition.scenarioType,
              current.taskId,
              current.itemId,
              current.mode,
            ])
          : "";
      // 展示上下文通过既有 SDK 广播，不清空未保存的对象和平台表单。
      if (nextIdentity && nextIdentity === identity && client) {
        client.setContext({
          theme: current?.theme ?? "light",
          locale: current?.locale ?? "zh-CN",
        });
        return;
      }
      cleanup();
      identity = nextIdentity;
      if (!current || !definition) return;
      validatePanels(definition.panels.items);
      const options = {
        params: { ...current },
        log: import.meta.env.DEV,
        context: {
          theme: current.theme ?? "light",
          locale: current.locale ?? "zh-CN",
        },
        onMessage: (event: { type: string; payload?: unknown }) =>
          scene?.onMessage(event),
        onAnnotationsRemove: (ids: string[]) =>
          scene?.onAnnotationsRemove(Array.isArray(ids) ? ids : []),
        onAnnotationActive: (id: string | null | undefined) =>
          scene?.onAnnotationActive(id ?? null),
      };
      client =
        definition.createClient?.(options) ??
        new ScenarioMessageClient(options);
      sdk.value = client;
      session.value = createWorkbenchSession(
        client,
        definition.scenarioType,
        current,
        definition.createFrame,
      );
      opened.value = definition.panels.items
        .filter((panel) => panel.createBy === "init")
        .map((panel) => panel.id);
    },
    { immediate: true },
  );
  /** Viewer 持有场景；补发其挂载前已就绪的面板，避免初始化竞态。 */
  function connectScene(controller: SceneController) {
    if (scene === controller) return;
    scene?.destroy();
    scene = controller;
    for (const panel of panels.value) {
      if (ready.value.includes(panel.id))
        void Promise.resolve(scene.initData?.(panel.layoutId)).catch(notify);
    }
  }
  onBeforeUnmount(cleanup);

  /** 只有显式开关创建 tracking；页面退出与上下文变更都会关闭。 */
  function handleTracking(enabled: boolean) {
    if (!enabled) {
      scene?.setTracking(false, () => {});
      tracking.value = false;
      return;
    }
    const current = context();
    if (!current || !scene) return;
    try {
      scene.setTracking(true, (value) => {
        elapsed.value = value;
      });
      tracking.value = true;
    } catch (error) {
      notify(error);
    }
  }
  /** 创建按钮只更新可见节点，SDK 生命周期由 CommonIframe 管理。 */
  function handleOpen(id: string) {
    if (!opened.value.includes(id)) opened.value = [...opened.value, id];
  }
  /** 关闭立即失效业务就绪状态，阻止收集旧回执。 */
  function handleClose(id: string) {
    opened.value = opened.value.filter((value) => value !== id);
    ready.value = ready.value.filter((value) => value !== id);
  }
  /** 按布局契约初始化，重复 READY 不重置用户草稿。 */
  async function handleReady(layoutId: string) {
    const panel = config()?.panels.items.find(
      (item) => item.layoutId === layoutId,
    );
    if (!panel || ready.value.includes(panel.id)) return;
    const current = generation;
    try {
      await scene?.initData?.(layoutId);
      // 历史结果加载完成才允许收集；旧样本的加载完成不能标记新面板就绪。
      if (current === generation && opened.value.includes(panel.id))
        ready.value = [...new Set([...ready.value, panel.id])];
    } catch (error) {
      if (current === generation) notify(error);
    }
  }
  /** 重建窗口必须先失效上一轮业务就绪，允许新窗口再次初始化。 */
  function handleWaiting(id: string) {
    ready.value = ready.value.filter((value) => value !== id);
  }
  /** 默认按钮只执行收集，不调用 SDK 的保存、提交或审核聚合方法。 */
  async function handleAction(action: "draft" | "submit" | "pass" | "reject") {
    if (busy.value || !client || !session.value) return;
    if (action === "pass" || action === "reject") {
      message.info(t("scenarioWorkbench.qualityUnavailable"));
      return;
    }
    const purpose =
      action === "draft" ? "annotation-draft" : "annotation-submit";
    const required = config()?.requiredFor[purpose] ?? [];
    if (required.some((id) => !ready.value.includes(id))) {
      message.warning(t("scenarioWorkbench.missingParticipants"));
      return;
    }
    const current = generation;
    busy.value = true;
    // 序号在本轮调用前快照，打开/关闭面板不能重新解释旧回执身份。
    const indexes = session.value.participantIndexes(required);
    try {
      const collected = await client.collectData(purpose, {
        handshakeTimeout: 500,
        receiptTimeout: 10000,
      });
      if (current !== generation) return;
      results.value = collected;
      resultOpen.value = true;
      validateCollection(collected, indexes);
      message.success(
        t(
          action === "draft"
            ? "scenarioWorkbench.collected"
            : "scenarioWorkbench.validated",
        ),
      );
    } catch (error) {
      if (current === generation) notify(error);
    } finally {
      if (current === generation) busy.value = false;
    }
  }
  return {
    session,
    sdk,
    connectScene,
    panels,
    buttons,
    busy,
    tracking,
    elapsed,
    results,
    resultOpen,
    handleTracking,
    handleOpen,
    handleClose,
    handleReady,
    handleWaiting,
    handleAction,
  };
}
