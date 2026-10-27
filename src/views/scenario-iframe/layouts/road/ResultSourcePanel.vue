<template>
  <details
    class="road-result-source rrs-card"
    aria-labelledby="road-result-source-title"
    open
  >
    <summary id="road-result-source-title" class="rrs-title font-base">
      {{ $t("scenarioRoad.resultSource") }}
    </summary>
    <a-select
      class="rrs-select"
      :value="filters.sourceCategory"
      :options="sourceCategoryOptions"
      :disabled="disabled"
      @change="handleCategoryChange"
    />
    <div class="rrs-quality">
      <label
        v-if="filters.sourceCategory === 'human'"
        class="rrs-field font-xs"
      >
        <span>{{ $t("scenarioRoad.annotator") }}</span>
        <a-select
          size="small"
          :value="filters.annotator"
          :options="annotatorOptions"
          :disabled="disabled"
          @change="handleAnnotatorChange"
        />
      </label>
      <label class="rrs-field font-xs">
        <span>{{ $t("scenarioRoad.confidence") }}</span>
        <a-select
          size="small"
          :value="filters.confidence"
          :options="confidenceOptions"
          :disabled="disabled"
          @change="handleConfidenceChange"
        />
      </label>
      <label class="rrs-field font-xs">
        <span>{{ $t("scenarioRoad.occlusion") }}</span>
        <a-select
          size="small"
          :value="filters.occlusion"
          :options="occlusionOptions"
          :disabled="disabled"
          @change="handleOcclusionChange"
        />
      </label>
      <button
        v-if="hasQualityFilters"
        type="button"
        class="rrs-clear font-xs"
        :disabled="disabled"
        @click="clearFilters"
      >
        {{ $t("scenarioRoad.clearFilters") }}
      </button>
    </div>
  </details>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { i18n } from "@/locales";
import type { RoadResultFilters } from "./types";

const props = defineProps<{
  filters: RoadResultFilters;
  disabled: boolean;
}>();
const emit = defineEmits<{
  (event: "change", value: Partial<RoadResultFilters>): void;
}>();
const t = i18n.global.t;

const sourceCategoryOptions = computed(() => [
  { value: "all", label: t("scenarioRoad.filterAll") },
  { value: "human", label: t("scenarioRoad.filterHuman") },
  { value: "ai", label: t("scenarioRoad.filterAi") },
]);
const confidenceOptions = computed(() => [
  { value: "all", label: t("scenarioRoad.filterAll") },
  { value: "high", label: t("scenarioRoad.high") },
  { value: "medium", label: t("scenarioRoad.medium") },
  { value: "low", label: t("scenarioRoad.low") },
]);
const occlusionOptions = computed(() => [
  { value: "all", label: t("scenarioRoad.filterAll") },
  { value: "yes", label: t("scenarioRoad.yes") },
  { value: "no", label: t("scenarioRoad.no") },
]);
const annotatorOptions = computed(() => [
  { value: "all", label: t("scenarioRoad.allAnnotators") },
  ...props.filters.annotators,
]);
const hasQualityFilters = computed(
  () =>
    props.filters.confidence !== "all" ||
    props.filters.occlusion !== "all" ||
    props.filters.annotator !== "all",
);

/** 把界面筛选补丁交给 road 编排解析，不直接操作宿主编辑器。 */
function handleChange(value: Partial<RoadResultFilters>) {
  if (!props.disabled) emit("change", value);
}

/** 来源类别切换时清理不适用的标注人筛选，保持旧面板语义。 */
function handleCategoryChange(value: unknown) {
  if (value !== "all" && value !== "human" && value !== "ai") return;
  const sourceCategory = value;
  handleChange({
    sourceCategory,
    annotator: sourceCategory === "human" ? props.filters.annotator : "all",
  });
}

/** 清除置信度、遮挡和标注人筛选，来源类别回到全部。 */
function clearFilters() {
  handleChange({
    sourceCategory: "all",
    confidence: "all",
    occlusion: "all",
    annotator: "all",
  });
}

/** 标注人只能来自当前帧选项。 */
function handleAnnotatorChange(value: unknown) {
  if (
    typeof value === "string" &&
    annotatorOptions.value.some((item) => item.value === value)
  )
    handleChange({ annotator: value });
}
/** 置信度使用旧版三个等级，不向宿主发送任意字符串。 */
function handleConfidenceChange(value: unknown) {
  if (
    value === "all" ||
    value === "high" ||
    value === "medium" ||
    value === "low"
  )
    handleChange({ confidence: value });
}
/** 遮挡条件沿用是、否和全部。 */
function handleOcclusionChange(value: unknown) {
  if (value === "all" || value === "yes" || value === "no")
    handleChange({ occlusion: value });
}
</script>

<style scoped lang="less">
.road-result-source {
  padding: 10px;
  color: var(--dm-text);
  background: var(--dm-bg-container);
}
.rrs-card {
  border: 1px solid var(--dm-border);
  border-radius: 6px;
}
.rrs-title {
  margin: 0 0 10px;
  color: var(--dm-text);
  font-weight: 600;
  cursor: pointer;
}
.rrs-select,
.rrs-field :deep(.ant-select) {
  width: 100%;
}
.rrs-quality {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px solid var(--dm-border);
}
.rrs-field {
  display: grid;
  grid-template-columns: 56px minmax(0, 1fr);
  gap: 8px;
  align-items: center;
  color: var(--dm-text-3);
}
.rrs-clear {
  align-self: flex-end;
  padding: 0;
  border: 0;
  color: var(--dm-primary);
  background: transparent;
  cursor: pointer;
}
</style>
