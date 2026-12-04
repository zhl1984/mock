<script setup lang="ts">
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import {
  AimOutlined,
  BorderOutlined,
  DeleteOutlined,
} from "@ant-design/icons-vue";
import type {
  ActionSegment,
  EmbodiedCameraView,
  EmbodiedEpisode,
  QualityIssue,
  TargetObject,
  TargetKeyframe,
} from "@/api/embodied-annotation-workbench/types";
import type {
  AttributeValue,
  WorkbenchTemplate,
} from "@/api/embodied-annotation-workbench/template";
import {
  DEFAULT_OPEN_OBJECT_LEXICON,
  OPEN_FAIL_REASONS,
  OPEN_VOCAB_VERB_PRESETS,
} from "@/api/embodied-annotation-workbench/ai-segmentation";
import {
  actionLabelOptions,
  actorOptions,
  resultOptions,
} from "@/api/embodied-annotation-workbench/options";
import type { ActionQualityStatus } from "@/api/embodied-annotation-workbench/types";
import {
  frameIndex,
  frameTime,
  lastFrameIndex,
} from "@/views/embodied-annotation-workbench/time-utils";
import TemplateAttributes from "./TemplateAttributes.vue";
import EpisodeSemantics from "./EpisodeSemantics.vue";
import ObjectAnnotationRecord from "./ObjectAnnotationRecord.vue";
import CustomAttributesEditor from "./CustomAttributesEditor.vue";
import { getObjectRecordFrames } from "@/api/embodied-annotation-workbench/object-records";

