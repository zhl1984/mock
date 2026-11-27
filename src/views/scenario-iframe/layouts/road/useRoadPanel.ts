import { computed, onBeforeUnmount, ref, shallowRef, watch } from "vue";
import { useRoute } from "vue-router";
import { message } from "ant-design-vue";

import { i18n } from "@/locales";
import utils from "@/utils";
import type { ScenarioLayoutMessageProps } from "../../type";
import { useControlledLabelPanel } from "../common/composables/useControlledLabelPanel";
import { getPanelPermissions } from "../common/permissions";
import type {
  RoadAction,
  RoadContext,
  RoadIntent,
  RoadMockHost,
  RoadPropertyPanel,
  RoadSnapshot,
  RoadResultFilters,
} from "./types";

import {
  buildResultFilters,
  resolveResultFilters,
  isResultFilterData,
} from "./resultFilters";

/** 完整面板为可选扩展，拒绝缺少字段的消息，避免渲染时读取不可信结构。 */
function isPropertyPanel(
  value: unknown,
): value is RoadPropertyPanel | undefined {
  if (value === undefined) return true;
  if (!value || typeof value !== "object") return false;
  const panel = value as Partial<RoadPropertyPanel>;
  return (
    (panel.showMetadata === undefined ||
      typeof panel.showMetadata === "boolean") &&
    [
      panel.title,
      panel.source,
      panel.annotator,
      panel.createdAt,
      panel.trackId,
    ].every((value) => typeof value === "string") &&
    [panel.showTrackId, panel.showClose, panel.canQualityComment].every(
      (value) => typeof value === "boolean",
    )
  );
}

/** 只检查消息渲染所需结构；不对宿主业务字段增加额外规则。 */
function isSnapshot(value: unknown): value is RoadSnapshot {
  if (!value || typeof value !== "object") return false;
  const data = value as Partial<RoadSnapshot>;
  const context = data.context;
  return (
    !!context &&
    typeof context.taskId === "string" &&
    typeof context.itemId === "string" &&
    typeof context.frameId === "string" &&
    Number.isSafeInteger(context.revision) &&
    Array.isArray(data.labels) &&
    data.labels.every(
      (label) =>
        label &&
        typeof label.id === "number" &&
        typeof label.label === "string" &&
        (label.color == null || typeof label.color === "string") &&
        Array.isArray(label.schema),
    ) &&
    Array.isArray(data.objects) &&
    data.objects.every(
      (object) =>
        object &&
        (typeof object.id === "string" || typeof object.id === "number") &&
        typeof object.label === "string" &&
        typeof object.labelKey === "number" &&
        Array.isArray(object.annotations) &&
        object.form &&
        typeof object.form === "object",
    ) &&
    typeof data.readOnly === "boolean" &&
    (data.globalLabels === undefined ||
      (Array.isArray(data.globalLabels) &&
        data.globalLabels.every(
          (label) =>
            label &&
            Number.isSafeInteger(label.id) &&
            label.id > 0 &&
            typeof label.label === "string" &&
            (label.color == null || typeof label.color === "string"),
        ))) &&
    (data.globalLabelId == null ||
      (Number.isSafeInteger(data.globalLabelId) && data.globalLabelId > 0)) &&
    (data.allowMultipleAnnotationsPerObject === undefined ||
      typeof data.allowMultipleAnnotationsPerObject === "boolean") &&
    isPropertyPanel(data.propertyPanel) &&
    isResultFilterData(data.resultFilterData)
  );
}

