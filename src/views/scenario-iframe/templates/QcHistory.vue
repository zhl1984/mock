<template>
  <section class="scenario-qc-history flex-column gap-12 pd-16">
    <a-empty
      v-if="!items.length"
      :description="t('scenarioQuality.noHistory')"
    />
    <button
      v-for="row in rows"
      :key="row.record.qcId"
      type="button"
      class="sqh-record flex-column gap-12 pd-16"
      :aria-label="t('scenarioQuality.viewHistory')"
      @click="handleSelect(row.record)"
    >
      <span class="sqh-meta flex-between flex-wrap gap-8 font-xs">
        <time :datetime="row.record.createdAt">{{ row.createdAtDisplay }}</time>
        <span
          >{{ t("scenarioQuality.reviewer") }}：{{
            row.record.reviewerName
          }}</span
        >
      </span>
      <span class="flex-between flex-wrap gap-8">
        <span class="sqh-target font-sm"
          >{{ row.targetLabel }}：{{ row.targetDisplay }}</span
        >
        <a-tag :color="row.severityColor">{{ row.severityLabel }}</a-tag>
      </span>
      <span class="sqh-content font-base">{{ row.record.content }}</span>
      <span v-if="row.objectDeleted" class="sqh-deleted font-xs">{{
        t("scenarioQuality.objectDeleted")
      }}</span>
    </button>
  </section>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import utils from "@/utils";
import {
  getQualityTargetDisplay,
  type QualityHistoryRecord,
} from "./qualityComment";

const props = withDefaults(defineProps<{ items?: QualityHistoryRecord[] }>(), {
  items: () => [],
});
const emit = defineEmits<{
  (event: "select", record: QualityHistoryRecord): void;
}>();
const { t } = useI18n();

/** 提前生成展示字段，不改写原始记录；选中时仍把原始目标交给布局处理。 */
const rows = computed(() =>
  props.items.map((record) => ({
    record,
    createdAtDisplay: utils.formatDateTime(record.createdAt),
    targetLabel: t(
      record.target.scope === "OBJECT"
        ? "scenarioQuality.objectTarget"
        : "scenarioQuality.sampleTarget",
    ),
    targetDisplay: getQualityTargetDisplay(record.target),
    severityLabel: t(
      record.severity === "MUST_FIX"
        ? "scenarioQuality.mustFix"
        : record.severity === "SUGGESTION"
          ? "scenarioQuality.suggestion"
          : "scenarioQuality.validation.severity",
    ),
    severityColor: record.severity === "MUST_FIX" ? "red" : "gold",
    objectDeleted:
      record.target.scope === "OBJECT" && record.objectExists === false,
  })),
);

/** 仅发出选择；对象已删除仍可查看历史，是否定位由布局判断。 */
function handleSelect(record: QualityHistoryRecord) {
  emit("select", record);
}
</script>

<style scoped>
.scenario-qc-history {
  width: 100%;
  min-height: 100%;
  box-sizing: border-box;
  color: var(--dm-text);
}

.sqh-record {
  width: 100%;
  border: 1px solid var(--dm-border-2);
  border-radius: 8px;
  color: inherit;
  background: var(--dm-bg-container);
  text-align: left;
  cursor: pointer;
}

.sqh-record:hover,
.sqh-record:focus-visible {
  border-color: var(--dm-primary);
}

.sqh-meta {
  color: var(--dm-text-3);
  overflow-wrap: anywhere;
}

.sqh-meta > *,
.sqh-target,
.sqh-content {
  min-width: 0;
  overflow-wrap: anywhere;
}

.sqh-content {
  white-space: pre-wrap;
}

.sqh-deleted {
  color: var(--dm-warning);
}
</style>
