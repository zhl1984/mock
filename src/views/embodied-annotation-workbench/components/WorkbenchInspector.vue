<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import {
  AimOutlined,
  DeleteOutlined,
  LeftOutlined,
  PlusOutlined,
  ReloadOutlined,
} from "@ant-design/icons-vue";
import type {
  ActionSegment,
  EmbodiedEpisode,
  QualityIssue,
  TargetObject,
} from "@/api/embodied-annotation-workbench/types";
import type {
  AttributeValue,
  WorkbenchTemplate,
} from "@/api/embodied-annotation-workbench/template";
import {
  actionLabelOptions,
  actorOptions,
  resultOptions,
  visibilityOptions,
} from "@/api/embodied-annotation-workbench/options";
import {
  frameIndex,
  frameTime,
  lastFrameIndex,
} from "@/views/embodied-annotation-workbench/time-utils";
import TemplateAttributes from "./TemplateAttributes.vue";

const props = defineProps<{
  episode: EmbodiedEpisode;
  action?: ActionSegment;
  target?: TargetObject;
  template: WorkbenchTemplate | null;
  view: "segment" | "target" | "sample";
  unit: "seconds" | "frames";
  currentMs: number;
  locked: boolean;
  issues: QualityIssue[];
}>();
const emit = defineEmits<{
  action: [patch: Partial<ActionSegment>];
  episode: [patch: Partial<EmbodiedEpisode>];
  target: [patch: Partial<TargetObject>];
  attribute: [
    scope: "target" | "global",
    labelId: string,
    attributeId: string,
    value: AttributeValue,
  ];
  invalidDraft: [id: string, invalid: boolean];
  category: [labelId: string];
  addObject: [];
  selectTarget: [id: string];
  unlinkTarget: [id: string];
  drawTarget: [id: string];
  back: [];
  confirm: [];
  remove: [];
  boundary: [field: "startMs" | "endMs"];
  seek: [ms: number];
  loop: [];
}>();
const { t } = useI18n();
const prefix = "embodiedWorkbench.nextUi.inspector";
const frameMode = computed(() => props.unit === "frames");
const empty = computed(() =>
  props.view === "segment"
    ? !props.action
    : props.view === "target" && !props.target,
);
const title = computed(() =>
  props.view === "sample"
    ? t(`${prefix}.sampleTitle`)
    : props.view === "target"
      ? props.target?.name || t(`${prefix}.unnamedTarget`)
      : props.action?.label || t(`${prefix}.unselectedAction`),
);
const scope = computed(() =>
  t(`${prefix}.scope.${props.view}`, {
    id:
      props.view === "sample"
        ? props.episode.id
        : props.view === "target"
          ? props.target?.trackId
          : props.action?.code || props.action?.id,
  }),
);
const confirmed = computed(
  () => props.action?.status === "已完成" || props.action?.status === "已保存",
);
const status = computed(() =>
  props.locked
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
const targetLabel = computed(() =>
  props.template?.labels.find((label) => label.id === props.target?.labelId),
);
const categoryOptions = computed(
  () =>
    props.template?.labels
      .filter((label) => label.tool === "rectangle")
      .map((label) => ({ value: label.id, label: label.displayName })) ?? [],
);
const references = computed(
  () =>
    props.episode.actions
      .filter(
        (action) => props.target && action.targetIds.includes(props.target.id),
      )
      .map((action) => action.code || action.id)
      .join(t(`${prefix}.separator`)) || t(`${prefix}.noReferences`),
);
// Frames are explicitly recorded and scoped to the selected action, never interpolated.
const keyframes = computed(
  () =>
    props.target?.keyframes
      .filter(
        (frame) =>
          props.action &&
          frame.timeMs >= props.action.startMs &&
          frame.timeMs <= props.action.endMs,
      )
      .slice()
      .sort((a, b) => a.timeMs - b.timeMs)
      .map((frame) => ({ ...frame, caption: timeCaption(frame.timeMs) })) ?? [],
);
const currentFrameExists = computed(() =>
  props.target?.keyframes.some(
    (frame) =>
      frameIndex(frame.timeMs, props.episode.durationMs, props.episode.fps) ===
      frameIndex(props.currentMs, props.episode.durationMs, props.episode.fps),
  ),
);
const canDraw = computed(
  () =>
    !!props.action &&
    props.currentMs >= props.action.startMs &&
    props.currentMs <= props.action.endMs &&
    !props.locked,
);
const scopedIssues = computed(() =>
  props.issues.filter((issue) => {
    if (issue.resolved) return false;
    if (props.view === "target")
      return issue.targetId === props.target?.id && !!props.target;
    if (props.view === "segment")
      return (
        issue.actionId === props.action?.id &&
        (!issue.targetId || issue.field === "targetIds") &&
        !!props.action
      );
    return !issue.actionId && !issue.targetId;
  }),
);
const globalLabels = computed(
  () =>
    props.template?.globalLabels.map((label) => ({
      label,
      fieldPrefix: `globalAttributes.${label.id}.`,
      values: props.episode.globalAttributes?.[label.id],
      update: (attributeId: string, value: AttributeValue) =>
        handleGlobalAttribute(label.id, attributeId, value),
      invalidDraft: (attributeId: string, invalid: boolean) =>
        handleInvalidDraft("global", label.id, attributeId, invalid),
      // Global issues carry the label ID because attribute IDs can repeat across labels.
      issues: scopedIssues.value
        .filter(
          (issue) =>
            issue.field?.startsWith(`globalAttributes.${label.id}.`) ||
            issue.field?.startsWith(`global:${label.id}:`),
        )
        .map((issue) => ({
          ...issue,
          field: issue.field?.startsWith(`global:${label.id}:`)
            ? issue.field.slice(`global:${label.id}:`.length)
            : issue.field?.slice(`globalAttributes.${label.id}.`.length),
        })),
    })) ?? [],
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
const durationCaption = computed(() =>
  t(`${prefix}.duration`, {
    seconds: (
      (props.action ? props.action.endMs - props.action.startMs : 0) / 1000
    ).toFixed(3),
  }),
);
const mainFields = computed(() => [
  { key: "label" as const, options: options(actionLabelOptions) },
  { key: "actor" as const, options: options(actorOptions) },
]);
const results = computed(() => options(resultOptions));
const visibility = computed(() => options(visibilityOptions));
const outcomes = computed(() => options(["已完成", "未完成", "无法判断"]));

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
 * Format a recorded timestamp with the same zero-based frame convention as the timeline.
 * Display uses the selected unit without replacing recorded keyframe timestamps.
 */
function timeCaption(ms: number): string {
  return frameMode.value
    ? t(`${prefix}.frame`, {
        frame: frameIndex(ms, props.episode.durationMs, props.episode.fps),
      })
    : t(`${prefix}.seconds`, { seconds: (ms / 1000).toFixed(3) });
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
  field: "label" | "actor" | "result" | "visibility",
  value: unknown,
): void {
  if (props.locked || !props.action || typeof value !== "string") return;
  const allowed = {
    label: actionLabelOptions,
    actor: actorOptions,
    result: resultOptions,
    visibility: visibilityOptions,
  };
  if (allowed[field].some((option) => option === value))
    emit("action", { [field]: value });
}
/**
 * Text changes remain controlled and leave historical fields untouched.
 * A description edit must not replace legacy observable facts, inference or events.
 */
function handleActionText(
  field: "description" | "inference",
  value: string,
): void {
  if (!props.locked && props.action) emit("action", { [field]: value });
}
/**
 * Human confidence accepts finite percentages only.
 * Missing or out-of-range percentages are not silently converted into valid answers.
 */
function handleConfidence(value: unknown): void {
  if (
    !props.locked &&
    props.action &&
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= 100
  )
    emit("action", { confidence: value });
}
/**
 * Sample text is shared once by all action segments.
 * The same task context is inherited by every segment; no per-action copy is created.
 */
function handleEpisodeText(
  field: "taskDescription" | "taskNote",
  value: string,
): void {
  if (!props.locked) emit("episode", { [field]: value });
}
/**
 * The optional legacy outcome remains unset until the user explicitly selects it.
 * Legacy episodes can omit taskOutcome, so rendering must not choose the first option.
 */
function handleOutcome(value: unknown): void {
  if (
    !props.locked &&
    (value === "已完成" || value === "未完成" || value === "无法判断")
  )
    emit("episode", { taskOutcome: value });
}
/**
 * Object names belong to the stable object, not a copy in the current segment.
 * All referencing segments see the parent update; this editor creates no private copy.
 */
function handleName(value: string): void {
  if (!props.locked && props.target) emit("target", { name: value });
}
/**
 * Request category confirmation; the parent alone clears old attributes after approval.
 * Until confirmation, the current category and its attribute values remain unchanged.
 * The category event deliberately carries no replacement attributes or target patch.
 */
function handleCategory(value: unknown): void {
  if (
    !props.locked &&
    props.target &&
    typeof value === "string" &&
    value !== props.target.labelId &&
    categoryOptions.value.some((option) => option.value === value)
  )
    emit("category", value);
}
/**
 * Forward typed object values with the active template label ID.
 * The parent receives the label scope and applies a single field to the selected target.
 */
function handleTargetAttribute(
  attributeId: string,
  value: AttributeValue,
): void {
  if (!props.locked && targetLabel.value)
    emit("attribute", "target", targetLabel.value.id, attributeId, value);
}
/** Scope raw JSON drafts so duplicate attribute IDs remain independently blockable. */
function handleInvalidDraft(
  scope: "target" | "global",
  labelId: string,
  attributeId: string,
  invalid: boolean,
): void {
  const owner =
    scope === "target"
      ? `target:${props.target?.id}:${labelId}`
      : `global:${labelId}`;
  emit("invalidDraft", `${owner}:${attributeId}`, invalid);
}
/** Forward object JSON validity with the selected template label in its key. */
function handleTargetInvalidDraft(attributeId: string, invalid: boolean): void {
  if (targetLabel.value)
    handleInvalidDraft("target", targetLabel.value.id, attributeId, invalid);
}
/**
 * Forward global values independently of whichever object is selected.
 * Global label IDs identify sample-wide answers and must not be replaced by target IDs.
 */
function handleGlobalAttribute(
  labelId: string,
  attributeId: string,
  value: AttributeValue,
): void {
  if (
    !props.locked &&
    props.template?.globalLabels.some((label) => label.id === labelId)
  )
    emit("attribute", "global", labelId, attributeId, value);
}
/**
 * Creation is owned by the parent picker and drawing workflow.
 * This panel neither creates identities nor chooses a label before the parent picker.
 */
function handleAddObject(): void {
  if (!props.locked && props.action) emit("addObject");
}
/**
 * Selection remains available when submitted annotations are read-only.
 * Navigation is independent of the mutation lock and does not create undo history.
 */
function handleSelectTarget(id: string): void {
  emit("selectTarget", id);
}
/**
 * Unlink removes only the current segment's reference, leaving the shared object intact.
 * Keyframes and references in other segments are preserved by the parent workflow.
 */
function handleUnlink(id: string): void {
  if (!props.locked && props.action) emit("unlinkTarget", id);
}
/**
 * Drawing outside the current action is disabled to avoid invisible scoped keyframes.
 * The parent owns canvas mode and current-frame replacement; this is only a request.
 */
function handleDraw(id: string): void {
  if (canDraw.value) emit("drawTarget", id);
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
/**
 * Preview looping does not mutate annotations.
 * Preview remains available after submission because it does not write draft data.
 */
function handleLoop(): void {
  if (props.action) emit("loop");
}
</script>

<template>
  <aside class="workbench-inspector flex-column font-base">
    <header class="wi-header flex-between gap-12 pd-20">
      <div class="flex-1">
        <div class="wi-muted font-xs">{{ scope }}</div>
        <h2 class="wi-title font-md m-0 m-t-6">{{ title }}</h2>
      </div>
      <a-tag :color="locked || confirmed ? 'success' : 'warning'" class="m-0">{{
        status
      }}</a-tag>
      <a-tooltip
        v-if="view === 'segment' && action"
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
    </header>
    <div class="wi-body flex-1 pd-20">
      <a-empty v-if="empty" :description="t(`${prefix}.empty`)" />
      <template v-else>
        <a-alert
          v-for="issue in scopedIssues"
          :key="issue.id"
          class="m-b-12"
          :type="issue.level"
          :message="issue.message"
          show-icon
        />
        <a-form layout="vertical" class="wi-form">
          <template v-if="view === 'segment' && action">
            <p class="wi-muted m-0 m-b-20">
              {{ t(`${prefix}.segmentCaption`) }}
            </p>
            <section class="wi-section m-b-20 pd-b-20">
              <div class="flex-between gap-8 m-b-16">
                <h3 class="font-md m-0">{{ t(`${prefix}.range`) }}</h3>
                <a-tooltip :title="t(`${prefix}.boundaryHelp`)"
                  ><a-button type="link" size="small">{{
                    t(`${prefix}.howToSplit`)
                  }}</a-button></a-tooltip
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
              <div class="flex-between flex-wrap gap-6 wi-muted font-xs">
                <span>{{ durationCaption }}</span
                ><a-button type="link" size="small" @click="handleLoop"
                  ><template #icon><ReloadOutlined /></template
                  >{{ t(`${prefix}.loop`) }}</a-button
                >
              </div>
            </section>
            <section class="wi-section m-b-20 pd-b-20">
              <div class="flex-between gap-8 m-b-16">
                <h3 class="font-md m-0">{{ t(`${prefix}.content`) }}</h3>
                <span class="wi-muted font-xs">{{
                  t(`${prefix}.segmentProperties`)
                }}</span>
              </div>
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
              <div class="m-b-16" data-field="targetIds">
                <div class="flex-between gap-8 m-b-6">
                  <strong
                    >{{ t(`${prefix}.objects`) }}
                    <span class="wi-muted font-xs">{{
                      t(`${prefix}.objectCount`, {
                        count: linkedTargets.length,
                      })
                    }}</span></strong
                  ><a-button
                    type="link"
                    size="small"
                    :disabled="locked || !template"
                    @click="handleAddObject"
                    ><template #icon><PlusOutlined /></template
                    >{{ t(`${prefix}.addObject`) }}</a-button
                  >
                </div>
                <div
                  v-for="object in linkedTargets"
                  :key="object.id"
                  class="wi-object m-b-8"
                >
                  <a-button
                    type="text"
                    class="wi-object-main w-full"
                    :title="object.name"
                    @click="handleSelectTarget(object.id)"
                    ><span class="wi-object-identity flex-1"
                      ><strong>{{ object.name }}</strong
                      ><small class="wi-muted font-xs"
                        >{{ object.trackId }} ·
                        {{ object.category || t(`${prefix}.noLabel`) }}</small
                      ></span
                    ><span class="wi-muted">{{
                      t(`${prefix}.editObject`)
                    }}</span></a-button
                  >
                  <div class="flex-between flex-wrap gap-4 pd-x-8 pd-b-4">
                    <a-button
                      type="link"
                      size="small"
                      :disabled="!canDraw"
                      @click="handleDraw(object.id)"
                      >{{ t(`${prefix}.drawFrame`) }}</a-button
                    ><a-button
                      type="link"
                      size="small"
                      danger
                      :disabled="locked"
                      @click="handleUnlink(object.id)"
                      >{{ t(`${prefix}.unlink`) }}</a-button
                    >
                  </div>
                </div>
                <p
                  v-if="!linkedTargets.length"
                  class="wi-empty wi-muted pd-12 m-0 m-b-6"
                >
                  {{ t(`${prefix}.noObjects`) }}
                </p>
                <small class="wi-muted font-xs">{{
                  t(`${prefix}.identityHint`)
                }}</small>
              </div>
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
              <div class="wi-rule pd-12 m-b-16 font-xs">
                <strong>{{ t(`${prefix}.currentRule`) }}</strong>
                {{ t(`${prefix}.rule`) }}
              </div>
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
                /><small class="wi-muted font-xs">{{
                  t(`${prefix}.descriptionHint`)
                }}</small></a-form-item
              >
            </section>
            <details class="wi-disclosure">
              <summary>{{ t(`${prefix}.supplement`) }}</summary>
              <div class="m-t-16">
                <a-form-item :label="t(`${prefix}.visibility`)"
                  ><a-select
                    :disabled="locked"
                    :value="action.visibility"
                    :options="visibility"
                    :aria-label="t(`${prefix}.visibility`)"
                    @change="handleSelect('visibility', $event)"
                /></a-form-item>
                <a-form-item
                  :label="t(`${prefix}.confidence`)"
                  data-field="confidence"
                  ><a-input-number
                    :disabled="locked"
                    :value="action.confidence"
                    :min="0"
                    :max="100"
                    class="w-full"
                    :aria-label="t(`${prefix}.confidence`)"
                    @update:value="handleConfidence"
                  /><small class="wi-muted font-xs">{{
                    t(`${prefix}.confidenceHint`)
                  }}</small></a-form-item
                >
                <a-form-item :label="t(`${prefix}.inference`)"
                  ><a-textarea
                    :disabled="locked"
                    :value="action.inference"
                    :auto-size="true"
                    class="app-description-textarea"
                    :aria-label="t(`${prefix}.inference`)"
                    @update:value="handleActionText('inference', $event)"
                  /><small class="wi-muted font-xs">{{
                    t(`${prefix}.inferenceHint`)
                  }}</small></a-form-item
                >
              </div>
            </details>
          </template>
          <template v-else-if="view === 'target' && target">
            <a-button type="link" class="pd-0 m-b-12" @click="handleBack"
              ><template #icon><LeftOutlined /></template
              >{{
                t(`${prefix}.backToAction`, {
                  id: action?.code || action?.id || "",
                })
              }}</a-button
            >
            <p class="wi-muted m-0 m-b-16">
              {{
                t(`${prefix}.targetCaption`, {
                  id: action?.code || action?.id || "",
                })
              }}
            </p>
            <div class="wi-reference pd-12 m-b-16 font-xs">
              {{ t(`${prefix}.references`, { ids: references }) }}<br />{{
                t(`${prefix}.sharedHint`)
              }}
            </div>
            <a-form-item
              :label="t(`${prefix}.targetName`)"
              data-field="name"
              required
              :help="fieldError('name')"
              ><a-input
                :disabled="locked"
                :value="target.name"
                :aria-label="t(`${prefix}.targetName`)"
                @update:value="handleName"
            /></a-form-item>
            <a-form-item
              :label="t(`${prefix}.category`)"
              data-field="labelId"
              required
              :help="fieldError('labelId') || fieldError('category')"
              ><a-select
                :disabled="locked || !template"
                :value="target.labelId"
                :options="categoryOptions"
                :placeholder="t(`${prefix}.selectCategory`)"
                :aria-label="t(`${prefix}.category`)"
                @change="handleCategory"
            /></a-form-item>
            <section class="wi-section m-b-20 pd-b-20">
              <div class="flex-between gap-8 m-b-16">
                <h3 class="font-md m-0">
                  {{ t(`${prefix}.targetAttributes`) }}
                </h3>
                <span class="wi-muted font-xs">{{ template?.name }}</span>
              </div>
              <TemplateAttributes
                v-if="targetLabel"
                :key="`${target.id}:${targetLabel.id}`"
                :label="targetLabel"
                :values="target.attributes"
                :locked="locked"
                :issues="scopedIssues"
                @update="handleTargetAttribute"
                @invalid-draft="handleTargetInvalidDraft"
              />
              <p v-else class="wi-muted m-0">
                {{ t(`${prefix}.selectCategoryHint`) }}
              </p>
            </section>
            <p v-if="currentFrameExists" class="wi-muted font-xs">
              {{ t(`${prefix}.redrawHint`) }}
            </p>
            <section>
              <div class="flex-between gap-8 m-b-16">
                <h3 class="font-md m-0">{{ t(`${prefix}.keyframes`) }}</h3>
                <span class="wi-muted font-xs">{{
                  t(`${prefix}.frameCount`, { count: keyframes.length })
                }}</span>
              </div>
              <div class="flex flex-wrap gap-6" data-field="keyframes">
                <a-button
                  v-for="frame in keyframes"
                  :key="frame.timeMs"
                  size="small"
                  @click="handleSeek(frame.timeMs)"
                  >{{ frame.caption }}</a-button
                ><span v-if="!keyframes.length" class="wi-muted font-xs">{{
                  t(`${prefix}.noFrames`)
                }}</span>
              </div>
              <a-button
                class="w-full m-t-12"
                :disabled="!canDraw"
                @click="handleDraw(target.id)"
                ><template #icon><PlusOutlined /></template
                >{{ t(`${prefix}.drawFrame`) }}</a-button
              >
              <p class="wi-muted font-xs m-t-8">
                {{ t(`${prefix}.drawHint`) }}
              </p>
            </section>
          </template>
          <template v-else-if="view === 'sample'">
            <p class="wi-muted m-0 m-b-20">
              {{ t(`${prefix}.sampleCaption`) }}
            </p>
            <a-form-item
              :label="t(`${prefix}.taskDescription`)"
              data-field="taskDescription"
              required
              :help="fieldError('taskDescription')"
              ><a-textarea
                :disabled="locked"
                :value="episode.taskDescription"
                :auto-size="true"
                class="app-description-textarea"
                :aria-label="t(`${prefix}.taskDescription`)"
                @update:value="handleEpisodeText('taskDescription', $event)"
              /><small class="wi-muted font-xs">{{
                t(`${prefix}.taskHint`)
              }}</small></a-form-item
            >
            <a-form-item
              :label="t(`${prefix}.outcome`)"
              data-field="taskOutcome"
              required
              :help="fieldError('taskOutcome')"
              ><a-select
                :disabled="locked"
                :value="episode.taskOutcome"
                :options="outcomes"
                :placeholder="t(`${prefix}.selectOutcome`)"
                :aria-label="t(`${prefix}.outcome`)"
                @change="handleOutcome"
            /></a-form-item>
            <a-form-item :label="t(`${prefix}.taskNote`)"
              ><a-textarea
                :disabled="locked"
                :value="episode.taskNote || ''"
                :auto-size="true"
                class="app-description-textarea"
                :aria-label="t(`${prefix}.taskNote`)"
                @update:value="handleEpisodeText('taskNote', $event)"
            /></a-form-item>
            <section
              v-for="global in globalLabels"
              :key="global.label.id"
              class="wi-section m-b-20 pd-b-20"
            >
              <h3 class="font-md m-0 m-b-16">{{ global.label.displayName }}</h3>
              <TemplateAttributes
                :label="global.label"
                :field-prefix="global.fieldPrefix"
                :values="global.values"
                :locked="locked"
                :issues="global.issues"
                @update="global.update"
                @invalid-draft="global.invalidDraft"
              />
            </section>
            <p v-if="!template" class="wi-muted">
              {{ t(`${prefix}.templateUnavailable`) }}
            </p>
            <p class="wi-muted font-xs">{{ t(`${prefix}.sampleHint`) }}</p>
          </template>
        </a-form>
      </template>
    </div>
    <footer v-if="!empty" class="wi-footer pd-20 flex-column gap-8">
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
        <div class="flex-between flex-wrap gap-4">
          <small class="wi-muted font-xs">{{
            t(`${prefix}.confirmHint`)
          }}</small>
        </div></template
      >
      <template v-else-if="view === 'target' && target"
        ><a-button type="primary" block @click="handleBack">{{
          t(`${prefix}.finishTarget`)
        }}</a-button>
        <div class="flex-between flex-wrap gap-4">
          <a-button
            type="link"
            size="small"
            danger
            :disabled="locked || !action"
            @click="handleUnlink(target.id)"
            >{{ t(`${prefix}.removeTarget`) }}</a-button
          ><small class="wi-muted font-xs">{{
            t(`${prefix}.unlinkHint`)
          }}</small>
        </div></template
      >
      <a-button v-else type="primary" block @click="handleBack">{{
        t(`${prefix}.continue`)
      }}</a-button>
    </footer>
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
.wi-header,
.wi-section {
  border-bottom: 1px solid var(--dm-border);
}
.wi-title,
.wi-reference,
.wi-muted {
  overflow-wrap: anywhere;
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
.wi-time-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
.wi-object,
.wi-empty {
  border: 1px solid var(--dm-border);
  border-radius: 6px;
}
.wi-object-main {
  height: auto;
  min-height: 56px;
  text-align: left;
  display: flex;
  align-items: center;
  gap: 8px;
}
.wi-object-identity {
  display: flex;
  flex-direction: column;
  white-space: normal;
  overflow-wrap: anywhere;
}
.wi-rule,
.wi-reference {
  border-radius: 6px;
  background: var(--dm-primary-bg);
  color: var(--dm-text-3);
}
.wi-disclosure > summary {
  cursor: pointer;
  font-weight: 600;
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