const props = withDefaults(
  defineProps<{
    episode: EmbodiedEpisode;
    action?: ActionSegment;
    target?: TargetObject;
    template: WorkbenchTemplate | null;
    cameras?: EmbodiedCameraView[];
    activeCameraId?: string;
    view: "segment" | "target" | "sample";
    unit: "seconds" | "frames";
    currentMs: number;
    locked: boolean;
    reviewMode?: boolean;
    issues: QualityIssue[];
    showValidation?: boolean;
  }>(),
  {
    action: undefined,
    target: undefined,
    cameras: undefined,
    activeCameraId: undefined,
    showValidation: true,
  },
);
const emit = defineEmits<{
  action: [patch: Partial<ActionSegment>];
  episode: [patch: Partial<EmbodiedEpisode>];
  target: [patch: Partial<TargetObject>, targetId?: string];
  attribute: [
    scope: "target" | "global" | "segment",
    labelId: string,
    attributeId: string,
    value: AttributeValue,
    targetId?: string,
  ];
  invalidDraft: [id: string, invalid: boolean];
  category: [labelId: string, targetId?: string];
  actionCategory: [labelId: string];
  resolveIssue: [id: string];
  newObject: [labelId: string];
  associate: [sourceId: string, frame: number, destinationId: string];
  removeRecord: [targetId: string, frame?: number];
  inspectorView: [view: "segment" | "target"];
  selectTarget: [id: string];
  selectCamera: [cameraId: string];
  back: [];
  confirm: [];
  remove: [];
  boundary: [field: "startMs" | "endMs"];
  seek: [ms: number];
  loop: [];
}>();
const { t } = useI18n();
const prefix = "embodiedWorkbench.nextUi.inspector";
const showBoundaryHelp = ref(false);
const reviewOpen = ref(false);
const isEmbodied = computed(() => props.template?.editorKind === "embodied");
const isOpenVocabulary = computed(
  () =>
    props.episode.embodiedMode === "open-vocabulary" ||
    props.template?.embodiedMode === "open-vocabulary",
);
const activeCameraLabel = computed(() => {
  const list = props.cameras ?? props.episode.cameras ?? [];
  if (list.length <= 1) return "";
  const active = list.find((cam) => cam.id === props.activeCameraId) ?? list[0];
  return active ? active.label.replace(/\s*\([^)]*\)\s*$/, "") : "";
});
const verbPresets = OPEN_VOCAB_VERB_PRESETS;
const currentVerb = computed(() =>
  (props.action?.verb ?? props.action?.label ?? "").trim(),
);
const qualityOptions = computed(
  () =>
    [
      { value: "valid", label: t(`${prefix}.qualityValid`) },
      { value: "failed", label: t(`${prefix}.qualityFailed`) },
      { value: "skip", label: t(`${prefix}.qualitySkip`) },
    ] as const,
);
const failReasonOptions = computed(() =>
  OPEN_FAIL_REASONS.map((value) => ({ value })),
);
const lexiconOptions = computed(() => [
  ...new Set([
    ...(props.episode.objectLexicon ?? []),
    ...DEFAULT_OPEN_OBJECT_LEXICON,
    ...props.episode.targets.map((item) => item.name.trim()).filter(Boolean),
  ]),
]);
const actorSelectOptions = computed(() => options(actorOptions));
const actionLabel = computed(() =>
  props.template?.labels.find(
    (label) => label.scope === "segment" && label.id === props.action?.labelId,
  ),
);
const actionOptions = computed(
  () =>
    props.template?.labels
      .filter((label) => label.scope === "segment")
      .map((label) => ({ value: label.id, label: label.displayName })) ?? [],
);
/** 动作选择只传稳定ID，父层负责确认切换及答案初始化。 */
function handleActionCategory(value: unknown): void {
  if (
    !props.locked &&
    typeof value === "string" &&
    actionOptions.value.some((item) => item.value === value)
  )
    emit("actionCategory", value);
}
/** 当前动作属性仅更新当前片段，不写固定枚举字段。 */
function handleSegmentAttribute(
  attributeId: string,
  value: AttributeValue,
): void {
  if (!props.locked && actionLabel.value)
    emit("attribute", "segment", actionLabel.value.id, attributeId, value);
}
/** JSON临时输入按片段和属性独立登记。 */
function handleSegmentInvalidDraft(
  attributeId: string,
  invalid: boolean,
): void {
  emit(
    "invalidDraft",
    `segment:${props.action?.id}:${actionLabel.value?.id}:${attributeId}`,
    invalid,
  );
}
/** 历史人工问题可确认已处理，自动校验项不允许直接忽略。 */
function canResolveIssue(id: string): boolean {
  return !props.locked && !!props.action?.issues.some((item) => item.id === id);
}
/** 通知父层处理原始人工问题，保留其他问题和标注。 */
function handleResolveIssue(id: string): void {
  if (canResolveIssue(id)) emit("resolveIssue", id);
}
const frameMode = computed(() => props.unit === "frames");
// 对象页签在空白样本也展示模板标签，未建立片段时仅禁用新增和关联。
const empty = computed(() => props.view === "segment" && !props.action);
const title = computed(() =>
  props.view === "sample"
    ? t(`${prefix}.sampleTitle`)
    : props.view === "target"
      ? props.target?.name || t(`${prefix}.objects`)
      : (isOpenVocabulary.value
          ? props.action?.verb || props.action?.label
          : props.action?.label) || t(`${prefix}.unselectedAction`),
);
const scope = computed(() =>
  t(`${prefix}.scope.${props.view}`, {
    id:
      props.view === "sample"
        ? props.episode.id
        : props.view === "target"
          ? props.target?.trackId || props.action?.code || ""
          : props.action?.code || props.action?.id,
  }),
);
const confirmed = computed(
  () => props.action?.status === "已完成" || props.action?.status === "已保存",
);
const status = computed(() =>
  props.locked && !props.reviewMode
    ? t(`${prefix}.submitted`)
    : props.view !== "segment"
      ? t(`${prefix}.manual`)
      : t(`${prefix}.${confirmed.value ? "confirmed" : "pending"}`),
);
// Object identity follows the segment's order; invalid links remain a validation issue.
const linkedTargets = computed(() =>
  [...new Set(props.action?.targetIds ?? [])].flatMap((id) => {
    const target = props.episode.targets.find((item) => item.id === id);
    return target ? [target] : [];
  }),
);
const objectLabels = computed(
  () =>
    props.template?.labels.filter(
      (label) =>
        label.tool === "rectangle" &&
        (!isEmbodied.value || label.scope === "object"),
    ) ?? [],
);
// 一次绘框一条记录，旧引用没有段内关键帧时保留可修复的空记录。
const objectRecords = computed(() =>
  linkedTargets.value.flatMap<{
    key: string;
    target: TargetObject;
    keyframe?: TargetKeyframe;
  }>((target) => {
    const frames = props.action
      ? getObjectRecordFrames(props.action, target)
      : [];
    return frames.length
      ? frames.map((keyframe) => ({
          key: `${target.id}:${keyframe.frame}`,
          target,
          keyframe,
        }))
      : [{ key: `${target.id}:empty`, target, keyframe: undefined }];
  }),
);
const inspectorTab = computed(() =>
  reviewOpen.value ? "review" : props.view === "target" ? "target" : "segment",
);
/** 页签导航不修改标注；父层负责停止绘框和更新选中对象。 */
function handleInspectorView(value: string | number): void {
  reviewOpen.value = value === "review";
  if (value === "segment" || value === "target") emit("inspectorView", value);
}
/** 标签直接进入当前片段绘框，绘制完成前不创建空对象。 */
function handleNewObject(id: string): void {
  if (canDraw.value && objectLabels.value.some((label) => label.id === id))
    emit("newObject", id);
}
const canDraw = computed(() => !!props.action && !props.locked);
const scopedIssues = computed(() =>
  props.issues.filter((issue) => {
    if (issue.resolved) return false;
    if (props.view === "target")
      return issue.targetId === props.target?.id && !!props.target;
    if (props.view === "segment")
      return (
        // 人工确认待办仅在全局检查列表展示，不作为当前片段内容错误重复提示。
        issue.field !== "confirmed" &&
        issue.actionId === props.action?.id &&
        (!issue.targetId || issue.field === "targetIds") &&
        !!props.action
      );
    return !issue.actionId && !issue.targetId;
  }),
);
const timeFields = computed(() =>
  (["startMs", "endMs"] as const).map((field) => ({
    field,
    label: t(`${prefix}.${field}${frameMode.value ? "Frames" : "Seconds"}`),
    capture: t(`${prefix}.capture.${field}`),
    value: props.action
      ? frameMode.value
        ? frameIndex(
            props.action[field],
            props.episode.durationMs,
            props.episode.fps,
          )
        : props.action[field] / 1000
      : 0,
    update: (value: unknown) => handleTime(field, value),
  })),
);
const timeMax = computed(() =>
  frameMode.value
    ? lastFrameIndex(props.episode.durationMs, props.episode.fps)
    : props.episode.durationMs / 1000,
);
const mainFields = computed(() => [
  { key: "label" as const, options: options(actionLabelOptions) },
  { key: "actor" as const, options: options(actorOptions) },
]);
const results = computed(() => options(resultOptions));

