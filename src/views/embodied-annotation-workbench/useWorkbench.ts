import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import {
  onBeforeRouteLeave,
  onBeforeRouteUpdate,
  useRoute,
  useRouter,
} from "vue-router";
import { useI18n } from "vue-i18n";
import { Modal, message } from "ant-design-vue";

import {
  getEmbodiedTask,
  type EmbodiedTask,
} from "@/api/embodied-annotation-workbench";
import type {
  ActionSegment,
  InteractionEvent,
  TargetObject,
  WorkbenchContext,
} from "@/api/embodied-annotation-workbench/types";
import { useEpisodeDraft } from "./useEpisodeDraft";

/** 编排独立工作台的路由上下文、草稿保护和面板间协作。 */
export function useWorkbench() {
  const { t } = useI18n();
  const route = useRoute();
  const router = useRouter();
  const draft = useEpisodeDraft();
  const { snapshot, dirty, locked, canUndo, canRedo, issues, saveState } =
    draft;
  const episode = computed(() => snapshot.value?.episode);
  const actionId = ref<string>();
  const targetId = ref<string>();
  const currentMs = ref(1860);
  const leftCollapsed = ref(false);
  const rightCollapsed = ref(false);
  const activeTab = ref("action");
  const qualityDrawer = ref(false);
  const showGuide = ref(false);
  const loadError = ref(false);
  const guideKeys = [
    "guideActions",
    "guideTargets",
    "guideEvents",
    "guideSubmit",
  ];
  const currentAction = computed(
    () =>
      episode.value?.actions.find((action) => action.id === actionId.value) ??
      episode.value?.actions[0],
  );
  const currentTargets = computed(
    () =>
      episode.value?.targets.filter((target) =>
        currentAction.value?.targetIds.includes(target.id),
      ) ?? [],
  );
  const currentTarget = computed(
    () =>
      currentTargets.value.find((target) => target.id === targetId.value) ??
      currentTargets.value[0],
  );
  const context = computed<WorkbenchContext>(() => ({
    projectId: queryString(route.query.projectId),
    taskId: queryString(route.query.taskId),
    itemId: queryString(route.query.itemId),
  }));
  const task = ref<EmbodiedTask | null>(null);
  const sampleIndex = computed(
    () => task.value?.sampleIds.indexOf(context.value.itemId) ?? -1,
  );
  const atStart = computed(() => sampleIndex.value <= 0);
  const atEnd = computed(
    () => !task.value || sampleIndex.value >= task.value.sampleIds.length - 1,
  );
  const progress = computed(() => ({
    total:
      episode.value?.actions.filter((action) => action.status !== "已跳过")
        .length ?? 0,
    completed:
      episode.value?.actions.filter(
        (action) => action.status === "已完成" || action.status === "已保存",
      ).length ?? 0,
  }));
  const gridStyle = computed(() => ({
    "--ew-left": leftCollapsed.value ? "48px" : "clamp(240px, 16vw, 284px)",
    "--ew-right": rightCollapsed.value ? "48px" : "clamp(340px, 23vw, 400px)",
  }));
  const saveCaption = computed(() => {
    if (saveState.value === "error") return t("embodiedWorkbench.saveFailed");
    if (saveState.value === "saving") return t("embodiedWorkbench.saving");
    if (dirty.value) return t("embodiedWorkbench.saveIdle");
    return snapshot.value?.savedAt
      ? t("embodiedWorkbench.savedAt", {
          time: new Date(snapshot.value.savedAt).toLocaleTimeString("zh-CN", {
            hour12: false,
          }),
        })
      : t("embodiedWorkbench.unsaved");
  });
  const saveClass = computed(() => [
    "ew-save",
    dirty.value || saveState.value === "error" ? "ew-save--pending" : "",
  ]);

  /** 查询参数只接受单个字符串，拒绝数组形式隐式转换造成错误归属。 */
  function queryString(value: unknown): string {
    return typeof value === "string" ? value : "";
  }
  /** 载入明确项目、任务和样本，首次选择参考页中的第二个动作。 */
  async function handleLoad() {
    try {
      task.value = await getEmbodiedTask(
        context.value.projectId,
        context.value.taskId,
      );
      loadError.value = !(await draft.load(context.value));
    } catch {
      loadError.value = true;
      task.value = null;
    }
    if (!loadError.value && episode.value) {
      actionId.value =
        episode.value.actions[1]?.id ?? episode.value.actions[0]?.id;
      targetId.value = episode.value.targets[0]?.id;
      currentMs.value = Math.min(1860, episode.value.durationMs);
    }
  }
  watch(() => route.fullPath, handleLoad, { immediate: true });

  /** 动作被删除或历史恢复后，选择稳定回落至现存动作。 */
  watch(currentAction, (action) => {
    actionId.value = action?.id;
    if (!action?.targetIds.includes(targetId.value ?? ""))
      targetId.value = action?.targetIds[0];
  });
  /** 同时限制按钮、时间轴与键盘输入的播放位置。 */
  function handleSeek(ms: number) {
    currentMs.value = Math.max(
      0,
      Math.min(episode.value?.durationMs ?? 0, Math.round(ms)),
    );
  }
  /** 动作列表与时间轴共享选择状态，并定位片段起点。 */
  function handleSelect(id: string) {
    const action = episode.value?.actions.find((item) => item.id === id);
    if (action) {
      actionId.value = id;
      targetId.value = action.targetIds[0];
      handleSeek(action.startMs);
    }
  }
  /** 表单和快捷键修改当前动作，统一经过草稿模型的时间约束。 */
  function handleUpdate(patch: Partial<ActionSegment>) {
    if (currentAction.value) draft.updateAction(currentAction.value.id, patch);
  }
  /** 时间轴边界使用指定动作 ID，拖动过程中不依赖当前选择变化。 */
  function handleTimelineUpdate(id: string, patch: Partial<ActionSegment>) {
    draft.updateAction(id, patch);
  }
  /** 创建动作后立即选择它，空动作集合也可继续编辑。 */
  function handleAdd() {
    handleSelect(draft.addAction(currentMs.value));
  }
  /** 复制后进入新动作，便于继续修改时间范围。 */
  function handleCopy() {
    if (currentAction.value) {
      const id = draft.duplicateAction(currentAction.value.id);
      if (id) handleSelect(id);
    }
  }
  /** 删除可通过撤销恢复，仍保留一次明确确认避免误触。 */
  function handleDelete() {
    const action = currentAction.value;
    if (!action || locked.value) return;
    Modal.confirm({
      title: t("embodiedWorkbench.deleteTitle"),
      content: t("embodiedWorkbench.deleteConfirm", {
        code: action.code,
        name: action.label,
      }),
      okText: t("embodiedWorkbench.confirm"),
      cancelText: t("embodiedWorkbench.cancel"),
      okButtonProps: { danger: true },
      onOk: () => draft.removeAction(action.id),
    });
  }
  /** 保存失败保留草稿并反馈；成功时间由存储 API 返回。 */
  async function handleSave(): Promise<boolean> {
    const saved = await draft.save();
    if (saved) message.success(t("embodiedWorkbench.saved"));
    else message.error(t("embodiedWorkbench.saveFailed"));
    return saved;
  }
  /** 提交先展示阻断清单，通过并持久化成功后才报告提交完成。 */
  async function handleSubmit() {
    if (issues.value.some((issue) => issue.level === "error")) {
      activeTab.value = "quality";
      qualityDrawer.value = true;
      message.error(t("embodiedWorkbench.submitBlocked"));
      return;
    }
    if (await draft.submit())
      message.success(t("embodiedWorkbench.submitSuccess"));
    else message.error(t("embodiedWorkbench.saveFailed"));
  }
  /** 切换样本和返回前提供保存机会，取消或保存失败均保留当前页面。 */
  async function protectDraft(): Promise<boolean> {
    if (!dirty.value) return true;
    return new Promise((resolve) =>
      Modal.confirm({
        title: t("embodiedWorkbench.dirtyTitle"),
        content: t("embodiedWorkbench.dirtyContent"),
        okText: t("embodiedWorkbench.saveAndLeave"),
        cancelText: t("embodiedWorkbench.cancel"),
        onOk: async () => {
          resolve(await handleSave());
        },
        onCancel: () => {
          resolve(false);
        },
      }),
    );
  }
  /** 同任务样本通过明确的样本列表前后切换，不生成不存在的 ID。 */
  async function handleSample(direction: number) {
    const itemId = task.value?.sampleIds[sampleIndex.value + direction];
    if (itemId && (await protectDraft()))
      await router.replace({
        path: route.path,
        query: { ...route.query, itemId },
      });
  }
  /** 浏览器关页或刷新时让原生确认框保护尚未保存的编辑。 */
  function handleBeforeUnload(event: BeforeUnloadEvent) {
    if (dirty.value) {
      event.preventDefault();
      event.returnValue = "";
    }
  }
  onBeforeRouteLeave(protectDraft);
  onBeforeRouteUpdate(protectDraft);
  onMounted(() => window.addEventListener("beforeunload", handleBeforeUnload));
  onBeforeUnmount(() =>
    window.removeEventListener("beforeunload", handleBeforeUnload),
  );

  /** 对象属性更新在一次事务内完成，保留完整撤销记录。 */
  function handleTargetUpdate(id: string, patch: Partial<TargetObject>) {
    draft.change((item) => {
      item.targets = item.targets.map((target) =>
        target.id === id ? { ...target, ...patch } : target,
      );
    });
  }
  /** 新对象具有独立 Track ID，同时关联当前动作并选中。 */
  function handleTargetAdd() {
    const action = currentAction.value;
    if (!action || !episode.value) return;
    const id = `target-${crypto.randomUUID()}`;
    draft.change((item) => {
      const trackNo =
        Math.max(
          0,
          ...item.targets.map((target) => Number(target.trackId.slice(1)) || 0),
        ) + 1;
      item.targets.push({
        id,
        trackId: `T${String(trackNo).padStart(2, "0")}`,
        category: t("embodiedWorkbench.targetPackage"),
        name: t("embodiedWorkbench.newTarget"),
        state: "未知",
        occlusion: 0,
        truncated: false,
        keyframes: [
          {
            frame: Math.round((currentMs.value * item.fps) / 1000),
            timeMs: currentMs.value,
            box: { x: 34, y: 24, width: 15, height: 30 },
            visible: true,
          },
        ],
      });
      item.actions = item.actions.map((item) =>
        item.id === action.id
          ? { ...item, targetIds: [...item.targetIds, id] }
          : item,
      );
    });
    targetId.value = id;
  }
  /** 新事件记录真实当前帧、主体和当前目标关联。 */
  function handleEventAdd() {
    const action = currentAction.value;
    if (action && episode.value)
      handleUpdate({
        events: [
          ...action.events,
          {
            id: `event-${crypto.randomUUID()}`,
            type: "接触开始",
            frame: Math.round((currentMs.value * episode.value.fps) / 1000),
            timeMs: currentMs.value,
            actor: action.actor,
            targetId: currentTarget.value?.id,
          },
        ],
      });
  }
  /** 事件更新保持其他事件内容和顺序不变。 */
  function handleEventUpdate(id: string, patch: Partial<InteractionEvent>) {
    if (currentAction.value)
      handleUpdate({
        events: currentAction.value.events.map((event) =>
          event.id === id ? { ...event, ...patch } : event,
        ),
      });
  }
  /** 删除当前动作内指定事件，可撤销恢复。 */
  function handleEventRemove(id: string) {
    if (currentAction.value)
      handleUpdate({
        events: currentAction.value.events.filter((event) => event.id !== id),
      });
  }
  /** 质量问题定位同时选中该帧所属动作，避免显示无关表单。 */
  function handleLocate(frame: number) {
    const ms = (frame * 1000) / (episode.value?.fps ?? 30);
    const action = episode.value?.actions.find(
      (item) => ms >= item.startMs && ms < item.endMs,
    );
    if (action) {
      actionId.value = action.id;
      targetId.value = action.targetIds[0];
    }
    handleSeek(ms);
    qualityDrawer.value = false;
  }
  /** 只处理用户明确确认的人工问题，不删除自动检查项。 */
  function handleResolve(id: string) {
    draft.change((item) => {
      item.actions = item.actions.map((action) => ({
        ...action,
        issues: action.issues.map((issue) =>
          issue.id === id ? { ...issue, resolved: true } : issue,
        ),
      }));
    });
  }
  /** 工作台各面板的临时 UI 状态不写入业务快照。 */
  function handleTab(key: string) {
    activeTab.value = key;
  }
  /** 目标框入口打开目标页并保留当前对象。 */
  function handleTargetTab() {
    activeTab.value = "target";
    rightCollapsed.value = false;
  }
  /** 当前动作内对象的查看选择。 */
  function handleTargetSelect(id: string) {
    targetId.value = id;
  }
  /** 折叠左栏时让中间媒体区域获得空间。 */
  function handleLeftToggle() {
    leftCollapsed.value = !leftCollapsed.value;
  }
  /** 折叠右栏时保留恢复入口。 */
  function handleRightToggle() {
    rightCollapsed.value = !rightCollapsed.value;
  }
  /** 打开规范，不修改当前数据。 */
  function handleGuide() {
    showGuide.value = true;
  }
  /** 质量面板与提交失败共用同一问题抽屉。 */
  function handleQuality() {
    qualityDrawer.value = true;
  }
  return {
    t,
    draft,
    snapshot,
    dirty,
    locked,
    canUndo,
    canRedo,
    issues,
    saveState,
    episode,
    currentAction,
    currentTargets,
    currentTarget,
    currentMs,
    leftCollapsed,
    rightCollapsed,
    activeTab,
    qualityDrawer,
    showGuide,
    loadError,
    guideKeys,
    atStart,
    atEnd,
    progress,
    gridStyle,
    saveCaption,
    saveClass,
    handleLoad,
    handleSeek,
    handleSelect,
    handleUpdate,
    handleTimelineUpdate,
    handleAdd,
    handleCopy,
    handleDelete,
    handleSave,
    handleSubmit,
    handleSample,
    handleTargetUpdate,
    handleTargetAdd,
    handleEventAdd,
    handleEventUpdate,
    handleEventRemove,
    handleLocate,
    handleResolve,
    handleTab,
    handleTargetTab,
    handleTargetSelect,
    handleLeftToggle,
    handleRightToggle,
    handleGuide,
    handleQuality,
  };
}
