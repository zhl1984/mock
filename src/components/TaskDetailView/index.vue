<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import {
  LinkOutlined,
  SearchOutlined,
  SendOutlined,
} from "@ant-design/icons-vue";
import { message } from "ant-design-vue";
import { getTaskDetailApi } from "@/api/task";
import type {
  TaskDetailInfo,
  TaskDetailSampleFilter,
  TaskWorkStatus,
} from "@/api/task";
import { formatDate, formatThousands } from "@/utils/format";
import TaskSampleCard from "./TaskSampleCard.vue";

const props = defineProps<{ taskId?: string }>();

// 详情加载成功后抛出，供入口页按任务类型刷新面包屑末级标题。
const emit = defineEmits<{ loaded: [detail: TaskDetailInfo] }>();

const { t } = useI18n();

const detail = ref<TaskDetailInfo | null>(null);
const loading = ref(false);
const loadFailed = ref(false);

// 样本列表筛选（标签页 + 名称关键词 + 分页）当前均为前端本地行为，mock 数据一次返回。
const activeTab = ref<TaskDetailSampleFilter>("all");
const keyword = ref("");
const samplePage = ref(1);
const SAMPLE_PAGE_SIZE = 10;

/** taskId 缺失（使用方数据异常）时展示空态，不发起请求。 */
const showEmpty = computed(() => !props.taskId);

/** 状态标签样式与 ProjectTaskView 的任务列表保持一致。 */
const statusTagClasses: Record<TaskWorkStatus, string> = {
  pending: "dm-tag-4",
  inProgress: "dm-tag-2",
  completed: "dm-tag-3",
};

/** 标签页选项：key 与筛选口径一一对应，文案走国际化。 */
const sampleTabs: { key: TaskDetailSampleFilter; labelKey: string }[] = [
  { key: "all", labelKey: "taskManagement.taskDetail.samples.tabs.all" },
  {
    key: "submitted",
    labelKey: "taskManagement.taskDetail.samples.tabs.submitted",
  },
  {
    key: "unsubmitted",
    labelKey: "taskManagement.taskDetail.samples.tabs.unsubmitted",
  },
  { key: "rework", labelKey: "taskManagement.taskDetail.samples.tabs.rework" },
  { key: "ai", labelKey: "taskManagement.taskDetail.samples.tabs.ai" },
];

/**
 * 判断样本是否命中标签页口径：已提交/未提交按提交状态，
 * 待返修按问题数大于 0，AI标注按 AI 标注数大于 0（设计稿口径假设）。
 */
function isTabMatched(
  sample: TaskDetailInfo["samples"][number],
  tab: TaskDetailSampleFilter,
): boolean {
  if (tab === "submitted") return sample.status === "submitted";
  if (tab === "unsubmitted") return sample.status === "unsubmitted";
  if (tab === "rework") return sample.issueCount > 0;
  if (tab === "ai") return sample.aiCount > 0;
  return true;
}

/** 按标签页与关键词过滤后的样本列表。 */
const filteredSamples = computed(() => {
  const samples = detail.value?.samples ?? [];
  const trimmedKeyword = keyword.value.trim();
  return samples.filter((sample) => {
    const keywordMatched =
      !trimmedKeyword || sample.name.includes(trimmedKeyword);
    return keywordMatched && isTabMatched(sample, activeTab.value);
  });
});

/** 当前页样本（前端分页）。 */
const pagedSamples = computed(() => {
  const start = (samplePage.value - 1) * SAMPLE_PAGE_SIZE;
  return filteredSamples.value.slice(start, start + SAMPLE_PAGE_SIZE);
});

/** 分页总数随筛选结果变化。 */
const sampleTotal = computed(() => filteredSamples.value.length);

/** 加载任务详情；失败保留空数据并进入可重试状态。 */
async function loadDetail() {
  if (showEmpty.value) return;
  loading.value = true;
  loadFailed.value = false;
  try {
    const result = await getTaskDetailApi(props.taskId ?? "");
    detail.value = result;
    // 重置筛选与分页，避免上一个任务的残留条件影响展示。
    activeTab.value = "all";
    keyword.value = "";
    samplePage.value = 1;
    emit("loaded", result);
  } catch {
    loadFailed.value = true;
  } finally {
    loading.value = false;
  }
}

/** 失败重试。 */
function handleRetry() {
  void loadDetail();
}

/** 审核记录跳转待接口接入，先占位提示。 */
function handleReviewRecords() {
  message.info(t("taskManagement.taskDetail.feedback.actionPending"));
}

/** 进入工作台待接口接入（需设计器编码与样本定位参数），先占位提示。 */
function handleEnterWorkbench() {
  message.info(t("taskManagement.taskDetail.feedback.actionPending"));
}