/**
 * Translate presentation labels while keeping persisted business enum values unchanged.
 * The translated label is presentation-only; values must still match saved snapshots.
 */
function options(values: readonly string[]) {
  return values.map((value) => ({
    value,
    label: t(`${prefix}.options.${value}`),
  }));
}
/**
 * Bind built-in issue messages to their field without duplicating schema validation.
 * Only issues belonging to the current scope may decorate its built-in controls.
 */
function fieldError(field: string): string | undefined {
  return scopedIssues.value.find((issue) => issue.field === field)?.message;
}
/**
 * Unit switching is display-only; explicit frame edits alone snap to frame timestamps.
 * Seconds convert to milliseconds; frames use the shared source-frame clock.
 * Clearing or entering an invalid number leaves the saved boundary intact.
 */
function handleTime(field: "startMs" | "endMs", value: unknown): void {
  if (
    props.locked ||
    !props.action ||
    typeof value !== "number" ||
    !Number.isFinite(value)
  )
    return;
  if (
    value < 0 ||
    value > timeMax.value ||
    (frameMode.value && !Number.isInteger(value))
  )
    return;
  const ms = frameMode.value
    ? frameTime(value, props.episode.fps)
    : Math.round(value * 1000);
  // Preserve conflicting boundaries for the parent validator to explain; never move other segments.
  emit("action", { [field]: ms });
}
/**
 * Capture delegates to the parent so it uses the authoritative player time.
 * The request contains only the boundary field, avoiding a stale copied player time.
 */
function handleBoundary(field: "startMs" | "endMs"): void {
  if (!props.locked && props.action) emit("boundary", field);
}
/**
 * Only known action enum values may become patches.
 * Translated option labels never enter patches; the API retains its existing enums.
 */
