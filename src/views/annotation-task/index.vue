<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import { SearchOutlined, TagsOutlined } from "@ant-design/icons-vue";

import {
  ANNOTATION_TASK_DEFAULT_PAGE,
  ANNOTATION_TASK_DEFAULT_PAGE_SIZE,
  getAnnotationTaskListApi,
} from "@/api/annotation-task";
import type {
  AnnotationTask,
  AnnotationTaskAggregateStatus,
  AnnotationTaskStatistics,
} from "./types";
import { getTaskStatusColor } from "./utils";
import { formatDateTime } from "@/utils/format";

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const isDetail = computed(() => Boolean(route.params.taskId));
const tasks = ref<AnnotationTask[]>([]);
const searchInput = ref("");
const keyword = ref("");
const activeStatus = ref<AnnotationTaskAggregateStatus | "all">("all");
const currentPage = ref(ANNOTATION_TASK_DEFAULT_PAGE);
const total = ref(0);
const loading = ref(false);
const loadFailed = ref(false);
const statistics = ref<AnnotationTaskStatistics>({
  annotating: 0,
  qualityChecking: 0,
  reworking: 0,
  completed: 0,
});
let latestRequestId = 0;

const statusTabs = computed(() => [
  { key: "all" as const, label: t("annotationTask.status.all") },
  {
    key: "qualityChecking" as const,
    label: t("annotationTask.status.qualityChecking"),
  },
  { key: "reworking" as const, label: t("annotationTask.status.reworking") },
  { key: "completed" as const, label: t("annotationTask.status.completed") },
]);

const statisticsCards = computed(() => [
  {
    key: "all",
    label: t("annotationTask.status.all"),
    value: Object.values(statistics.value).reduce(
      (sum, count) => sum + count,
      0,
    ),
    className: "annotation-task-stat-card--all",
  },
  {
    key: "qualityChecking",
    label: t("annotationTask.status.qualityChecking"),
    value: statistics.value.qualityChecking,
    className: "annotation-task-stat-card--quality",
  },
  {
    key: "reworking",
    label: t("annotationTask.status.reworking"),
    value: statistics.value.reworking,
    className: "annotation-task-stat-card--reworking",
  },
  {
    key: "completed",
    label: t("annotationTask.status.completed"),
    value: statistics.value.completed,
    className: "annotation-task-stat-card--completed",
  },
]);

/** 加载当前筛选条件的任务列表，使用请求序号避免旧响应覆盖新查询。 */
async function loadTasks() {
  const requestId = ++latestRequestId;
  loading.value = true;
  loadFailed.value = false;
  try {
    const result = await getAnnotationTaskListApi({
      keyword: keyword.value,
      page: currentPage.value,
      pageSize: ANNOTATION_TASK_DEFAULT_PAGE_SIZE,
      status: activeStatus.value,
    });
    if (requestId !== latestRequestId) return;
    tasks.value = result.list;
    total.value = result.total;
    statistics.value = result.statistics;
  } catch {
    if (requestId === latestRequestId) {
      tasks.value = [];
      total.value = 0;
      loadFailed.value = true;
    }
  } finally {
    if (requestId === latestRequestId) loading.value = false;
  }
}

/** 提交搜索词并回到第一页。 */
function handleSearch() {
  const nextKeyword = searchInput.value.trim();
  if (nextKeyword === keyword.value) return;
  keyword.value = nextKeyword;
  currentPage.value = ANNOTATION_TASK_DEFAULT_PAGE;
  void loadTasks();
}

/** 切换聚合状态，复核中会随标注中一并返回。 */
function handleStatusChange(status: AnnotationTaskAggregateStatus | "all") {
  if (status === activeStatus.value) return;
  activeStatus.value = status;
  currentPage.value = ANNOTATION_TASK_DEFAULT_PAGE;
  void loadTasks();
}

/** 翻页时保留关键词和状态条件。 */
function handlePageChange(page: number) {
  currentPage.value = page;
  void loadTasks();
}

/** 打开任务详情。 */
function handleOpenDetail(task: AnnotationTask) {
  void router.push({
    name: "annotation-task-detail",
    params: { taskId: task.id },
  });
}

/** 根据任务状态返回国际化文案。 */
function getStatusText(status: AnnotationTask["status"]): string {
  return t(`annotationTask.status.${status}`);
}

/** 格式化分页总数。 */
function formatPaginationTotal(count: number, range: [number, number]) {
  return t("annotationTask.paginationTotal", {
    start: range[0],
    end: range[1],
    total: count,
  });
}

onMounted(() => {
  if (!isDetail.value) void loadTasks();
});

watch(isDetail, (detailVisible) => {
  // 从详情返回列表时刷新统计和当前筛选结果，反映流程动作后的最新状态。
  if (!detailVisible) void loadTasks();
});
</script>