/** 路由会话与宿主快照隔离；面板只发意图，由宿主确认新状态。 */
export function useRoadPanel(
  props: ScenarioLayoutMessageProps,
  emitIntent: (intent: RoadIntent) => void,
  emitReady: () => void,
) {
  const route = useRoute();
  const panel = useControlledLabelPanel<RoadSnapshot>({
    scope: () => ({
      taskId: String(route.params.taskId),
      itemId: String(route.params.itemId),
    }),
    dispatch,
    // 当前 pc 以单标注对象工作；配置同时控制新增策略和标注子层级。
    allowMultipleAnnotationsPerObject: (): boolean =>
      panel.state.value?.allowMultipleAnnotationsPerObject ?? false,
  });
  const { state } = panel;
  // 仅 road 扩展属性入口；捕获渲染版本，过期回调仍由 dispatch 拒绝。
  const view = computed(() => {
    const context = state.value?.context;
    return {
      ...panel.view.value,
      objectEvents: {
        ...panel.view.value.objectEvents,
        "property-edit": (objectId: string | number) => {
          if (context)
            dispatch({ type: "open-object-properties", objectId }, context);
        },
      },
    };
  });
  const mock = shallowRef<RoadMockHost | null>(null);
  const busy = ref(false);
  const failNextSave = ref(false);
  let generation = 0;
  const sourceCategory = ref<RoadResultFilters["sourceCategory"]>("all");
  // 类别归 road 所有，避免无 AI 来源时从空 ID 集合误判为人工。
  const resultFilters = computed(() => {
    const data = state.value?.resultFilterData;
    return data ? buildResultFilters(data, sourceCategory.value) : null;
  });
  const resultFiltersDisabled = computed(
    () => busy.value || state.value?.resultFilterData?.disabled !== false,
  );

  /** 一次交互解析全部条件，宿主只执行一次运行时刷新。 */
  function changeResultFilters(patch: Partial<RoadResultFilters>) {
    const current = state.value;
    if (
      !current?.resultFilterData ||
      !resultFilters.value ||
      resultFiltersDisabled.value
    )
      return;
    const next = { ...resultFilters.value, ...patch };
    sourceCategory.value = next.sourceCategory;
    const filters = resolveResultFilters(current.resultFilterData, next);
    dispatch({ type: "update-result-filters", filters }, current.context);
  }

  // 来源或帧内标注人改变后规范化条件；确认快照相等即停止，避免循环重载。
  watch(
    () => state.value,
    (current) => {
      if (
        !current?.resultFilterData ||
        !resultFilters.value ||
        resultFiltersDisabled.value
      )
        return;
      const data = current.resultFilterData;
      const next = resolveResultFilters(data, resultFilters.value);
      if (
        !utils.isEqual(next, {
          sourceFilters: data.sourceFilters,
          qualityFilters: data.qualityFilters,
          activeSourceData: data.activeSourceData,
        })
      ) {
        dispatch(
          { type: "update-result-filters", filters: next },
          current.context,
        );
      }
    },
  );
  const t = i18n.global.t;

  // 仅开发环境显式开启 Mock；生产打包会裁剪动态导入分支。
  const mockEnabled = computed(
    () => import.meta.env.DEV && route.query.roadMock === "1",
  );
  // URL 权限与宿主权限取更严格者，不能通过快照解除只读页面限制。
  const readOnly = computed(
    () =>
      !getPanelPermissions(route).annotation || state.value?.readOnly === true,
  );
  const disabled = computed(() => readOnly.value || busy.value);

  /** 仅接收当前路由且比现有状态更新的快照，避免晚到消息倒退帧状态。 */
  function acceptSnapshot(value: unknown) {
    if (!isSnapshot(value)) return;
    panel.acceptSnapshot(value);
  }

  /** 每次事件携带渲染时的上下文，旧对象和旧帧的事件直接丢弃。 */
  function dispatch(action: RoadAction, context: RoadContext) {
    if (busy.value || !state.value || !panel.isCurrentContext(context)) return;
    const browsing = [
      "close-properties",
      "open-global-properties",
      "copy-track-id",
      "select-label",
      "select-object",
      "open-object-properties",
      "select-annotation",
      "label-visibility",
      "object-visibility",
      "update-result-filters",
    ].includes(action.type);
    // 质检入口权限独立于属性编辑权限；只读仍能关闭和复制。
    const quality =
      action.type === "open-quality-comment" &&
      state.value.propertyPanel?.canQualityComment === true;
    if (!browsing && !quality && readOnly.value) return;
    // 只允许打开当前任务下的真实全局标签；查看不受对象编辑权限限制。
    if (
      action.type === "open-global-properties" &&
      !state.value.globalLabels?.some((label) => label.id === action.labelId)
    )
      return;
    if (action.type === "open-quality-comment" && !quality) return;
    // 只打开当前快照内真实对象；宿主仍需以同一上下文再次确认目标。
    if (
      action.type === "open-object-properties" &&
      !state.value.objects.some((object) => object.id === action.objectId)
    )
      return;
    if (action.type === "update-result-filters" && resultFiltersDisabled.value)
      return;
    if (
      action.type === "update-classification" &&
      state.value.classificationDisabled !== false
    )
      return;
    if (
      action.type === "update-track-id" &&
      !state.value.propertyPanel?.showTrackId
    )
      return;
    const intent = {
      context: utils.cloneDeep(context),
      action: utils.cloneDeep(action),
    };
    if (mock.value) acceptSnapshot(mock.value.dispatch(intent));
    else emitIntent(intent);
  }

  // 注册器变化时先注销旧处理器；组件卸载由 watch 的清理函数释放。
  watch(
    () => props.registerMessageHandler,
    (register, _previous, onCleanup) => {
      const unregister = register?.((incoming) => {
        if (
          !mockEnabled.value &&
          incoming.source === "scenario" &&
          incoming.type === "ROAD_PANEL_SYNC"
        ) {
          acceptSnapshot(incoming.payload);
        }
      });
      onCleanup(() => unregister?.());
    },
    { immediate: true },
  );

  // 只暴露 UI 快照；不注册 SDK 的正式标注保存用途，避免丢失几何数据。
  watch(
    () => props.registerCollector,
    (register, _previous, onCleanup) => {
      const unregister = register?.("road-panel-state", () => ({
        valid: state.value !== null,
        data: utils.cloneDeep(state.value),
      }));
      onCleanup(() => unregister?.());
    },
    { immediate: true },
  );

  // 会话变更重置面板；异步 Mock 加载通过代次检查，不回写已离开的样本。
  watch(
    () => [
      route.params.taskId,
      route.params.itemId,
      route.query.taskMode,
      route.query.itemMode,
      mockEnabled.value,
    ],
    async () => {
      const current = ++generation;
      sourceCategory.value = "all";
      state.value = null;
      mock.value = null;
      busy.value = false;
      failNextSave.value = false;
      if (import.meta.env.DEV && mockEnabled.value) {
        try {
          const { createRoadMockHost } = await import(
            "@/api/scenario-iframe/roadMock"
          );
          if (current !== generation) return;
          mock.value = createRoadMockHost(
            String(route.params.taskId),
            String(route.params.itemId),
            readOnly.value,
          );
          acceptSnapshot(mock.value.snapshot());
        } catch {
          if (current === generation)
            message.error(t("scenarioRoad.loadFailed"));
        }
      }
      if (current === generation) emitReady();
    },
    { immediate: true },
  );

  /** 离开布局后使所有尚未完成的加载与保存响应失效。 */
  onBeforeUnmount(() => {
    generation++;
  });

  /** 切帧只切换模拟宿主当前视图，各帧草稿独立保留。 */
  function switchFrame(frameId: string) {
    if (!mock.value || busy.value) return;
    acceptSnapshot(mock.value.switchFrame(frameId));
  }

  /** 显式回读模拟保存点；未保存数据的丢弃由界面确认。 */
  function reload() {
    if (!mock.value || busy.value) return;
    acceptSnapshot(mock.value.reload());
    message.success(t("scenarioRoad.reloaded"));
  }

  /** 提交先校验全部帧，再保存；失败时保留草稿，允许重试。 */
  async function save(submit = false) {
    const host = mock.value;
    if (!host || disabled.value) return;
    if (submit) {
      const result = host.validate();
      acceptSnapshot(result.snapshot);
      if (result.errors.length) {
        message.error(result.errors[0]!.message);
        return;
      }
    }
    const current = generation;
    busy.value = true;
    const fail = failNextSave.value;
    failNextSave.value = false;
    try {
      const saved = await host.save(fail);
      if (current !== generation) return;
      acceptSnapshot(saved);
      message.success(
        t(submit ? "scenarioRoad.submitted" : "scenarioRoad.saved"),
      );
    } catch (error) {
      if (current === generation)
        message.error(
          error instanceof Error ? error.message : t("scenarioRoad.saveFailed"),
        );
    } finally {
      if (current === generation) busy.value = false;
    }
  }

  return {
    ...panel,
    view,
    state,
    resultFilters,
    resultFiltersDisabled,
    changeResultFilters,
    mock,
    mockEnabled,
    readOnly,
    disabled,
    busy,
    failNextSave,
    dispatch,
    switchFrame,
    reload,
    save,
  };
}