function handleSelect(
  field: "label" | "actor" | "result",
  value: unknown,
): void {
  if (props.locked || !props.action || typeof value !== "string") return;
  const allowed = {
    label: actionLabelOptions,
    actor: actorOptions,
    result: resultOptions,
  };
  if (allowed[field].some((option) => option === value))
    emit("action", { [field]: value });
}
/**
 * Text changes remain controlled and leave historical fields untouched.
 * A description edit must not replace observable facts or events.
 */
function handleActionText(field: "description", value: string): void {
  if (!props.locked && props.action) emit("action", { [field]: value });
}
/** 开放词表原子动词同步兼容写入 label，便于左侧导航和时间轴直接展示。 */
function handleVerb(value: unknown): void {
  if (props.locked || !props.action || typeof value !== "string") return;
  emit("action", { verb: value, label: value.trim() });
}
/** 开放词表 Narration 同步兼容写入 description。 */
function handleNarration(value: string): void {
  if (!props.locked && props.action)
    emit("action", { narration: value, description: value });
}
/** 片段质量清洗结论切换；无效静止同步标记为已跳过，切换回有效/失败时清空冲突结果。 */
function handleQualityStatus(value: unknown): void {
  if (
    props.locked ||
    !props.action ||
    (value !== "valid" && value !== "failed" && value !== "skip")
  )
    return;
  const nextStatus: ActionQualityStatus = value;
  emit("action", {
    qualityStatus: nextStatus,
    ...(nextStatus === "skip" ? { status: "已跳过" } : { status: "编辑中" }),
    ...(nextStatus !== "failed" ? { failReason: "" } : {}),
  });
}
/** 记录动作失败原因，用于后续策略重抓样本检索与质检。 */
function handleFailReason(value: unknown): void {
  if (props.locked || !props.action || typeof value !== "string") return;
  emit("action", { failReason: value });
}
/** 更新当前操作片段的自由扩展自定义属性。 */
function handleSegmentCustomAttributes(
  value: Record<string, string> | undefined,
): void {
  if (!props.locked && props.action)
    emit("action", { customAttributes: value });
}
/** 共享整段表单沿用属性事件契约，父层负责修改样本。 */
function handleGlobalAttribute(
  scope: "global",
  labelId: string,
  attributeId: string,
  value: AttributeValue,
): void {
  if (!props.locked) emit("attribute", scope, labelId, attributeId, value);
}
/** 转发独立整段表单的JSON有效性，不丢失字段归属。 */
function handleGlobalInvalidDraft(id: string, invalid: boolean): void {
  emit("invalidDraft", id, invalid);
}
/** 转发旧模板整段字段的样本级修改。 */
function handleGlobalEpisode(patch: Partial<EmbodiedEpisode>): void {
  if (!props.locked) emit("episode", patch);
}
/** 每条记录显式绑定对象ID，控件修改不依赖外层选中项。 */
function handleRecordTarget(patch: Partial<TargetObject>, id: string): void {
  if (!props.locked) emit("target", patch, id);
}
/** 对象标签仍由父层确认更改，共享身份不复制属性。 */
function handleRecordCategory(labelId: string, id: string): void {
  if (!props.locked) emit("category", labelId, id);
}
/** 转发对象属性的完整作用域，避免编辑第二条时修改第一条。 */
function handleRecordAttribute(
  scope: "target",
  labelId: string,
  attributeId: string,
  value: AttributeValue,
  id: string,
): void {
  if (!props.locked) emit("attribute", scope, labelId, attributeId, value, id);
}
/** 单条绘框关联由父层处理，不能在展示层合并全局对象。 */
function handleRecordAssociate(
  sourceId: string,
  frame: number,
  destinationId: string,
): void {
  if (!props.locked) emit("associate", sourceId, frame, destinationId);
}
/** 删除单条记录，旧版无绘框引用使用相同移除入口修复。 */
function handleRecordRemove(id: string, frame?: number): void {
  if (!props.locked) emit("removeRecord", id, frame);
}
/** 记录选中只导航，不向标注快照写入UI状态。 */
function handleRecordSelect(id: string): void {
  emit("selectTarget", id);
}
/**
 * Recorded keyframes seek to their exact millisecond timestamp.
 * Preserve recorded millisecond precision even when captions currently show frame indices.
 */