/** 提交任务待接口接入，先占位提示。 */
function handleSubmitTask() {
  message.info(t("taskManagement.taskDetail.feedback.actionPending"));
}

/** 翻页仅切换前端分页窗口。 */
function handleSamplePageChange(page: number) {
  samplePage.value = page;
}

/** 使用统一文案展示当前样本范围和总数。 */
function formatSamplePaginationTotal(total: number, range: [number, number]) {
  return t("taskManagement.taskDetail.samples.paginationTotal", {
    start: range[0],
    end: range[1],
    total,
  });
}

// 标签页或关键词变化后回到第一页，翻页保留筛选条件。
watch([activeTab, keyword], () => {
  samplePage.value = 1;
});

// 同一组件切换任务时重新加载详情。
watch(
  () => props.taskId,
  (nextTaskId, previousTaskId) => {
    if (nextTaskId && nextTaskId !== previousTaskId) {
      void loadDetail();
    }
  },
);

onMounted(() => {
  void loadDetail();
});

defineExpose({ refresh: loadDetail });
</script>

<template>
  <main class="task-detail-view">
    <a-empty
      v-if="showEmpty"
      class="tdv-state"
      :description="t('taskManagement.taskDetail.emptyTask')"
    />
    <template v-else>
      <a-spin v-if="loading" class="tdv-state" />
      <a-result
        v-else-if="loadFailed"
        class="tdv-state"
        status="warning"
        :title="t('taskManagement.taskDetail.loadFailed')"
      >
        <template #extra>
          <a-button @click="handleRetry">{{
            t("projectManagement.modal.retry")
          }}</a-button>
        </template>
      </a-result>
      <template v-else-if="detail">
        <!-- 任务信息卡：名称 + 状态标签在头部，右侧放置操作按钮 -->
        <a-card :bordered="false" class="tdv-card">
          <template #title>
            <div class="tdv-head">
              <h1 class="tdv-name font-xxl">{{ detail.name }}</h1>
              <a-tag :class="statusTagClasses[detail.status]">{{
                t(`taskManagement.projectTask.status.${detail.status}`)
              }}</a-tag>
            </div>
          </template>
          <template #extra>
            <div class="tdv-actions">
              <a-button type="link" @click="handleReviewRecords">{{
                t("taskManagement.taskDetail.actions.reviewRecords")
              }}</a-button>
              <a-button @click="handleEnterWorkbench">
                <LinkOutlined />
                {{ t("taskManagement.taskDetail.actions.workbench") }}
              </a-button>
              <a-button class="tdv-submit-button" @click="handleSubmitTask">
                <SendOutlined />
                {{ t("taskManagement.taskDetail.actions.submit") }}
              </a-button>
            </div>
          </template>
          <div class="tdv-fields">
            <div class="tdv-field">
              <span class="tdv-field-label">{{
                t("taskManagement.taskDetail.fields.projectCode")
              }}</span>
              <span class="tdv-field-value">{{
                detail.projectCode || "--"
              }}</span>
            </div>
            <div v-if="detail.batchNo !== null" class="tdv-field">
              <span class="tdv-field-label">{{
                t("taskManagement.taskDetail.fields.batch")
              }}</span>
              <span class="tdv-field-value">{{
                t("taskManagement.taskDetail.fields.batchValue", {
                  count: detail.batchNo,
                })
              }}</span>
            </div>
            <div class="tdv-field">
              <span class="tdv-field-label">{{
                t("taskManagement.taskDetail.fields.assignee")
              }}</span>
              <span class="tdv-field-value">{{
                detail.assigneeName ??
                t("taskManagement.taskDetail.fields.unassigned")
              }}</span>
            </div>
            <div class="tdv-field">
              <span class="tdv-field-label">{{
                t("taskManagement.taskDetail.fields.sampleCount")
              }}</span>
              <span class="tdv-field-value"
                >{{ formatThousands(detail.sampleCount, 0) }}
                {{ t("taskManagement.taskDetail.fields.sampleUnit") }}</span
              >
            </div>
            <div class="tdv-field">
              <span class="tdv-field-label">{{
                t("taskManagement.taskDetail.fields.startedAt")
              }}</span>
              <span class="tdv-field-value">{{
                formatDate(detail.startedAt)
              }}</span>
            </div>
            <div class="tdv-field">
              <span class="tdv-field-label">{{
                t("taskManagement.taskDetail.fields.deadlineAt")
              }}</span>
              <span class="tdv-field-value">{{
                formatDate(detail.deadlineAt)
              }}</span>
            </div>
          </div>
        </a-card>

        <!-- 样本列表卡：标题、标签页、搜索同行，下方为样本卡片网格与分页 -->
        <a-card :bordered="false" class="tdv-card m-t-16">
          <div class="tdv-samples-toolbar">
            <h2 class="tdv-section-title font-md">
              {{ t("taskManagement.taskDetail.samples.title") }}
            </h2>
            <div class="tdv-toolbar-right">
              <a-tabs v-model:active-key="activeTab" class="tdv-tabs">
                <a-tab-pane
                  v-for="tab in sampleTabs"
                  :key="tab.key"
                  :tab="t(tab.labelKey)"
                />
              </a-tabs>
              <a-input
                v-model:value="keyword"
                class="tdv-search"
                :placeholder="
                  t('taskManagement.taskDetail.samples.searchPlaceholder')
                "
                allow-clear
              >
                <template #suffix>
                  <SearchOutlined class="tdv-search-icon" />
                </template>
              </a-input>
            </div>
          </div>
          <div class="tdv-sample-grid">
            <TaskSampleCard
              v-for="sample in pagedSamples"
              :key="sample.id"
              :sample="sample"
            />
          </div>
          <a-empty
            v-if="sampleTotal === 0"
            :description="t('taskManagement.taskDetail.samples.empty')"
          />
          <div
            v-if="sampleTotal > 0"
            class="tdv-pagination flex justify-end m-t-16"
          >
            <a-pagination
              :current="samplePage"
              :page-size="SAMPLE_PAGE_SIZE"
              :total="sampleTotal"
              :show-size-changer="false"
              :show-total="formatSamplePaginationTotal"
              @change="handleSamplePageChange"
            />
          </div>
        </a-card>
      </template>
    </template>
  </main>