<template>
  <router-view v-if="isDetail" />
  <main v-else class="annotation-task-page flex flex-column gap-16">
    <section class="annotation-task-overview">
      <a-card :bordered="false" class="annotation-task-hero">
        <div class="flex-between gap-24">
          <div>
            <div class="annotation-task-eyebrow font-xs m-b-8">
              {{ t("annotationTask.eyebrow") }}
            </div>
            <h1 class="annotation-task-title font-xxl">
              {{ t("annotationTask.title") }}
            </h1>
            <p class="annotation-task-description font-base m-t-8 m-b-0">
              {{ t("annotationTask.description") }}
            </p>
          </div>
          <TagsOutlined class="annotation-task-hero-icon" />
        </div>
      </a-card>

      <div class="annotation-task-statistics">
        <a-card
          v-for="item in statisticsCards"
          :key="item.key"
          :bordered="false"
          :class="['annotation-task-stat-card', item.className]"
        >
          <div class="annotation-task-stat-label">{{ item.label }}</div>
          <div class="annotation-task-stat-value">{{ item.value }}</div>
        </a-card>
      </div>
    </section>

    <a-card :bordered="false" class="annotation-task-content">
      <div class="annotation-task-toolbar flex-between gap-16 flex-wrap">
        <a-tabs
          :active-key="activeStatus"
          size="small"
          @change="handleStatusChange"
        >
          <a-tab-pane
            v-for="tab in statusTabs"
            :key="tab.key"
            :tab="tab.label"
          />
        </a-tabs>
        <a-input
          v-model:value="searchInput"
          allow-clear
          class="annotation-task-search"
          :placeholder="t('annotationTask.searchPlaceholder')"
          @press-enter="handleSearch"
          @blur="handleSearch"
        >
          <template #prefix><SearchOutlined /></template>
        </a-input>
      </div>

      <a-result
        v-if="loadFailed"
        status="error"
        :title="t('annotationTask.loadFailed.title')"
        :sub-title="t('annotationTask.loadFailed.description')"
      >
        <template #extra
          ><a-button type="primary" @click="loadTasks">{{
            t("annotationTask.actions.retry")
          }}</a-button></template
        >
      </a-result>

      <a-list
        v-else
        :data-source="tasks"
        :loading="loading"
        item-layout="horizontal"
      >
        <template #renderItem="{ item }">
          <a-list-item
            class="annotation-task-item"
            @click="handleOpenDetail(item)"
          >
            <div class="annotation-task-item-icon"><TagsOutlined /></div>
            <div class="annotation-task-item-main flex-1">
              <div class="flex items-center gap-8 flex-wrap">
                <strong>{{ item.displayName }}</strong>
                <a-tag :color="getTaskStatusColor(item.status)">{{
                  getStatusText(item.status)
                }}</a-tag>
              </div>
              <div class="annotation-task-item-meta font-xs m-t-8">
                {{ item.projectName }} ·
                {{ item.assigneeName || t("annotationTask.unassigned") }} ·
                {{
                  t("annotationTask.sampleCount", { count: item.sampleCount })
                }}
              </div>
              <div class="annotation-task-item-meta font-xs m-t-4">
                {{ t(`annotationTask.taskType.${item.taskType}`) }} ·
                {{ formatDateTime(item.startedAt) }} -
                {{ formatDateTime(item.deadlineAt) }}
              </div>
            </div>
            <a-button
              type="link"
              class="annotation-task-item-action"
              @click.stop="handleOpenDetail(item)"
            >
              {{ t("annotationTask.actions.detail") }}
              <span aria-hidden="true">→</span>
            </a-button>
          </a-list-item>
        </template>
        <template v-if="!loading && tasks.length === 0" #header
          ><a-empty
            :description="
              keyword
                ? t('annotationTask.empty.search')
                : t('annotationTask.empty.default')
            "
        /></template>
      </a-list>

      <div
        v-if="total > 0 && !loading"
        class="annotation-task-pagination flex justify-end pd-16"
      >
        <a-pagination
          :current="currentPage"
          :page-size="ANNOTATION_TASK_DEFAULT_PAGE_SIZE"
          :total="total"
          :show-size-changer="false"
          :show-total="formatPaginationTotal"
          @change="handlePageChange"
        />
      </div>
    </a-card>
  </main>
</template>