function handleSeek(ms: number): void {
  emit("seek", ms);
}
/**
 * Return changes selection only, including when the draft is locked.
 * The parent restores the owning segment; no local model or selection is mutated.
 */
function handleBack(): void {
  emit("back");
}
/**
 * Confirmation and persistence remain separate parent actions.
 * The parent validates the current segment and advances; it does not imply a saved snapshot.
 */
function handleConfirm(): void {
  if (!props.locked && props.action) emit("confirm");
}
/**
 * Parent handles deletion confirmation for an entire segment.
 * The inspector supplies no destructive mutation and keeps shared object cleanup outside it.
 */
function handleRemove(): void {
  if (!props.locked && props.action) emit("remove");
}
</script>

<template>
  <aside class="workbench-inspector flex-column font-sm">
    <header class="wi-header flex-column gap-8 pd-x-20 pd-t-8">
      <a-tabs
        v-if="view !== 'sample'"
        class="wi-tabs"
        :active-key="inspectorTab"
        @change="handleInspectorView"
      >
        <a-tab-pane key="segment" :tab="t(`${prefix}.segmentTab`)" />
        <a-tab-pane key="target" :tab="t(`${prefix}.objects`)" />
        <a-tab-pane
          v-if="reviewMode"
          key="review"
          :tab="t('embodiedWorkbench.nextUi.review.tab')"
        />
      </a-tabs>
      <div v-if="!reviewOpen && view !== 'target'" class="flex-between gap-12">
        <div class="wi-heading flex-1 items-center flex-wrap gap-8">
          <h2 class="wi-title font-md m-0">{{ title }}</h2>
          <span v-if="view === 'sample'" class="wi-muted font-xs">{{
            scope
          }}</span>
          <a-tag
            :color="locked || confirmed ? 'success' : 'warning'"
            class="m-0 font-xs"
            >{{ status }}</a-tag
          >
          <a-tag
            v-if="
              isOpenVocabulary && view === 'segment' && action?.source === 'ai'
            "
            color="processing"
            class="m-0 font-xs"
            >{{ t("embodiedWorkbench.nextUi.aiBadge") }}</a-tag
          >
          <a-tag
            v-if="
              isOpenVocabulary &&
              view === 'segment' &&
              action?.qualityStatus === 'failed'
            "
            color="error"
            class="m-0 font-xs"
            >{{ t("embodiedWorkbench.nextUi.failedBadge") }}</a-tag
          >
        </div>
        <a-tooltip
          v-if="!reviewMode && view === 'segment' && action"
          :title="t(`${prefix}.removeAction`)"
        >
          <a-button
            class="wi-delete"
            type="text"
            danger
            :disabled="locked"
            :aria-label="t(`${prefix}.removeAction`)"
            @click="handleRemove"
          >
            <template #icon><DeleteOutlined /></template>
          </a-button>
        </a-tooltip>
      </div>
    </header>
    <div v-if="reviewOpen" class="wi-body flex-1 pd-20">
      <slot name="review" />
    </div>
    <div v-else class="wi-body flex-1 pd-x-20 pd-t-16 pd-b-20">
      <a-empty v-if="empty" :description="t(`${prefix}.empty`)" />
      <template v-else>
        <a-alert
          v-for="issue in scopedIssues"
          :key="issue.id"
          class="m-b-12"
          :type="issue.level"
          :message="issue.message"
          show-icon
          ><template v-if="canResolveIssue(issue.id)" #action
            ><a-button size="small" @click="handleResolveIssue(issue.id)">{{
              t(`${prefix}.resolveIssue`)
            }}</a-button></template
          ></a-alert
        >
        <EpisodeSemantics
          v-if="view === 'sample'"
          :episode="episode"
          :template="template"
          :locked="locked"
          :issues="scopedIssues"
          :show-validation="showValidation"
          @attribute="handleGlobalAttribute"
          @episode="handleGlobalEpisode"
          @invalid-draft="handleGlobalInvalidDraft"
        />
        <template v-if="view === 'target'">
          <section class="m-b-20">
            <div class="flex-between gap-8 m-b-12">
              <h3 class="font-base m-0">
                {{ t(`${prefix}.objectLabels`) }}
              </h3>
              <a-tag
                v-if="activeCameraLabel"
                color="processing"
                class="m-0 font-xs"
                >{{
                  t(`${prefix}.activeCameraCanvas`, {
                    label: activeCameraLabel,
                  })
                }}</a-tag
              >
            </div>
            <div class="wi-label-options">
              <a-button
                v-for="label in objectLabels"
                :key="label.id"
                class="wi-label-option"
                :disabled="!canDraw"
                @click="handleNewObject(label.id)"
              >
                <template #icon
                  ><BorderOutlined :style="{ color: label.color }"
                /></template>
                {{ label.displayName }}
              </a-button>
            </div>
            <p v-if="!objectLabels.length" class="wi-muted m-b-0 font-xs">
              {{ t(`${prefix}.selectCategoryHint`) }}
            </p>
          </section>
          <div class="m-b-16" data-field="targetIds">
            <div class="flex-between gap-8 m-b-6">
              <strong class="font-base"
                >{{ t(`${prefix}.annotationResults`) }}
                <span class="wi-muted font-xs">{{
                  t(`${prefix}.objectCount`, {
                    count: objectRecords.length,
                  })
                }}</span></strong
              >
            </div>
            <ObjectAnnotationRecord
              v-for="record in objectRecords"
              :key="record.key"
              :target="record.target"
              :keyframe="record.keyframe"
              :targets="episode.targets"
              :template="template"
              :cameras="cameras ?? episode.cameras"
              :active-camera-id="activeCameraId"
              :lexicon="lexiconOptions"
              :locked="locked"
              :issues="issues"
              :show-validation="showValidation"
              @target="handleRecordTarget"
              @category="handleRecordCategory"
              @attribute="handleRecordAttribute"
              @invalid-draft="handleGlobalInvalidDraft"
              @associate="handleRecordAssociate"
              @remove="handleRecordRemove"
              @select="handleRecordSelect"
              @select-camera="emit('selectCamera', $event)"
              @seek="handleSeek"
            />
            <p
              v-if="!objectRecords.length"
              class="wi-empty wi-muted pd-12 m-0 m-b-6 font-xs"
            >
              {{ t(`${prefix}.noObjects`) }}
            </p>
          </div>
        </template>
        <a-form v-if="view !== 'sample'" layout="vertical" class="wi-form">
          <template v-if="view === 'segment' && action">
            <section class="m-b-8">
              <div class="flex-between gap-8 m-b-16">
                <h3 class="font-base m-0">{{ t(`${prefix}.range`) }}</h3>
                <a-tooltip :title="t(`${prefix}.boundaryHelp`)"
                  ><a-button
                    type="link"
                    size="small"
                    @click="showBoundaryHelp = true"
                    >{{ t(`${prefix}.howToSplit`) }}</a-button
                  ></a-tooltip
                >
              </div>
              <div class="wi-time-grid gap-12">
                <a-form-item
                  v-for="field in timeFields"
                  :key="field.field"
                  :label="field.label"
                  :data-field="field.field"
                  :help="fieldError(field.field)"
                  :validate-status="
                    fieldError(field.field) ? 'error' : undefined
                  "
                >
                  <div class="items-center gap-6">
                    <a-input-number
                      :disabled="locked"
                      :value="field.value"
                      :min="0"
                      :max="timeMax"
                      :step="frameMode ? 1 : 0.001"
                      :precision="frameMode ? 0 : 3"
                      :aria-label="field.label"
                      class="flex-1"
                      @update:value="field.update"
                    /><a-tooltip :title="field.capture"
                      ><a-button
                        :disabled="locked"
                        :aria-label="field.capture"
                        @click="handleBoundary(field.field)"
                        ><template #icon><AimOutlined /></template></a-button
                    ></a-tooltip>
                  </div>
                </a-form-item>
              </div>
            </section>
            <section>
              <div class="flex-between gap-8 m-b-16">
                <h3 class="font-base m-0">{{ t(`${prefix}.content`) }}</h3>
              </div>
              <template v-if="isOpenVocabulary">
                <a-form-item
                  :label="t(`${prefix}.verb`)"
                  required
                  data-field="verb"
                  :help="fieldError('verb')"
                  :validate-status="fieldError('verb') ? 'error' : undefined"
                >
                  <div class="wi-verb-presets m-b-8">
                    <a-button
                      v-for="preset in verbPresets"
                      :key="preset"
                      size="small"
                      :type="currentVerb === preset ? 'primary' : 'default'"
                      :ghost="currentVerb === preset"
                      :disabled="locked"
                      :aria-pressed="currentVerb === preset"
                      @click="handleVerb(preset)"
                    >
                      {{ preset }}
                    </a-button>
                  </div>
                  <a-input
                    :value="action.verb ?? action.label"
                    :disabled="locked"
                    :placeholder="t(`${prefix}.verbPlaceholder`)"
                    :aria-label="t(`${prefix}.verb`)"
                    @update:value="handleVerb"
                  />
                </a-form-item>
                <a-form-item
                  :label="t(`${prefix}.narration`)"
                  required
                  data-field="narration"
                  :help="fieldError('narration')"
                  :validate-status="
                    fieldError('narration') ? 'error' : undefined
                  "
                >
                  <a-textarea
                    :disabled="locked"
                    :value="action.narration ?? action.description"
                    :auto-size="true"
                    class="app-description-textarea"
                    :placeholder="t(`${prefix}.narrationPlaceholder`)"
                    :aria-label="t(`${prefix}.narration`)"
                    @update:value="handleNarration"
                  />
                </a-form-item>
                <a-form-item :label="t(`${prefix}.qualityStatus`)">
                  <div class="wi-quality-grid gap-8">
                    <a-button
                      v-for="item in qualityOptions"
                      :key="item.value"
                      :type="
                        (action.qualityStatus ?? 'valid') === item.value
                          ? 'primary'
                          : 'default'
                      "
                      :ghost="(action.qualityStatus ?? 'valid') === item.value"
                      :disabled="locked"
                      :aria-pressed="
                        (action.qualityStatus ?? 'valid') === item.value
                      "
                      @click="handleQualityStatus(item.value)"
                    >
                      {{ item.label }}
                    </a-button>
                  </div>
                </a-form-item>
                <a-form-item
                  v-if="action.qualityStatus === 'failed'"
                  :label="t(`${prefix}.failReason`)"
                  required
                  data-field="failReason"
                  :help="fieldError('failReason')"
                  :validate-status="
                    fieldError('failReason') ? 'error' : undefined
                  "
                >
                  <a-auto-complete
                    :value="action.failReason ?? ''"
                    :options="failReasonOptions"
                    :disabled="locked"
                    :placeholder="t(`${prefix}.failReasonPlaceholder`)"
                    :aria-label="t(`${prefix}.failReason`)"
                    @update:value="handleFailReason"
                  />
                </a-form-item>
                <a-form-item :label="t(`${prefix}.actor`)">
                  <a-select
                    :disabled="locked"
                    :value="action.actor"
                    :options="actorSelectOptions"
                    :aria-label="t(`${prefix}.actor`)"
                    @change="handleSelect('actor', $event)"
                  />
                </a-form-item>
              </template>
              <template v-else-if="isEmbodied">
                <a-form-item
                  :label="t(`${prefix}.label`)"
                  required
                  data-field="labelId"
                  :help="fieldError('labelId')"
                >
                  <a-select
                    :value="action.labelId"
                    :options="actionOptions"
                    :disabled="locked"
                    :aria-label="t(`${prefix}.label`)"
                    :placeholder="t(`${prefix}.selectAction`)"
                    @change="handleActionCategory"
                  />
                </a-form-item>
                <TemplateAttributes
                  v-if="actionLabel"
                  :key="action.id + ':' + actionLabel.id"
                  class="m-b-16"
                  :label="actionLabel"
                  :values="action.attributes"
                  :locked="locked"
                  :issues="scopedIssues"
                  :show-validation="showValidation"
                  @update="handleSegmentAttribute"
                  @invalid-draft="handleSegmentInvalidDraft"
                />
              </template>
              <template v-else>
                <a-form-item
                  v-for="field in mainFields"
                  :key="field.key"
                  :label="t(`${prefix}.${field.key}`)"
                  :data-field="field.key"
                  required
                  :help="fieldError(field.key)"
                  :validate-status="fieldError(field.key) ? 'error' : undefined"
                  ><a-select
                    :disabled="locked"
                    :value="action[field.key]"
                    :options="field.options"
                    :placeholder="t(`${prefix}.selectAction`)"
                    :aria-label="t(`${prefix}.${field.key}`)"
                    @change="handleSelect(field.key, $event)"
                /></a-form-item>
              </template>
              <template v-if="!isEmbodied && !isOpenVocabulary">
                <a-form-item
                  :label="t(`${prefix}.result`)"
                  data-field="result"
                  required
                  :help="fieldError('result')"
                  ><a-select
                    :disabled="locked"
                    :value="action.result"
                    :options="results"
                    :aria-label="t(`${prefix}.result`)"
                    @change="handleSelect('result', $event)"
                /></a-form-item>
                <a-form-item
                  :label="t(`${prefix}.description`)"
                  data-field="description"
                  required
                  :help="fieldError('description')"
                  :validate-status="
                    fieldError('description') ? 'error' : undefined
                  "
                  ><a-textarea
                    :disabled="locked"
                    :value="action.description"
                    :auto-size="true"
                    class="app-description-textarea"
                    :aria-label="t(`${prefix}.description`)"
                    @update:value="handleActionText('description', $event)"
                /></a-form-item>
              </template>
              <CustomAttributesEditor
                class="m-t-8 m-b-12"
                scope="segment"
                :model-value="action.customAttributes"
                :locked="locked"
                @update:model-value="handleSegmentCustomAttributes"
              />
            </section>
          </template>
        </a-form>
      </template>
    </div>
    <footer
      v-if="!reviewMode && !empty && view !== 'target'"
      class="wi-footer pd-20 flex-column gap-8"
    >
      <template v-if="view === 'segment'"
        ><a-button
          type="primary"
          block
          :disabled="locked"
          @click="handleConfirm"
          >{{
            t(
              `${prefix}.${locked ? "submitted" : confirmed ? "confirmNext" : "confirm"}`,
            )
          }}</a-button
        >
      </template>
      <a-button v-else type="primary" block @click="handleBack">{{
        t(`${prefix}.continue`)
      }}</a-button>
    </footer>
    <a-modal
      v-model:open="showBoundaryHelp"
      :title="t(`${prefix}.howToSplit`)"
      :footer="null"
      centered
      ><p>{{ t(`${prefix}.boundaryHelp`) }}</p></a-modal
    >
  </aside>