</template>

<style scoped lang="less">
.task-detail-view {
  min-width: 0;
}
.tdv-state {
  display: flex;
  padding: 48px 0;
  align-items: center;
  justify-content: center;
}
.tdv-card {
  border: 1px solid var(--dm-border-2);
  border-radius: 8px;
  background: var(--dm-bg-container);
}
.tdv-card :deep(.ant-card-head) {
  min-height: 0;
  padding: 20px 20px 0;
  border-bottom: 0;
}
.tdv-card :deep(.ant-card-head-title) {
  padding: 0;
}
.tdv-card > :deep(.ant-card-body) {
  padding: 18px 20px 20px;
}
.tdv-head {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  min-width: 0;
}
.tdv-name {
  margin: 0;
  color: var(--dm-text);
}
.tdv-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
}
// 提交按钮沿用设计稿绿色实心样式，与旧版任务详情页保持一致。
.tdv-submit-button {
  background: #3fd98e;
  border-color: #3fd98e;
  color: #fff;
}
.tdv-fields {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px 32px;
  padding: 8px 0 4px;
}
.tdv-field {
  display: flex;
  gap: 16px;
  align-items: baseline;
  min-width: 0;
}
.tdv-field-label {
  flex: 0 0 auto;
  min-width: 72px;
  color: var(--dm-text-3);
}
.tdv-field-value {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
  color: var(--dm-text);
}
.tdv-section-title {
  margin: 0;
  overflow: hidden;
  color: var(--dm-text);
  font-weight: 600;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.tdv-samples-toolbar {
  display: flex;
  gap: 16px;
  align-items: center;
  justify-content: space-between;
}
// 标签页与搜索框作为一组靠右排布。
.tdv-toolbar-right {
  display: flex;
  gap: 16px;
  align-items: center;
  justify-content: flex-end;
  min-width: 0;
}
.tdv-tabs {
  min-width: 0;
  // 标签页仅作筛选入口，隐藏空内容区避免多余留白；未选中文字用主题令牌保证深浅主题一致。
  :deep(.ant-tabs-content-holder) {
    display: none;
  }
  :deep(.ant-tabs-nav) {
    margin-bottom: 0;
  }
  :deep(.ant-tabs-tab) {
    padding: 8px 0;
    color: var(--dm-text-2);
    font-size: 0.14rem;
  }
  // 选中项由主题主色着色，字重略提升以强化当前筛选。
  :deep(.ant-tabs-tab-active .ant-tabs-tab-btn) {
    font-weight: 500;
  }
}
.tdv-search {
  flex: 0 0 240px;
  width: 240px;
}
.tdv-search-icon {
  color: var(--dm-text-3);
}
.tdv-sample-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: 16px;
  margin-top: 16px;
}
.tdv-pagination {
  min-height: 32px;
}
@media (width <= 768px) {
  .tdv-fields {
    grid-template-columns: 1fr;
  }
  .tdv-samples-toolbar {
    flex-direction: column;
    align-items: stretch;
  }
  .tdv-toolbar-right {
    flex-wrap: wrap;
  }
  .tdv-search {
    flex-basis: auto;
    width: 100%;
  }
}
</style>
