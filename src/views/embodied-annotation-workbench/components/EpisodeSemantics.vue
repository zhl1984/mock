<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import type {
  EmbodiedEpisode,
  QualityIssue,
} from "@/api/embodied-annotation-workbench/types";
import type {
  AttributeValue,
  WorkbenchTemplate,
} from "@/api/embodied-annotation-workbench/template";
import TemplateAttributes from "./TemplateAttributes.vue";
import CustomAttributesEditor from "./CustomAttributesEditor.vue";

/**
 * 左侧与兼容编辑器共用整段表单，数据始终由父层草稿拥有。
 * 不复制样本状态，切换片段不会重置全局字段或产生第二份答案。
 */
const props = defineProps<{
  episode: EmbodiedEpisode;
  template: WorkbenchTemplate | null;
  locked: boolean;
  issues: QualityIssue[];
  showValidation: boolean;
}>();
const emit = defineEmits<{
  episode: [patch: Partial<EmbodiedEpisode>];
  attribute: [
    scope: "global",
    labelId: string,
    attributeId: string,
    value: AttributeValue,
  ];
  invalidDraft: [id: string, invalid: boolean];
}>();
const { t } = useI18n();
const prefix = "embodiedWorkbench.nextUi.inspector";
const isOpenVocabulary = computed(
  () =>
    props.episode.embodiedMode === "open-vocabulary" ||
    props.template?.embodiedMode === "open-vocabulary",
);
const isEmbodied = computed(() => props.template?.editorKind === "embodied");
// 片段和对象错误有各自定位入口，整段表单只消费样本级问题。
const scopedIssues = computed(() =>
  props.issues.filter(
    (issue) => !issue.resolved && !issue.actionId && !issue.targetId,
  ),
);
const outcomes = computed(() =>
  ["已完成", "未完成", "无法判断"].map((value) => ({
    value,
    label: t(`${prefix}.options.${value}`),
  })),
);
const ratingOptions = computed(() => [
  { value: "A", label: t(`${prefix}.ratingA`) },
  { value: "B", label: t(`${prefix}.ratingB`) },
  { value: "C", label: t(`${prefix}.ratingC`) },
]);
// 全局属性按标签和属性ID隔离，不随当前选中的片段或对象改变。
const groups = computed(
  () =>
    props.template?.globalLabels.map((label) => ({
      label,
      values: props.episode.globalAttributes?.[label.id],
      fieldPrefix: `globalAttributes.${label.id}.`,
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
      update: (attributeId: string, value: AttributeValue) =>
        handleAttribute(label.id, attributeId, value),
      invalidDraft: (attributeId: string, invalid: boolean) =>
        handleInvalidDraft(label.id, attributeId, invalid),
    })) ?? [],
);

/**
 * 兼容旧模板的固定整段字段，具身模板只渲染其显式配置的属性。
 * 更新同一份样本草稿，使暂存和撤销仍由原有工作台负责。
 */
function handleText(
  field: "taskDescription" | "taskNote" | "environment",
  value: string,
): void {
  if (!props.locked) emit("episode", { [field]: value });
}
/** 开放模式下记录整段可用性评级，辅助训练筛选。 */
function handleRating(value: unknown): void {
  if (!props.locked && (value === "A" || value === "B" || value === "C")) {
    emit("episode", { episodeRating: value });
  }
}
/**
 * 旧整段结果仅接收已定义值，未选择时不自动写入默认结果。
 * 提交后的只读状态同时约束控件和事件，避免绕过禁用改写答案。
 */
function handleOutcome(value: unknown): void {
  if (
    !props.locked &&
    (value === "已完成" || value === "未完成" || value === "无法判断")
  )
    emit("episode", { taskOutcome: value });
}
/**
 * 模板答案用稳定的标签与属性ID回传，不按展示名称寻找字段。
 * 父层统一检查只读配置、记录历史并写入样本级globalAttributes。
 */
function handleAttribute(
  labelId: string,
  attributeId: string,
  value: AttributeValue,
): void {
  if (!props.locked) emit("attribute", "global", labelId, attributeId, value);
}
/**
 * JSON原文有效性以完整全局字段ID登记，避免同名属性相互干扰。
 * 左侧表单卸载时，父层仍保留非法输入阻断，不能借切换标签绕过暂存保护。
 */
