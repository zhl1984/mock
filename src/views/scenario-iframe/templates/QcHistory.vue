<template>
  <section class="scenario-qc-history flex-column">
    <a-empty
      v-if="!items.length"
      :description="t('scenarioQuality.noHistory')"
    />
    <article v-for="group in groups" :key="group.key" class="sqh-card">
      <header class="sqh-card-header flex-column">
        <time v-if="!groupByReview" class="font-base">
          {{ group.createdAtDisplay }}
        </time>
        <span class="font-base">
          {{ t("scenarioQuality.reviewer") }}：{{ group.reviewerName }}
        </span>
      </header>
      <button
        v-for="row in group.rows"
        :key="row.record.qcId"
        type="button"
        class="sqh-record flex-column"
        :aria-label="t('scenarioQuality.viewHistory')"
        @click="handleSelect(row.record)"
      >
        <span class="sqh-heading flex-between gap-8">
          <span class="sqh-target font-md font-bold">
            <span v-if="row.targetScopeDisplay" class="sqh-scope">
              {{ row.targetScopeDisplay }}
            </span>
            {{ row.targetDisplay }}
          </span>
          <a-tag class="sqh-severity" :color="row.severityColor">
            {{ row.severityDisplay }}
          </a-tag>
        </span>
        <span class="sqh-content font-base">{{ row.record.content }}</span>
        <!-- 卡片按审核人合并后不再代表单个审核时刻，时间改由每条记录自行展示。 -->
        <time v-if="groupByReview" class="sqh-time font-xs">
          {{ row.createdAtDisplay }}
        </time>
        <span v-if="row.objectDeleted" class="sqh-deleted font-xs">{{
          t("scenarioQuality.objectDeleted")
        }}</span>
      </button>
    </article>
  </section>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import type {
  QualityHistoryItem,
  QualityHistoryRecord,
} from "./qualityComment";

/** 卡片分组：开启分组时代表一位审核人，否则代表一条记录。 */
interface HistoryGroup {
  key: string;
  createdAtDisplay: string;
  reviewerName: string;
  rows: QualityHistoryItem[];
}

const props = withDefaults(
  defineProps<{
    /** 调用方预生成的展示字段与原始记录；模板不推导业务语义。 */
    items?: QualityHistoryItem[];
    /** 合并同一审核人的记录；默认逐条成卡，由各工作台接入时自行开启。 */
    groupByReview?: boolean;
  }>(),
  { items: () => [], groupByReview: false },
);

const emit = defineEmits<{
  (event: "select", record: QualityHistoryRecord): void;
}>();

const { t } = useI18n();

/** 逐条成卡或按审核合并，两条路径共用同一套卡片渲染。 */
const groups = computed<HistoryGroup[]>(() => {
  // 未开启分组时每条记录独立成卡，保持各平台原有的逐条浏览方式。
  if (!props.groupByReview) {
    return props.items.map((item, index) => ({
      key: item.groupKey ?? `${item.record.qcId}-${index}`,
      createdAtDisplay: item.createdAtDisplay,
      reviewerName: item.record.reviewerName,
      rows: [item],
    }));
  }

  const grouped = new Map<string, HistoryGroup>();
  props.items.forEach((item) => {
    // 调用方未提供分组键时退回“时间 + 审核人”，便于尚未适配的平台直接复用。
    const key =
      item.groupKey ??
      JSON.stringify([item.createdAtDisplay, item.record.reviewerName]);
    const group = grouped.get(key) ?? {
      key,
      createdAtDisplay: item.createdAtDisplay,
      reviewerName: item.record.reviewerName,
      rows: [],
    };
    group.rows.push(item);
    grouped.set(key, group);
  });
  return Array.from(grouped.values());
});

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
  gap: 12px;
  padding: 12px;
  color: var(--dm-text);
}

.scenario-qc-history :deep(.ant-empty) {
  margin: 32px 16px;
}

.sqh-card {
  overflow: hidden;
  border: 1px solid var(--dm-border-2);
  border-radius: 8px;
  background: var(--dm-bg-container);
}

.sqh-card-header {
  gap: 8px;
  padding: 14px;
  border-bottom: 1px solid var(--dm-border-2);
  background: var(--dm-fill-3);
  color: var(--dm-text);
}

.sqh-record {
  width: 100%;
  gap: 10px;
  padding: 14px;
  border: 0;
  border-bottom: 1px solid var(--dm-border-2);
  color: inherit;
  background: var(--dm-bg-container);
  text-align: left;
  cursor: pointer;
}

.sqh-record:last-child {
  border-bottom: 0;
}

.sqh-record:hover,
.sqh-record:focus-visible {
  background: var(--dm-fill-3);
  outline: none;
}

.sqh-heading {
  width: 100%;
  align-items: center;
}

.sqh-scope {
  margin-inline-end: 4px;
}

.sqh-target,
.sqh-content {
  min-width: 0;
  overflow-wrap: anywhere;
}

.sqh-severity {
  margin-inline-end: 0;
  padding: 3px 12px;
  border-radius: 16px;
  background: transparent;
  line-height: 20px;
}

.sqh-content {
  white-space: pre-wrap;
}

.sqh-time {
  color: var(--dm-text-3);
}
</style>