<style scoped lang="less">
.annotation-task-page {
  min-width: 0;
}
.annotation-task-overview,
.annotation-task-content {
  border: 1px solid var(--dm-border-2);
  border-radius: 12px;
  background: var(--dm-bg-container);
  overflow: hidden;
}
.annotation-task-overview {
  box-shadow: 0 4px 16px rgb(31 56 88 / 4%);
}
.annotation-task-content {
  box-shadow: 0 4px 16px rgb(31 56 88 / 3%);
}
.annotation-task-hero,
.annotation-task-content {
  border: 0;
  border-radius: 0;
  box-shadow: none;
}
.annotation-task-hero {
  border-bottom: 0 !important;
}
.annotation-task-statistics {
  border-top: 0 !important;
}
.annotation-task-overview :deep(.ant-card) {
  border: 0 !important;
  box-shadow: none !important;
}
.annotation-task-hero :deep(.ant-card-body) {
  padding: 28px 32px 22px;
}
.annotation-task-eyebrow {
  color: var(--dm-primary);
  font-weight: 600;
}
.annotation-task-title {
  margin: 0;
  color: var(--dm-text);
}
.annotation-task-description,
.annotation-task-item-meta {
  color: var(--dm-text-3);
}
.annotation-task-hero-icon {
  color: var(--dm-primary);
  flex: 0 0 auto;
  font-size: 40px;
  opacity: 0.85;
}
.annotation-task-statistics {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
  padding: 0 32px 28px;
}
.annotation-task-stat-card {
  min-height: 92px;
  border: 0;
  border-radius: 10px;
}
.annotation-task-stat-card :deep(.ant-card-body) {
  padding: 16px 18px;
}
.annotation-task-stat-card--all {
  background: #eaf2ff;
}
.annotation-task-stat-card--quality {
  background: #f1eaff;
}
.annotation-task-stat-card--reworking {
  background: #fff1e4;
}
.annotation-task-stat-card--completed {
  background: #e8f7ef;
}
:global(html.theme-dark) .annotation-task-stat-card--all {
  background: #162b4a;
}
:global(html.theme-dark) .annotation-task-stat-card--quality {
  background: #30234a;
}
:global(html.theme-dark) .annotation-task-stat-card--reworking {
  background: #49301d;
}
:global(html.theme-dark) .annotation-task-stat-card--completed {
  background: #1f3a2a;
}
.annotation-task-stat-label {
  color: var(--dm-soft-card-text);
  font-size: 13px;
  font-weight: 600;
}
.annotation-task-stat-value {
  margin-top: 8px;
  color: var(--dm-soft-card-text);
  font-size: 28px;
  font-weight: 700;
  line-height: 1;
}
.annotation-task-toolbar {
  border-bottom: 1px solid var(--dm-border-2);
  min-height: 68px;
  padding: 12px 24px;
}
.annotation-task-toolbar :deep(.ant-tabs-nav) {
  margin: 0;
}
.annotation-task-toolbar :deep(.ant-tabs-nav::before) {
  display: none;
}
.annotation-task-toolbar :deep(.ant-tabs-nav-list) {
  gap: 4px;
  padding: 4px;
  border-radius: 9px;
  background: var(--dm-fill-4);
}
.annotation-task-toolbar :deep(.ant-tabs-tab) {
  margin: 0;
  padding: 8px 16px;
  border-radius: 7px;
  transition:
    color 0.2s,
    background 0.2s;
}
.annotation-task-toolbar :deep(.ant-tabs-tab-active) {
  background: var(--dm-primary);
}
.annotation-task-toolbar :deep(.ant-tabs-tab-active .ant-tabs-tab-btn) {
  color: var(--dm-text-bg);
}
.annotation-task-toolbar :deep(.ant-tabs-ink-bar) {
  display: none;
}
.annotation-task-search {
  width: min(280px, 100%);
}
.annotation-task-content :deep(.ant-card-body) {
  padding: 0;
}
.annotation-task-content :deep(.ant-list-header) {
  padding: 24px;
}
.annotation-task-content :deep(.ant-list-items) {
  border-top: 0;
}
.annotation-task-item {
  cursor: pointer;
  align-items: center;
  min-height: 84px;
  padding: 18px 24px;
  border-bottom: 1px solid var(--dm-border-2);
  transition: background 0.2s;
}
.annotation-task-item:last-child {
  border-bottom: 0;
}
.annotation-task-item:hover {
  background: var(--dm-item-hover-bg);
}
.annotation-task-item-icon {
  display: grid;
  width: 38px;
  height: 38px;
  margin-right: 16px;
  place-items: center;
  color: var(--dm-primary);
  background: var(--dm-primary-bg);
  border-radius: 10px;
  font-size: 17px;
}
.annotation-task-item-main {
  overflow: hidden;
}
.annotation-task-item-main strong {
  color: var(--dm-text);
  font-size: 15px;
  line-height: 1.4;
}
.annotation-task-item-meta {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.annotation-task-item-action {
  flex: 0 0 auto;
  padding-inline: 8px 0;
  color: var(--dm-link);
}
.annotation-task-pagination {
  border-top: 1px solid var(--dm-border-2);
  padding: 16px 24px;
}
@media (width <= 768px) {
  .annotation-task-hero :deep(.ant-card-body) {
    padding: 22px 20px 18px;
  }
  .annotation-task-statistics {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    padding: 0 20px 20px;
  }
  .annotation-task-toolbar {
    align-items: stretch;
    flex-direction: column;
    padding: 12px 16px 16px;
  }
  .annotation-task-search {
    width: 100%;
  }
}
</style>
