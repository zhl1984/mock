import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  shallowRef,
  watch,
} from "vue";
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
import { downloadStandardEmbodiedExport } from "@/api/embodied-annotation-workbench/export-standard";
import {
  runAiPreCutInference,
  snapTimelineGaps,
  type TimelineGap,
} from "@/api/embodied-annotation-workbench/ai-segmentation";
import {
  loadEmbodiedTemplate,
  getSegmentLabels,
  type WorkbenchTemplate,
} from "@/api/embodied-annotation-workbench/template";
import {
  getAttributeDefaults,
  validateEpisodeTemplate,
} from "@/api/embodied-annotation-workbench/template-values";
import type {
  ActionSegment,
  EmbodiedEpisode,
  QualityIssue,
  WorkbenchContext,
} from "@/api/embodied-annotation-workbench/types";
import { formatTime } from "@/api/embodied-annotation-workbench/validation";
import { useThemeStore } from "@/stores/theme";
import { useEpisodeDraft } from "./useEpisodeDraft";
import { useWorkbenchObjects } from "./useWorkbenchObjects";
import { frameIndex, frameTime, stepFrameTime } from "./time-utils";

/** 原生新版工作台负责上下文编排，持久化与协议转换均留在业务 API。 */
export function useWorkbench() {
  const { t } = useI18n();
  const prefix = "embodiedWorkbench.nextUi.";
  const route = useRoute();
  const router = useRouter();
  const theme = useThemeStore();
  const task = shallowRef<EmbodiedTask | null>(null);
  const isReviewMode = computed(() => task.value?.mode === "review");
  const draft = useEpisodeDraft(() => isReviewMode.value);
  const { snapshot, dirty, locked, canUndo, canRedo, saveState } = draft;
  const episode = computed(() => snapshot.value?.episode);
  const template = shallowRef<WorkbenchTemplate | null>(null);
  const actionId = ref<string>();
  const targetId = ref<string>();
  const activeCameraId = ref<string>("");
  const currentMs = ref(0);
  const tab = ref<"annotations" | "sample" | "issues">("annotations");
  const view = ref<"segment" | "target" | "sample">("segment");
  const unit = ref<"seconds" | "frames">("seconds");
  const checked = ref(false);
  // 仅保存本次会话尝试校验过的片段ID；新建片段不继承其他片段的错误状态。
  const validationActionIds = ref<string[]>([]);
  const loadError = ref("");
  const templateError = ref("");
  const loading = ref(false);
  const showGuide = ref(false);
  const showShortcuts = ref(false);
  const preview = ref(false);
  const aiAnalyzing = ref(false);
  const aiProgressText = ref("");
  let requestId = 0;
  let templateRequestId = 0;
  const invalidDrafts = new Set<string>();
  const currentAction = computed(() =>
    episode.value?.actions.find((action) => action.id === actionId.value),
  );
  const currentTargets = computed(
    () =>
      episode.value?.targets
        .filter((target) => currentAction.value?.targetIds.includes(target.id))
        .map((target) => ({
          ...target,
          // 删除共享绘框只在本片段隐藏，播放器与时间轴不能显示已删除记录。
          keyframes: target.keyframes.filter(
            (frame) =>
              !currentAction.value?.targetFrameExclusions?.[
                target.id
              ]?.includes(frame.frame),
          ),
        })) ?? [],
  );
  const context = computed<WorkbenchContext>(() => ({
    projectId: queryString(route.query.projectId),
    taskId: queryString(route.query.taskId),
    itemId: queryString(route.query.itemId),
  }));
  const issues = computed(() => {
    if (!episode.value) return [];
    const confirmations: QualityIssue[] = episode.value.actions
      .filter(
        (action) => !["已完成", "已保存", "已跳过"].includes(action.status),
      )
      .map((action) => ({
        id: `${action.id}-confirmed`,
        actionId: action.id,
        field: "confirmed",
        type: "动作语义",
        level: "error",
        message: t(prefix + "confirmationRequired", { code: action.code }),
        resolved: false,
      }));
    const collected = [
      ...draft.issues.value,
      ...confirmations,
      ...(template.value
        ? validateEpisodeTemplate(episode.value, template.value)
        : []),
    ];
    return [...new Map(collected.map((issue) => [issue.id, issue])).values()];
  });
  const errorCount = computed(
    () => issues.value.filter((issue) => issue.level === "error").length,
  );
  const warningCount = computed(
    () => issues.value.filter((issue) => issue.level === "warning").length,
  );
  // 校验始终完整计算供确认/提交使用，展示仅放行用户明确触发过的范围。
  const visibleIssues = computed(() =>
    issues.value.filter((issue) => {
      if (issue.field === "confirmed" && !checked.value) return false;
      if (issue.actionId)
        return validationActionIds.value.includes(issue.actionId);
      if (issue.targetId)
        return episode.value?.actions.some(
          (action) =>
            validationActionIds.value.includes(action.id) &&
            action.targetIds.includes(issue.targetId!),
        );
      return checked.value;
    }),
  );
  const showValidation = computed(
    () =>
      !!actionId.value && validationActionIds.value.includes(actionId.value),
  );
  const sampleIndex = computed(
    () => task.value?.sampleIds.indexOf(context.value.itemId) ?? -1,
  );
  const atStart = computed(() => sampleIndex.value <= 0);
  const atEnd = computed(
    () => !task.value || sampleIndex.value >= task.value.sampleIds.length - 1,
  );
  const saveCaption = computed(() =>
    saveState.value === "error"
      ? t("embodiedWorkbench.saveFailed")
      : saveState.value === "saving"
        ? t("embodiedWorkbench.saving")
        : dirty.value
          ? t("embodiedWorkbench.saveIdle")
          : snapshot.value?.savedAt
            ? t("embodiedWorkbench.savedAt", {
                time: new Date(snapshot.value.savedAt).toLocaleTimeString(
                  "zh-CN",
                  { hour12: false },
                ),
              })
            : t("embodiedWorkbench.unsaved"),
  );
  const objects = useWorkbenchObjects({
    draft,
    episode,
    template,
    actionId,
    targetId,
    activeCameraId,
    currentMs,
    view,
    seek: handleSeek,
    onSelectCamera: handleCameraChange,
  });
  const linkedObjects = computed(
    () =>
      episode.value?.targets.filter((target) =>
        episode.value?.actions.some((action) =>
          action.targetIds.includes(target.id),
        ),
      ) ?? [],
  );
  const frameCount = computed(() =>
    linkedObjects.value.reduce(
      (sum, target) => sum + target.keyframes.length,
      0,
    ),
  );

  /** 未完成 JSON 输入不得被当作有效属性暂存；有效后立即解除阻断。 */
  function handleInvalidDraft(id: string, invalid: boolean): void {
    if (invalid) invalidDrafts.add(id);
    else invalidDrafts.delete(id);
  }
  /** 原始文本尚未通过属性控件校验时保留输入并提示修正。 */
  function blockInvalidDraft(): boolean {
    // 只有仍存在于当前模板和样本中的字段才可阻断保存；切页本身不忽略非法JSON。
    for (const key of invalidDrafts) {
      const [scope, ownerId, labelId, attributeId] = key.split(":");
      const schemaId = scope === "global" ? ownerId : labelId;
      const fieldId = scope === "global" ? labelId : attributeId;
      const label = (
        scope === "global"
          ? template.value?.globalLabels
          : template.value?.labels
      )?.find((item) => item.id === schemaId);
      const ownerExists =
        scope === "global" ||
        (scope === "segment"
          ? episode.value?.actions.some(
              (item) => item.id === ownerId && item.labelId === labelId,
            )
          : episode.value?.targets.some(
              (item) => item.id === ownerId && item.labelId === labelId,
            ));
      if (
        !ownerExists ||
        !label?.attributes.some(
          (item) => item.id === fieldId && item.type === "json",
        )
      )
        invalidDrafts.delete(key);
    }
    if (!invalidDrafts.size) return false;
    message.warning(t("embodiedWorkbench.nextUi.attributes.invalidJson"));
    return true;
  }
  /** URL 归属不进行猜测，数组或缺失值交由 API 拒绝。 */
  function queryString(value: unknown): string {
    return typeof value === "string" ? value : "";
  }
  /** 首次与手工重试读取模板；失败保留可恢复的业务草稿。 */
  async function handleTemplateLoad(): Promise<void> {
    const request = ++templateRequestId;
    const requestedContext = { ...context.value };
    templateError.value = "";
    try {
      const next = await loadEmbodiedTemplate(requestedContext);
      if (
        request !== templateRequestId ||
        requestedContext.projectId !== context.value.projectId ||
        requestedContext.itemId !== context.value.itemId
      )
        return;
      if (JSON.stringify(next) !== JSON.stringify(template.value)) {
        template.value = next;
        draft.syncTemplate(next);
      }
    } catch (error) {
      if (request !== templateRequestId) return;
      templateError.value =
        error instanceof Error ? error.message : t(prefix + "templateFailed");
    }
  }
  /** 路由样本切换隔离加载，异步旧请求不能覆盖当前样本页面。 */
  async function handleLoad(): Promise<void> {
    const request = ++requestId;
    loading.value = true;
    loadError.value = "";
    template.value = null;
    templateError.value = "";
    try {
      const nextTask = await getEmbodiedTask(
        context.value.projectId,
        context.value.taskId,
      );
      if (request !== requestId) return;
      task.value = nextTask;
      if (!(await draft.load(context.value)))
        throw new Error(draft.error.value || t("embodiedWorkbench.loadFailed"));
      if (request !== requestId) return;
      await handleTemplateLoad();
      const selected =
        episode.value?.actions.find(
          (action) => action.status !== "已完成" && action.status !== "已保存",
        ) ?? episode.value?.actions[0];
      actionId.value = selected?.id;
      targetId.value = undefined;
      activeCameraId.value = episode.value?.cameras?.[0]?.id ?? "";
      currentMs.value = selected?.startMs ?? 0;
      tab.value = "annotations";
      view.value = "segment";
      invalidDrafts.clear();
      checked.value = false;
      validationActionIds.value = [];
      preview.value = false;
      objects.handleCancelDraw();
    } catch (error) {
      loadError.value =
        error instanceof Error
          ? error.message
          : t("embodiedWorkbench.loadFailed");
    } finally {
      if (request === requestId) loading.value = false;
    }
  }
  watch(() => route.fullPath, handleLoad, { immediate: true });
  /** 历史和删除可能移除当前对象，稳定回落而不读取失效引用。 */
  watch(episode, (value) => {
    if (!value) return;
    if (!value.cameras?.some((camera) => camera.id === activeCameraId.value)) {
      activeCameraId.value = value.cameras?.[0]?.id ?? "";
    }
    if (!value.actions.some((action) => action.id === actionId.value))
      actionId.value = value.actions[0]?.id;
    if (!currentAction.value?.targetIds.includes(targetId.value ?? "")) {
      targetId.value = undefined;
      if (view.value === "target")
        targetId.value = currentAction.value?.targetIds.find((id) =>
          value.targets.some((target) => target.id === id),
        );
    }
  });
  /** 切换主画布观测视角并结束未落盘的画框手势，避免跨视角误绘。 */
  function handleCameraChange(cameraId: string): void {
    if (activeCameraId.value === cameraId) return;
    activeCameraId.value = cameraId;
    objects.handleCancelDraw();
  }
  /** 视频时间可保留真实帧小数，显示与数据换算独立。 */
  function handleSeek(ms: number): void {
    if (Number.isFinite(ms))
      currentMs.value = Math.max(
        0,
        Math.min(episode.value?.durationMs ?? 0, ms),
      );
  }
  /** 选择动作让素材、结果和编辑器共享同一操作上下文。 */
  function handleSelect(id: string): void {
    const action = episode.value?.actions.find((item) => item.id === id);
    if (!action) return;
    draft.endGroup();
    objects.handleCancelDraw();
    const showObjects = view.value === "target";
    actionId.value = id;
    targetId.value = showObjects
      ? action.targetIds.find((targetId) =>
          episode.value?.targets.some((target) => target.id === targetId),
        )
      : undefined;
    view.value = showObjects ? "target" : "segment";
    if (tab.value === "sample") tab.value = "annotations";
    handleSeek(action.startMs);
  }
  /** 右侧页签仅切换片段/对象视图，已提交数据也可只读浏览。 */
  function handleInspectorView(next: "segment" | "target"): void {
    draft.endGroup();
    objects.handleCancelDraw();
    view.value = next;
    if (next === "target")
      targetId.value = currentAction.value?.targetIds.find((id) =>
        episode.value?.targets.some((target) => target.id === id),
      );
    else targetId.value = undefined;
  }
  /** 全局页签独立显示整段字段，返回时仍保留上次选择的片段。 */
  function handleTab(value: "annotations" | "sample" | "issues"): void {
    draft.endGroup();
    objects.handleCancelDraw();
    tab.value = value;
    // 整段表单在左侧原位填写，右侧保留当前片段或对象；返回片段列表时恢复片段视图。
    if (value === "annotations") view.value = "segment";
  }
  /** 右侧动作字段变化失效当前人工确认，连续输入按字段合并。 */
  function handleUpdate(patch: Partial<ActionSegment>): void {
    if (!currentAction.value) return;
    // 控件重复发送相同值不应撤销人工确认或产生无效历史。
    if (
      Object.entries(patch).every(
        ([field, value]) =>
          JSON.stringify(
            currentAction.value?.[field as keyof ActionSegment],
          ) === JSON.stringify(value),
      )
    )
      return;
    draft.updateAction(
      currentAction.value.id,
      { ...patch, status: "编辑中" },
      `action:${currentAction.value.id}:${Object.keys(patch).join(",")}`,
    );
  }
  /** 动作类别由稳定模板ID切换，保留时间/对象并明确确认清理旧动作答案。 */
  function handleActionCategory(labelId: string): void {
    const action = currentAction.value;
    const label =
      template.value &&
      getSegmentLabels(template.value).find((item) => item.id === labelId);
    if (!action || !label || locked.value || action.labelId === labelId) return;
    const apply = () => {
      draft.updateAction(action.id, {
        labelId: label.id,
        label: label.displayName,
        attributes: getAttributeDefaults(label),
        status: "编辑中",
      });
    };
    if (action.labelId)
      Modal.confirm({
        title: t(prefix + "actionCategoryTitle"),
        content: t(prefix + "actionCategoryContent"),
        okText: t("embodiedWorkbench.confirm"),
        cancelText: t("embodiedWorkbench.cancel"),
        onOk: apply,
      });
    else apply();
  }
  /** 仅处理人工录入的问题；自动校验仍以真实标注数据重新计算。 */
  function handleResolveIssue(id: string): void {
    const action = currentAction.value;
    if (!action || locked.value) return;
    draft.updateAction(action.id, {
      issues: action.issues.map((issue) =>
        issue.id === id ? { ...issue, resolved: true } : issue,
      ),
      status: "编辑中",
    });
  }
  /** 整段语义与模板全局值分别保存，不复制进动作模型。 */
  function handleEpisodeUpdate(patch: Partial<EmbodiedEpisode>): void {
    draft.change(
      (item) => Object.assign(item, patch),
      `episode:${Object.keys(patch).join(",")}`,
    );
  }
  /** 新增严格使用当前片段结束加一毫秒；无空隙仍让用户修正冲突。 */
  function handleAdd(id = actionId.value): void {
    const created = draft.addAfterAction(id);
    if (!created) {
      message.warning(t(prefix + "atVideoEnd"));
      return;
    }
    handleSelect(created);
    message.info(
      t(prefix + "createdAfter", {
        time: formatTime(currentAction.value?.startMs ?? 0),
      }),
    );
  }
  /** 时间轴单次边界修改合并为一个业务事务。 */
  function handleTimelineUpdate(
    id: string,
    patch: Partial<ActionSegment>,
  ): void {
    draft.updateAction(id, { ...patch, status: "编辑中" });
  }
  /** 点击未覆盖时间间隙快速生成对应动作区间，支持单步撤销。 */
  function handleFillGap(gap: TimelineGap): void {
    if (locked.value || gap.endMs <= gap.startMs) return;
    const id = draft.addAction(gap.startMs, gap.endMs);
    handleSelect(id);
    const created = episode.value?.actions.find((item) => item.id === id);
    if (created) {
      message.info(t(prefix + "gapFilled", { code: created.code }));
    }
  }
  /** AI 智能预切分异步接入机械臂信号拐点/视觉边界与多模态大模型，仅补全未覆盖空隙，边推理边落盘。 */
  async function handleAiPreCut(): Promise<void> {
    const item = episode.value;
    if (!item || locked.value || aiAnalyzing.value) return;
    const targetEpisodeId = item.id;
    aiAnalyzing.value = true;
    aiProgressText.value = "";
    const insertedIds = new Set<string>();
    try {
      const result = await runAiPreCutInference(
        item,
        (progress) => {
          if (episode.value?.id === targetEpisodeId) {
            aiProgressText.value = progress.label;
          }
        },
        {
          onSegmentReady: (segment) => {
            if (episode.value?.id !== targetEpisodeId) return;
            if (insertedIds.has(segment.id)) return;
            insertedIds.add(segment.id);
            draft.change((target) => {
              target.actions = [...target.actions, segment].sort(
                (a, b) => a.startMs - b.startMs,
              );
            });
            if (insertedIds.size === 1) {
              handleSelect(segment.id);
            }
          },
        },
      );
      // 异步推理完成前若用户已切换至其它样本，丢弃过期响应以免污染当前草稿。
      if (episode.value?.id !== targetEpisodeId) return;
      if (!result.segments.length) {
        message.info(result.summary || t(prefix + "aiPreCutEmpty"));
        return;
      }
      const remaining = result.segments.filter(
        (seg) => !insertedIds.has(seg.id),
      );
      if (remaining.length) {
        draft.change((target) => {
          target.actions = [...target.actions, ...remaining].sort(
            (a, b) => a.startMs - b.startMs,
          );
        });
        if (!insertedIds.size) {
          handleSelect(remaining[0]!.id);
        }
      }
      message.success(result.summary);
    } catch (error) {
      if (episode.value?.id === targetEpisodeId) {
        message.error(
          error instanceof Error ? error.message : t(prefix + "aiPreCutFailed"),
        );
      }
    } finally {
      aiAnalyzing.value = false;
      aiProgressText.value = "";
    }
  }
  /** 吸附并消除相邻动作及视频首尾的空白间隙，支持单步撤销。 */
  function handleSnapGaps(): void {
    const item = episode.value;
    if (!item || locked.value || !item.actions.length) return;
    const { actions: nextActions, fixedCount } = snapTimelineGaps(
      item.actions,
      item.durationMs,
    );
    if (!fixedCount) {
      message.info(t(prefix + "snapGapsEmpty"));
      return;
    }
    draft.change((target) => {
      target.actions = nextActions;
    });
    message.success(t(prefix + "snapGapsDone", { count: fixedCount }));
  }
  /** 帧级取整到有效源帧，秒级保持毫秒精度。 */
  function handleBoundary(field: "startMs" | "endMs"): void {
    const item = episode.value;
    if (!item || !currentAction.value) return;
    const value =
      unit.value === "frames"
        ? frameTime(
            frameIndex(currentMs.value, item.durationMs, item.fps),
            item.fps,
          )
        : Math.round(currentMs.value);
    draft.updateAction(currentAction.value.id, {
      [field]: value,
      status: "编辑中",
    });
  }
  /** 拆分动作范围保留原对象关联，两个片段独立待确认。 */
  function handleSplit(): void {
    const id =
      currentAction.value &&
      draft.splitAction(currentAction.value.id, currentMs.value);
    if (!id) {
      message.info(t(prefix + "splitInside"));
      return;
    }
    handleSelect(id);
    message.success(t(prefix + "splitDone"));
  }
  /** 删除显式确认，可用统一撤销恢复片段及关联。 */
  function handleDelete(): void {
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
  /** 从自动或模板问题回到它对应的动作、对象和属性。 */
  async function handleLocate(issue: QualityIssue): Promise<void> {
    const target =
      issue.targetId &&
      episode.value?.targets.find((item) => item.id === issue.targetId);
    const action =
      episode.value?.actions.find((item) => item.id === issue.actionId) ??
      episode.value?.actions.find((item) =>
        target
          ? item.targetIds.includes(target.id)
          : issue.id.startsWith(item.id),
      );
    if (action) handleSelect(action.id);
    if (target) {
      targetId.value = target.id;
      view.value = "target";
    } else if (
      issue.id.startsWith("episode") ||
      issue.field?.startsWith("global:")
    )
      tab.value = "sample";
    if (issue.frame !== undefined && episode.value)
      handleSeek(frameTime(issue.frame, episode.value.fps));
    await nextTick();
    const controls = [
      ...document.querySelectorAll<HTMLElement>(
        tab.value === "sample"
          ? ".workbench-sidebar input, .workbench-sidebar textarea, .workbench-sidebar select"
          : ".workbench-inspector input, .workbench-inspector textarea, .workbench-inspector select",
      ),
    ];
    const control = controls.find(
      (item) =>
        item.closest<HTMLElement>("[data-field]")?.dataset.field ===
          issue.field ||
        item.closest<HTMLElement>("[data-attribute-id]")?.dataset
          .attributeId === issue.field?.split("attribute:").pop(),
    );
    control?.scrollIntoView?.({ block: "center" });
    control?.focus();
  }
  /** 确认片段仅校验当前内容，其他片段的问题留到整体检查定位。 */
  function handleConfirm(): void {
    const action = currentAction.value;
    if (!action || locked.value) return;
    if (!validationActionIds.value.includes(action.id))
      validationActionIds.value = [...validationActionIds.value, action.id];
    if (blockInvalidDraft()) return;
    // 当前确认只检查内容，不把“尚未人工确认”本身作为确认的前置阻断。
    const contentIssues = [
      ...draft.issues.value,
      ...(template.value && episode.value
        ? validateEpisodeTemplate(episode.value, template.value)
        : []),
    ];
    const issue = contentIssues.find(
      (item) =>
        item.level === "error" &&
        item.field !== "confirmed" &&
        (item.actionId === action.id ||
          (item.targetId && action.targetIds.includes(item.targetId)) ||
          item.id.startsWith(action.id)),
    );
    if (issue) {
      void handleLocate(issue);
      message.warning(issue.message);
      return;
    }
    draft.updateAction(action.id, { status: "已完成" });
    message.success(t(prefix + "confirmed", { code: action.code }));
    const next = episode.value?.actions.find(
      (item) => item.status !== "已完成" && item.status !== "已保存",
    );
    if (next) handleSelect(next.id);
  }
  /** 原 API 实际写入成功才反馈成功，并保留并发输入的脏状态。 */
  async function handleSave(): Promise<boolean> {
    if (blockInvalidDraft()) return false;
    await handleTemplateLoad();
    if (templateError.value) {
      message.error(templateError.value);
      return false;
    }
    const saved = await draft.save();
    if (saved) message.success(t("embodiedWorkbench.saveSuccess"));
    else message.error(draft.error.value || t("embodiedWorkbench.saveFailed"));
    return saved;
  }
  /** 导出通用标准具身标注 JSON 文件，供下游算法/交付校验使用。 */
  function handleExport(): void {
    if (!episode.value) return;
    downloadStandardEmbodiedExport(
      episode.value,
      template.value,
      context.value,
    );
    message.success(
      t(prefix + "exportedStandard", {
        file: `${episode.value.id}.standard.json`,
      }),
    );
  }
  /** 全局检查保留错误定位，全部必要条件通过才进入预览。 */
  function handleCheck(): void {
    if (isReviewMode.value) return;
    if (!template.value || locked.value) return;
    checked.value = true;
    validationActionIds.value =
      episode.value?.actions.map((action) => action.id) ?? [];
    if (blockInvalidDraft()) return;
    const first = issues.value.find((issue) => issue.level === "error");
    if (first) {
      tab.value = "issues";
      void handleLocate(first);
      return;
    }
    preview.value = true;
  }
  /** 预览确认后仍重新执行 API 校验，保存质检状态才锁定。 */
  async function handleSubmit(): Promise<void> {
    if (blockInvalidDraft()) return;
    await handleTemplateLoad();
    if (templateError.value) {
      message.error(templateError.value);
      return;
    }
    if (issues.value.some((issue) => issue.level === "error")) {
      preview.value = false;
      handleCheck();
      return;
    }
    const saved = await draft.submit();
    if (saved) {
      preview.value = false;
      message.success(t("embodiedWorkbench.submitSuccess"));
    } else
      message.error(draft.error.value || t("embodiedWorkbench.submitBlocked"));
  }
  /** 关页和路由离开保留现有保存确认规则。 */
  async function protectDraft(): Promise<boolean> {
    if (!dirty.value) return true;
    return new Promise((resolve) =>
      Modal.confirm({
        title: t("embodiedWorkbench.dirtyTitle"),
        content: t("embodiedWorkbench.dirtyContent"),
        okText: t("embodiedWorkbench.saveAndLeave"),
        cancelText: t("embodiedWorkbench.cancel"),
        onOk: async () => resolve(await handleSave()),
        onCancel: () => resolve(false),
      }),
    );
  }
  /** 同任务导航只选择 API 明确提供的样本，不生成不存在的样本参数。 */
  async function handleSample(direction: number): Promise<void> {
    const itemId = task.value?.sampleIds[sampleIndex.value + direction];
    if (itemId && (await protectDraft()))
      await router.replace({
        path: route.path,
        query: { ...route.query, itemId },
      });
  }
  /** 草稿未保存时使用浏览器原生离开保护。 */
  function handleBeforeUnload(event: BeforeUnloadEvent): void {
    if (dirty.value) {
      event.preventDefault();
      event.returnValue = "";
    }
  }
  /** 仅工作区快捷键可写标注；输入框、对话框保留控件自身键盘行为。 */
  function handleKeyboard(event: KeyboardEvent): void {
    const target = event.target;
    if (
      (target instanceof Element &&
        target.closest(
          "input,textarea,select,[contenteditable=true],.ant-modal",
        )) ||
      document.querySelector(".ant-modal-wrap:not([style*='display: none'])") ||
      !episode.value
    )
      return;
    if (event.ctrlKey || event.metaKey) {
      if (event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) draft.redo();
        else draft.undo();
      }
      return;
    }
    if (event.altKey) return;
    const key = event.key.toLowerCase();
    if (key === "i" || key === "o") {
      event.preventDefault();
      handleBoundary(key === "i" ? "startMs" : "endMs");
    }
    if (key === "s") handleSplit();
    if (key === "b") objects.handleObjectAdd();
    if (key === "v" || key === "escape") objects.handleCancelDraw();
    if (key === "enter" && !locked.value && currentAction.value) {
      event.preventDefault();
      handleConfirm();
    }
    if (key === "arrowleft" || key === "arrowright") {
      event.preventDefault();
      handleSeek(
        stepFrameTime(
          currentMs.value,
          key === "arrowleft" ? -1 : 1,
          episode.value.durationMs,
          episode.value.fps,
        ),
      );
    }
  }
  /** 页面主题沿用平台主题 Store，不创建业务持久化或另一套主题配置。 */
  function handleTheme(): void {
    theme.setThemeMode(theme.isDark ? "light" : "dark");
  }
  /** 对象编辑完成返回片段，不改变视频当前位置。 */
  function handleBack(): void {
    handleInspectorView("segment");
    tab.value = "annotations";
  }
  /** 时间单位切换只影响显示，不产生草稿修改。 */
  function handleUnit(value: "seconds" | "frames"): void {
    draft.endGroup();
    unit.value = value;
  }
  onBeforeRouteLeave(protectDraft);
  onBeforeRouteUpdate(protectDraft);
  onMounted(() => {
    window.addEventListener("beforeunload", handleBeforeUnload);
    window.addEventListener("keydown", handleKeyboard);
  });
  onBeforeUnmount(() => {
    requestId++;
    templateRequestId++;
    window.removeEventListener("beforeunload", handleBeforeUnload);
    window.removeEventListener("keydown", handleKeyboard);
  });
  return {
    t,
    prefix,
    draft,
    context,
    isReviewMode,
    snapshot,
    dirty,
    locked,
    canUndo,
    canRedo,
    saveState,
    episode,
    template,
    currentAction,
    currentTargets,
    currentMs,
    actionId,
    targetId,
    activeCameraId,
    tab,
    view,
    unit,
    checked,
    issues,
    visibleIssues,
    showValidation,
    errorCount,
    warningCount,
    linkedObjects,
    frameCount,
    saveCaption,
    atStart,
    atEnd,
    loading,
    loadError,
    templateError,
    showGuide,
    showShortcuts,
    preview,
    aiAnalyzing,
    aiProgressText,
    ...objects,
    handleLoad,
    handleTemplateLoad,
    handleCameraChange,
    handleSeek,
    handleSelect,
    handleTab,
    handleUpdate,
    handleActionCategory,
    handleResolveIssue,
    handleEpisodeUpdate,
    handleAdd,
    handleTimelineUpdate,
    handleFillGap,
    handleAiPreCut,
    handleSnapGaps,
    handleBoundary,
    handleSplit,
    handleDelete,
    handleLocate,
    handleConfirm,
    handleSave,
    handleExport,
    handleInspectorView,
    handleCheck,
    handleSubmit,
    handleSample,
    handleTheme,
    handleBack,
    handleUnit,
    handleInvalidDraft,
  };
}
