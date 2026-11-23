<template>
  <section class="scenario-qc-history flex-column">
    <template v-if="reviewMode">
      <a-empty
        v-if="!reviewCurrent && !reviewGroups.length"
        :description="t('scenarioQuality.noHistory')"
      />
      <article v-if="reviewCurrent" class="sqh-card">
        <header class="sqh-card-header flex-column">
          <span class="sqh-reviewing font-base font-bold">{{
            t("scenarioQuality.reviewing")
          }}</span>
          <span class="sqh-reviewer font-base">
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
              <span class="sqh-target font-base font-bold">{{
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
          <span class="sqh-reviewer font-base">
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
            <span class="sqh-target font-base font-bold">{{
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
      <header class="sqh-card-header flex-column" :class="group.headerClass">
        <time v-if="group.createdAtDisplay !== undefined" class="font-base">
          {{ group.createdAtDisplay }}
        </time>
        <span class="sqh-reviewer font-base">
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
          <span class="sqh-target font-base font-bold">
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
        <!-- 只有未提供卡头时间的分组才逐条展示批注时间。 -->
        <time
          v-if="group.createdAtDisplay === undefined"
          class="sqh-time font-xs"
        >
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

/** 历史卡片的展示数据；卡头时间缺省时由各行展示自己的时间。 */
interface HistoryGroup {
  key: string;
  createdAtDisplay: string | undefined;
  headerClass?: string;
  reviewerName: string;
  rows: QualityHistoryItem[];
}

const props = withDefaults(
  defineProps<{
    /** 调用方预生成的展示字段与原始记录；模板不推导业务语义。 */
    items?: QualityHistoryItem[];
    /** 按调用方提供的键合并记录；默认逐条成卡。 */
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
      createdAtDisplay: item.groupTimeDisplay,
      // 同一审核批次共用时间和卡头背景。
      headerClass:
        item.groupTimeDisplay === undefined
          ? undefined
          : "sqh-card-header--timed-group",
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
  flex-shrink: 0;
  border: 1px solid var(--dm-border);
  border-radius: 5px;
  background: var(--dm-bg-container);
}

.sqh-card-header {
  gap: 2px;
  padding: 12px;
  border-bottom: 1px solid var(--dm-border);
  background: var(--dm-bg-elevated);
  color: var(--dm-text);
  line-height: 22px;
}

.sqh-card-header--timed-group {
  background: var(--dm-card-bg-1);
}

.sqh-current-empty {
  padding: 14px 12px;
  color: var(--dm-text-3);
  text-align: left;
}

/* 审核状态保留主文字层级，审核人与正文共用较柔和的场景文字色。 */
.sqh-reviewing {
  color: var(--dm-text);
}

.sqh-reviewer,
.sqh-content {
  color: var(--sip-review-text, var(--dm-text));
}

.sqh-record {
  position: relative;
  width: 100%;
  gap: 8px;
  padding: 14px 12px;
  border: 0;
  border-bottom: 1px solid var(--dm-border);
  color: inherit;
  background: var(--dm-bg-container);
  text-align: left;
  cursor: pointer;
}

.sqh-record-main {
  width: 100%;
  gap: 8px;
  padding: 0;
  border: 0;
  color: inherit;
  background: transparent;
  text-align: left;
  cursor: pointer;
}

/* 当前批注正文带 24px 删除钮，减少底部 2px 留白以对齐普通记录节奏。 */
.sqh-record--current {
  padding-bottom: 12px;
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
  color: var(--dm-text-2);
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
  flex-shrink: 0;
  margin-inline-end: 0;
  padding: 0 10px;
  border-color: currentColor;
  border-radius: 12px;
  background: transparent;
  line-height: 22px;
}

/* 语义色只强调等级文字和轮廓，不给整枚标签填充底色。 */
.sqh-severity.ant-tag-red {
  color: var(--sip-review-error, var(--dm-error));
}

.sqh-severity.ant-tag-gold {
  color: var(--sip-review-warning, var(--dm-warning));
}

/* 已删除对象单独弱化文字，避免透明度同时削弱分隔线和正文可读性。 */
.sqh-record--deleted,
.sqh-record--deleted:hover,
.sqh-record--deleted:focus-visible {
  color: var(--dm-text-3);
  background: var(--sip-review-deleted-bg, var(--dm-fill-4));
}

.sqh-record--deleted .sqh-severity {
  color: inherit;
  border-color: currentColor;
}

.sqh-record--deleted .sqh-content {
  color: inherit;
}

.sqh-content {
  white-space: pre-wrap;
  line-height: 22px;
}

.sqh-time {
  color: var(--dm-text-3);
}
</style>
