<template>
  <section class="scenario-qc-history flex-column">
    <template v-if="reviewMode">
      <a-empty
        v-if="!reviewCurrent && !reviewGroups.length"
        :description="t('scenarioQuality.noHistory')"
      />
      <article v-if="reviewCurrent" class="sqh-card">
        <header class="sqh-card-header flex-column">
          <span class="font-base">{{ t("scenarioQuality.reviewing") }}</span>
          <span class="font-base">
            {{ t("scenarioQuality.reviewer") }}：{{
              reviewCurrent.reviewerName
            }}
          </span>
        </header>
        <div
          v-if="!reviewCurrent.issues.length"
          class="sqh-current-empty font-base"
        >
          {{ t("scenarioQuality.noCurrentComments") }}
        </div>
        <div
          v-for="row in reviewCurrent.issues"
          :key="row.id"
          class="sqh-record sqh-record--current flex-column"
          :class="{ 'sqh-record--deleted': row.deleted }"
          @click="emit('select-review', row, 'current')"
        >
          <button
            type="button"
            class="sqh-record-main flex-column"
            :aria-label="t('scenarioQuality.viewHistory')"
          >
            <span class="sqh-heading flex-between gap-8">
              <span class="sqh-target font-md font-bold">{{
                row.targetDisplay
              }}</span>
              <a-tag class="sqh-severity" :color="row.severityColor">
                {{ row.severityDisplay }}
              </a-tag>
            </span>
          </button>
          <div class="sqh-comment-line">
            <button
              type="button"
              class="sqh-content sqh-comment-text font-base"
              :aria-label="t('scenarioQuality.viewHistory')"
            >
              {{ row.description }}
            </button>
            <button
              v-if="reviewCurrent.editable"
              type="button"
              class="sqh-delete"
              :aria-label="t('scenarioQuality.deleteComment')"
              :title="t('scenarioQuality.deleteComment')"
              @click.stop="emit('delete-review', row)"
            >
              <DeleteOutlined />
            </button>
          </div>
        </div>
      </article>
      <article v-for="group in reviewGroups" :key="group.id" class="sqh-card">
        <header class="sqh-card-header flex-column">
          <time class="font-base">{{ group.recordTimeDisplay }}</time>
          <span class="font-base">
            {{ t("scenarioQuality.reviewer") }}：{{ group.reviewerName }}
          </span>
        </header>
        <button
          v-for="row in group.issues"
          :key="row.id"
          type="button"
          class="sqh-record flex-column"
          :class="{ 'sqh-record--deleted': row.deleted }"
          :aria-label="t('scenarioQuality.viewHistory')"
          @click="emit('select-review', row, 'history')"
        >
          <span class="sqh-heading flex-between gap-8">
            <span class="sqh-target font-md font-bold">{{
              row.targetDisplay
            }}</span>
            <a-tag class="sqh-severity" :color="row.severityColor">
              {{ row.severityDisplay }}
            </a-tag>
          </span>
          <span class="sqh-content font-base">{{ row.description }}</span>
        </button>
      </article>
    </template>
    <a-empty
      v-else-if="!items.length"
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
import { DeleteOutlined } from "@ant-design/icons-vue";

import type {
  QualityHistoryItem,
  QualityHistoryRecord,
} from "./qualityComment";
import type {
  QualityReviewCurrentView,
  QualityReviewGroupView,
  QualityReviewRow,
} from "./qualityReview";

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
    /** 使用接口分组。未开启时继续走 items，避免改变 2D 和道路的现有列表。 */
    reviewMode?: boolean;
    reviewCurrent?: QualityReviewCurrentView | null;
    reviewGroups?: QualityReviewGroupView[];
  }>(),
  {
    items: () => [],
    groupByReview: false,
    reviewMode: false,
    reviewCurrent: null,
    reviewGroups: () => [],
  },
);

const emit = defineEmits<{
  (event: "select", record: QualityHistoryRecord): void;
  (
    event: "select-review",
    row: QualityReviewRow,
    source: "current" | "history",
  ): void;
  (event: "delete-review", row: QualityReviewRow): void;
}>();

const { t } = useI18n();

/** 逐条成卡或按审核合并，两条路径共用同一套卡片渲染。 */
const groups = computed<HistoryGroup[]>(() => {
  // 分组接口自己负责卡片，这里不再把审核人合并进旧列表。
  if (props.reviewMode) return [];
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

.sqh-current-empty {
  padding: 14px;
  color: var(--dm-text-3);
  text-align: left;
}

.sqh-record {
  position: relative;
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

.sqh-record-main {
  width: 100%;
  gap: 10px;
  padding: 0;
  border: 0;
  color: inherit;
  background: transparent;
  text-align: left;
  cursor: pointer;
}

.sqh-record--deleted {
  opacity: 0.45;
}

.sqh-comment-line {
  display: flex;
  align-items: center;
  gap: 8px;
}

.sqh-comment-text {
  flex: 1;
  min-width: 0;
  padding: 0;
  border: 0;
  color: inherit;
  background: transparent;
  text-align: left;
  cursor: pointer;
}

/* 根字号是 100px，按钮会继承成巨大图标。删除钮固定 24px，并与评论文字同一行居中对齐。 */
.sqh-record--current .sqh-delete {
  display: inline-flex;
  flex: 0 0 24px;
  width: 24px;
  height: 24px;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: 0;
  color: var(--dm-text-3);
  font-size: 0.14rem;
  line-height: 1;
  background: transparent;
  cursor: pointer;
}

/* 危险操作仅在按钮悬停或键盘聚焦时强调，便于与整行选择区分。 */
.sqh-record--current .sqh-delete:hover,
.sqh-record--current .sqh-delete:focus-visible {
  color: var(--dm-error);
  background: var(--dm-fill-2);
  border-radius: 4px;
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