function handleInvalidDraft(
  labelId: string,
  attributeId: string,
  invalid: boolean,
): void {
  emit("invalidDraft", `global:${labelId}:${attributeId}`, invalid);
}
/**
 * 固定字段复用整体检查结果，不在首次填写时提前展示必填错误。
 * 模板字段的六类校验继续由TemplateAttributes按相同开关处理。
 */
function fieldError(field: string): string | undefined {
  return props.showValidation
    ? scopedIssues.value.find((issue) => issue.field === field)?.message
    : undefined;
}
/** 更新整段 Episode 级别的自由扩展自定义属性。 */
function handleCustomAttributes(
  value: Record<string, string> | undefined,
): void {
  if (!props.locked) emit("episode", { customAttributes: value });
}
</script>

<template>
  <div class="episode-semantics font-sm">
    <a-form layout="vertical" class="es-form">
      <template v-if="isOpenVocabulary">
        <a-form-item :label="t(`${prefix}.environment`)">
          <a-input
            :disabled="locked"
            :value="episode.environment || ''"
            :placeholder="t(`${prefix}.environmentPlaceholder`)"
            :aria-label="t(`${prefix}.environment`)"
            @update:value="handleText('environment', $event)"
          />
        </a-form-item>
        <a-form-item :label="t(`${prefix}.episodeRating`)">
          <a-select
            :disabled="locked"
            :value="episode.episodeRating"
            :options="ratingOptions"
            :placeholder="t(`${prefix}.selectOutcome`)"
            :aria-label="t(`${prefix}.episodeRating`)"
            @change="handleRating"
          />
        </a-form-item>
      </template>
      <template v-if="!isEmbodied || isOpenVocabulary">
        <a-form-item
          :label="t(`${prefix}.taskDescription`)"
          data-field="taskDescription"
          required
          :help="fieldError('taskDescription')"
        >
          <a-textarea
            :disabled="locked"
            :value="episode.taskDescription"
            :auto-size="true"
            class="app-description-textarea"
            :aria-label="t(`${prefix}.taskDescription`)"
            @update:value="handleText('taskDescription', $event)"
          />
        </a-form-item>
        <a-form-item
          :label="t(`${prefix}.outcome`)"
          data-field="taskOutcome"
          required
          :help="fieldError('taskOutcome')"
        >
          <a-select
            :disabled="locked"
            :value="episode.taskOutcome"
            :options="outcomes"
            :placeholder="t(`${prefix}.selectOutcome`)"
            :aria-label="t(`${prefix}.outcome`)"
            @change="handleOutcome"
          />
        </a-form-item>
        <a-form-item :label="t(`${prefix}.taskNote`)">
          <a-textarea
            :disabled="locked"
            :value="episode.taskNote || ''"
            :auto-size="true"
            class="app-description-textarea"
            :aria-label="t(`${prefix}.taskNote`)"
            @update:value="handleText('taskNote', $event)"
          />
        </a-form-item>
      </template>
      <section
        v-for="group in groups"
        :key="group.label.id"
        class="es-group m-b-16 pd-b-16"
      >
        <h3 class="font-base m-0 m-b-16">{{ group.label.displayName }}</h3>
        <TemplateAttributes
          :label="group.label"
          :field-prefix="group.fieldPrefix"
          :values="group.values"
          :locked="locked"
          :issues="group.issues"
          :show-validation="showValidation"
          @update="group.update"
          @invalid-draft="group.invalidDraft"
        />
      </section>
      <p v-if="!template" class="es-muted m-0 font-xs">
        {{ t(`${prefix}.templateUnavailable`) }}
      </p>
      <CustomAttributesEditor
        class="m-t-8 m-b-16"
        scope="episode"
        :model-value="episode.customAttributes"
        :locked="locked"
        @update:model-value="handleCustomAttributes"
      />
    </a-form>
  </div>
</template>

<style scoped>
.episode-semantics {
  min-width: 0;
}
.es-group:not(:last-of-type) {
  border-bottom: 1px solid var(--dm-border-2);
}
.es-group:last-of-type {
  margin-bottom: 0;
  padding-bottom: 0;
}
.es-form :deep(.ant-form-item) {
  margin-bottom: 16px;
}
.es-form :deep(.ant-form-item-label) {
  padding-bottom: 6px;
}
.es-form :deep(.ant-form-item-label > label) {
  font-weight: 600;
}
.es-form :deep(.ant-select) {
  width: 100%;
}
.es-muted {
  color: var(--dm-text-3);
}
</style>