</template>

<style scoped>
.workbench-inspector {
  height: 100%;
  min-height: 0;
  min-width: 0;
  color: var(--dm-text);
  background: var(--dm-bg-container);
}
.wi-title,
.wi-muted {
  overflow-wrap: anywhere;
}
.wi-heading {
  min-width: 0;
}
.wi-title {
  font-weight: 600;
}
.wi-muted {
  color: var(--dm-text-3);
}
.wi-body {
  overflow-y: auto;
}
/* 页签只控制右侧编辑区，内容由既有标注视图呈现。 */
.wi-tabs :deep(.ant-tabs-nav) {
  margin-bottom: 0;
}
.wi-tabs :deep(.ant-tabs-tab) {
  font-size: 0.16rem;
}
.wi-tabs :deep(.ant-tabs-content-holder) {
  display: none;
}
.wi-label-options {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.wi-label-option.ant-btn {
  height: auto;
  min-height: 32px;
  white-space: normal;
}
.wi-time-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
.wi-verb-presets {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.wi-quality-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
}
.wi-object,
.wi-empty {
  border: 1px solid var(--dm-border);
  border-radius: 8px;
}
.wi-delete {
  width: 32px;
  height: 32px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.wi-footer {
  border-top: 1px solid var(--dm-border);
}
.wi-form :deep(.ant-form-item) {
  margin-bottom: 16px;
}
.wi-form :deep(.ant-form-item-label) {
  padding-bottom: 6px;
}
.wi-form :deep(.ant-form-item-label > label) {
  font-weight: 600;
}
.wi-form :deep(.ant-select) {
  width: 100%;
}
</style>
