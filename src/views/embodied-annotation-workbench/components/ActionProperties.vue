<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import {
  actionLabelOptions,
  actorOptions,
  phaseOptions,
  resultOptions,
  visibilityOptions,
} from "@/api/embodied-annotation-workbench/options";
import type { ActionSegment } from "@/api/embodied-annotation-workbench/types";
import {
  formatTime,
  parseTime,
} from "@/api/embodied-annotation-workbench/validation";

const props = defineProps<{
  action: ActionSegment;
  durationMs: number;
  locked: boolean;
}>();
const emit = defineEmits<{ update: [patch: Partial<ActionSegment>] }>();
const { t } = useI18n();
const timeError = ref(false);
const startText = ref("");
const endText = ref("");
watch(
  () => [props.action.id, props.action.startMs, props.action.endMs],
  () => {
    startText.value = formatTime(props.action.startMs);
    endText.value = formatTime(props.action.endMs);
    timeError.value = false;
  },
  { immediate: true },
);
type SelectField = "label" | "phase" | "actor" | "result" | "visibility";
const fields = computed(() =>
  [
    { key: "label" as const, title: "name", values: actionLabelOptions },
    { key: "phase" as const, title: "phase", values: phaseOptions },
    { key: "actor" as const, title: "actor", values: actorOptions },
    { key: "result" as const, title: "result", values: resultOptions },
    {
      key: "visibility" as const,
      title: "visibility",
      values: visibilityOptions,
    },
  ].map((field) => ({
    ...field,
    options: field.values.map((value) => ({ label: value, value })),
  })),
);
const textFields = ["description", "observableFact", "inference"] as const;

/** 仅接收选项中存在的业务枚举，模板不承担事件类型适配。 */
function handleSelect(key: SelectField, value: unknown) {
  const field = fields.value.find((item) => item.key === key);
  if (
    typeof value === "string" &&
    field?.values.some((option) => option === value)
  )
    emit("update", { [key]: value });
}
/** 快捷标签与下拉选择使用同一动作名称字段。 */
function handleLabel(value: string) {
  emit("update", { label: value });
}
/** 文本面板直接提交字段补丁，避免子组件修改动作 props。 */
function handleText(key: (typeof textFields)[number], event: Event) {
  if (event.target instanceof HTMLTextAreaElement)
    emit("update", { [key]: event.target.value });
}
/** 非法时间保留用户输入并显示错误，不悄悄转换成错误的毫秒数。 */
function handleTime() {
  const startMs = parseTime(startText.value);
  const endMs = parseTime(endText.value);
  timeError.value =
    startMs === null ||
    endMs === null ||
    startMs >= endMs ||
    endMs > props.durationMs;
  if (!timeError.value && startMs !== null && endMs !== null)
    emit("update", { startMs, endMs });
}
/** 置信度通过有限整数范围约束后进入草稿。 */
function handleConfidence(value: unknown) {
  if (typeof value === "number")
    emit("update", {
      confidence: Math.min(100, Math.max(0, Math.round(value))),
    });
}
</script>

<template>
  <div class="action-properties flex flex-column gap-16">
    <strong
      >{{ t("embodiedWorkbench.label") }}
      <span class="ap-required">*</span></strong
    >
    <div class="flex flex-wrap gap-6">
      <a-button
        v-for="label in actionLabelOptions"
        :key="label"
        :type="action.label === label ? 'primary' : 'default'"
        :ghost="action.label === label"
        :disabled="locked"
        @click="handleLabel(label)"
        >{{ label }}</a-button
      >
    </div>
    <div class="ap-fields">
      <label
        v-for="field in fields.slice(0, 2)"
        :key="field.key"
        class="flex flex-column gap-6"
      >
        <span>{{ t(`embodiedWorkbench.${field.title}`) }}</span>
        <a-select
          :value="action[field.key]"
          :options="field.options"
          :disabled="locked"
          @change="handleSelect(field.key, $event)"
        />
      </label>
      <label class="flex flex-column gap-6"
        ><span>{{ t("embodiedWorkbench.start") }}</span
        ><a-input
          v-model:value="startText"
          :aria-label="t('embodiedWorkbench.start')"
          :status="timeError ? 'error' : undefined"
          :disabled="locked"
          @change="handleTime"
      /></label>
      <label class="flex flex-column gap-6"
        ><span>{{ t("embodiedWorkbench.end") }}</span
        ><a-input
          v-model:value="endText"
          :aria-label="t('embodiedWorkbench.end')"
          :status="timeError ? 'error' : undefined"
          :disabled="locked"
          @change="handleTime"
      /></label>
      <label
        v-for="field in fields.slice(2)"
        :key="field.key"
        class="flex flex-column gap-6"
      >
        <span>{{ t(`embodiedWorkbench.${field.title}`) }}</span>
        <a-select
          :value="action[field.key]"
          :options="field.options"
          :disabled="locked"
          @change="handleSelect(field.key, $event)"
        />
      </label>
      <label class="flex flex-column gap-6"
        ><span class="flex-between"
          >{{ t("embodiedWorkbench.confidence")
          }}<b class="ap-confidence">{{ action.confidence }}%</b></span
        ><a-slider
          :value="action.confidence"
          :disabled="locked"
          @change="handleConfidence"
      /></label>
    </div>
    <a-alert
      v-if="timeError"
      type="error"
      :message="t('embodiedWorkbench.invalidTime')"
    />
    <label
      v-for="field in textFields"
      :key="field"
      class="flex flex-column gap-6"
      ><span
        >{{ t(`embodiedWorkbench.${field}`)
        }}<span v-if="field === 'description'" class="ap-required"
          >*</span
        ></span
      ><a-textarea
        :value="action[field]"
        :auto-size="true"
        :aria-label="t(`embodiedWorkbench.${field}`)"
        class="app-description-textarea"
        :disabled="locked"
        @change="handleText(field, $event)"
    /></label>
  </div>
</template>

<style scoped>
.ap-fields {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}
.action-properties label > span {
  color: var(--dm-text);
  font-weight: 600;
}
.ap-required {
  color: var(--dm-error);
}
.ap-confidence {
  color: var(--dm-primary);
  font-weight: 500;
}
.ap-fields :deep(.ant-select) {
  width: 100%;
}
</style>
