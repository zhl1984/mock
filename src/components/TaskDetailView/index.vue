<script setup lang="ts">
import { DEFAULT_EMPTY_TEXT } from "@/constants/format";
import { computed, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import {
  CheckCircleOutlined,
  CloseCircleOutlined,
  LinkOutlined,
  SearchOutlined,
  SendOutlined,
} from "@ant-design/icons-vue";
import { message } from "ant-design-vue";
import {
  approveTaskApi,
  getTaskDetailApi,
  rejectTaskApi,
  submitTaskApi,
} from "@/api/task";
import type {
  TaskDetailInfo,
  TaskDetailSample,
  TaskDetailSampleStatus,
  TaskWorkStatus,
} from "@/api/task";
import { goToScenarioWorkbench } from "@/utils/common";
import { formatDate, formatThousands } from "@/utils/format";
import TaskSampleCard from "./TaskSampleCard.vue";

const props = defineProps<{ taskId?: string }>();

// 详情加载成功后抛出，供入口页按任务类型刷新面包屑末级标题。
const emit = defineEmits<{ loaded: [detail: TaskDetailInfo] }>();

const { t } = useI18n();
const route = useRoute();
const router = useRouter();

const detail = ref<TaskDetailInfo | null>(null);
const loading = ref(false);
const listLoading = ref(false);
const openingWorkbench = ref(false);

// 样本列表为服务端分页：标签页、关键词与页码变化均触发重新查询。
const activeTab = ref<SampleTabKey>("all");
const keyword = ref("");
const samplePage = ref(1);
const sampleTotal = ref(0);
const SAMPLE_PAGE_SIZE = 10;
// 过期响应序号：任务切换或连续翻页时丢弃旧请求结果。
let detailRequestSeq = 0;

/** taskId 缺失（使用方数据异常）时展示空态，不发起请求。 */
const showEmpty = computed(() => !props.taskId);

/** 状态标签样式与 ProjectTaskView 的任务列表保持一致。 */
const statusTagClasses: Record<TaskWorkStatus, string> = {
  pending: "dm-tag-4",
  inProgress: "dm-tag-2",
  completed: "dm-tag-3",
};

/** 详情头部状态文案：审核任务进行中展示「审核中」，其余与任务列表一致。 */
const statusLabel = computed(() => {
  const current = detail.value;
  if (current?.type === "review" && current.status === "inProgress") {
    return t("taskManagement.projectTask.status.reviewing");
  }
  return t(`taskManagement.projectTask.status.${current?.status ?? "pending"}`);
});

/** 样本标签页键：全部、AI 标注来源与各样本状态。 */
type SampleTabKey = TaskDetailSampleStatus | "all" | "ai";

/** 标签页集合随任务类型变化：审核任务按审核状态，标注任务含 AI 标注来源。 */
const sampleTabs = computed<{ key: SampleTabKey; labelKey: string }[]>(() => {
  const tabs: { key: SampleTabKey; labelKey: string }[] = [
    { key: "all", labelKey: "taskManagement.taskDetail.samples.tabs.all" },
  ];
  if (detail.value?.type === "review") {
    // 审核任务按设计稿顺序：全部、已审核、未审核、返修审核。
    tabs.push(
      {
        key: "reviewed",
        labelKey: "taskManagement.taskDetail.samples.tabs.reviewed",
      },
      {
        key: "unreviewed",
        labelKey: "taskManagement.taskDetail.samples.tabs.unreviewed",
      },
      {
        key: "reworkReview",
        labelKey: "taskManagement.taskDetail.samples.tabs.reworkReview",
      },
    );
    return tabs;
  }
  // 标注任务按设计稿顺序：全部、已提交、未提交、待返修、AI标注。
  tabs.push(
    {
      key: "submitted",
      labelKey: "taskManagement.taskDetail.samples.tabs.submitted",
    },
    {
      key: "unsubmitted",
      labelKey: "taskManagement.taskDetail.samples.tabs.unsubmitted",
    },
    {
      key: "reworking",
      labelKey: "taskManagement.taskDetail.samples.tabs.rework",
    },
    { key: "ai", labelKey: "taskManagement.taskDetail.samples.tabs.ai" },
  );
  return tabs;
});

/** 当前页样本（服务端分页返回）。 */
const samples = computed(() => detail.value?.samples ?? []);

/** 按当前标签页、关键词与页码加载详情与样本分页；过期响应直接丢弃。 */
async function loadDetail() {
  if (showEmpty.value) return;
  const requestSeq = ++detailRequestSeq;
  // 首次加载整页 spin；翻页与筛选仅对样本列表展示 loading。
  const isFirstLoad = detail.value === null;
  if (isFirstLoad) {
    loading.value = true;
  } else {
    listLoading.value = true;
  }
  try {
    const result = await getTaskDetailApi(props.taskId ?? "", {
      pageNo: samplePage.value,
      pageSize: SAMPLE_PAGE_SIZE,
      ...(keyword.value.trim() ? { keyword: keyword.value.trim() } : {}),
      // AI 标注来源查询按约定清空状态参数，其余标签页按样本状态查询。
      ...(activeTab.value === "ai"
        ? { source: "ai" as const }
        : activeTab.value === "all"
          ? {}
          : { status: activeTab.value }),
    });
    if (requestSeq === detailRequestSeq) {
      detail.value = result;
      sampleTotal.value = result.sampleTotal;
      emit("loaded", result);
    }
  } catch (error: unknown) {
    // 失败仅弹出错误提示，不用占位组件填充页面：首次加载详情区保持空白，翻页与筛选失败保留当前数据。
    if (requestSeq !== detailRequestSeq) return;
    message.error(
      error instanceof Error
        ? error.message
        : t("taskManagement.taskDetail.loadFailed"),
    );
  } finally {
    if (requestSeq === detailRequestSeq) {
      loading.value = false;
      listLoading.value = false;
    }
  }
}

/** 跳转审核记录页：按当前入口推导目标路由，携带任务类型供记录页面包屑展示。 */
function handleReviewRecords() {
  const query = detail.value?.type ? { type: detail.value.type } : undefined;
  if (route.name === "project-task-detail-v2") {
    void router.push({
      name: "project-task-review-records",
      params: { id: route.params.id, taskId: route.params.taskId },
      query,
    });
    return;
  }
  void router.push({
    name: "task-management-review-records",
    params: { id: route.params.id, taskId: route.params.taskId },
    query,
  });
}

/**
 * 打开场景工作台并定位到指定样本。
 * 缺少设计器编码时提示失败；缺少样本时交由公共方法定位。
 */
async function openWorkbench(sample?: TaskDetailSample) {
  const current = detail.value;
  if (!current?.id || !current.designerCode) {
    message.warning(t("taskManagement.taskDetail.feedback.workbenchFailed"));
    return;
  }
  await goToScenarioWorkbench(current.designerCode, {
    taskId: current.id,
    itemId: sample?.itemId,
    taskType: current.type,
    status: current.status,
    // 直接传样本业务状态，待返修由 reworking 决定 mode=re。
    sampleStatus: sample?.status,
  });
}

/** 顶部按钮传入当前页首个样本，并防止默认样本查询期间重复点击。 */
async function handleEnterWorkbench() {
  if (openingWorkbench.value) return;
  openingWorkbench.value = true;
  try {
    await openWorkbench(samples.value[0]);
  } finally {
    openingWorkbench.value = false;
  }
}

/** 点击样本卡片时定位到该样本。 */
function handleOpenSample(sample: TaskDetailSample) {
  void openWorkbench(sample);
}

/** 提交中标记：防止重复提交，按钮同步 loading。 */
const submitting = ref(false);

/** 审核操作进行中标记：驳回/通过互斥，防止重复提交。 */
const reviewing = ref(false);
/** 当前进行中的审核操作：控制对应按钮独立 loading。 */
const reviewingAction = ref<"reject" | "approve" | null>(null);

/** 审核成功/失败的提示文案键：按操作类型区分。 */
const REVIEW_FEEDBACK_KEYS = {
  reject: {
    success: "taskManagement.taskDetail.feedback.reviewRejectSuccess",
    failed: "taskManagement.taskDetail.feedback.reviewRejectFailed",
  },
  approve: {
    success: "taskManagement.taskDetail.feedback.reviewApproveSuccess",
    failed: "taskManagement.taskDetail.feedback.reviewApproveFailed",
  },
} as const;

/** 已完成任务生产已结束，不允许再次提交。 */
const isSubmitDisabled = computed(() => detail.value?.status === "completed");

/** 提交成功后返回来源项目任务列表；按当前入口路由推导，直达地址也能正确返回。 */
function backToTaskList() {
  if (route.name === "project-task-detail-v2") {
    void router.push({
      name: "project-task-v2",
      params: { id: route.params.id },
    });
    return;
  }
  void router.push({
    name: "task-management-project-task",
    params: { id: route.params.id },
  });
}

/**
 * 提交任务：调用真实提交接口。
 * 业务规则：成功提示「任务提交成功」并返回来源项目任务列表；
 * 失败提示后端业务消息并停留当前详情页，保留浏览状态便于重试。
 */
async function handleSubmitTask() {
  const current = detail.value;
  // 提交中或已完成任务不重复提交；任务 ID 异常按提交失败提示处理。
  if (!current || submitting.value || isSubmitDisabled.value) return;
  const taskId = Number(current.id);
  if (!Number.isSafeInteger(taskId)) {
    message.error(t("taskManagement.taskDetail.feedback.submitFailed"));
    return;
  }
  submitting.value = true;
  try {
    await submitTaskApi(taskId);
    message.success(t("taskManagement.taskDetail.feedback.submitSuccess"));
    backToTaskList();
  } catch (error) {
    message.error(
      error instanceof Error
        ? error.message
        : t("taskManagement.taskDetail.feedback.submitFailed"),
    );
  } finally {
    submitting.value = false;
  }
}

/**
 * 审核驳回与审核通过：调用真实审核接口。
 * 业务规则：成功提示并返回来源项目任务列表（与提交一致）；
 * 失败提示后端业务消息并停留当前详情页，保留浏览状态便于重试。
 */
async function handleReviewTask(action: "reject" | "approve") {
  const current = detail.value;
  // 审核中不重复提交；任务 ID 异常按审核失败提示处理。
  if (!current || reviewing.value) return;
  const taskId = Number(current.id);
  if (!Number.isSafeInteger(taskId)) {
    message.error(t(REVIEW_FEEDBACK_KEYS[action].failed));
    return;
  }
  reviewing.value = true;
  reviewingAction.value = action;
  try {
    if (action === "reject") {
      await rejectTaskApi(taskId);
    } else {
      await approveTaskApi(taskId);
    }
    message.success(t(REVIEW_FEEDBACK_KEYS[action].success));
    backToTaskList();
  } catch (error) {
    message.error(
      error instanceof Error
        ? error.message
        : t(REVIEW_FEEDBACK_KEYS[action].failed),
    );
  } finally {
    reviewing.value = false;
    reviewingAction.value = null;
  }
}

/** 审核驳回：点击后走统一审核处理，对应按钮独立 loading。 */
function handleReviewReject() {
  void handleReviewTask("reject");
}

/** 审核通过：点击后走统一审核处理，对应按钮独立 loading。 */
function handleReviewApprove() {
  void handleReviewTask("approve");
}

/** 标签页切换后回到第一页重新查询。 */
function handleTabChange() {
  samplePage.value = 1;
  void loadDetail();
}

/** 回车或清除关键词后回到第一页重新查询。 */
function handleSearch() {
  samplePage.value = 1;
  void loadDetail();
}

/** 翻页后按服务端分页重新查询。 */
function handleSamplePageChange(page: number) {
  samplePage.value = page;
  void loadDetail();
}

/** 使用统一文案展示当前样本范围和总数。 */
function formatSamplePaginationTotal(total: number, range: [number, number]) {
  return t("taskManagement.taskDetail.samples.paginationTotal", {
    start: range[0],
    end: range[1],
    total,
  });
}

// 同一组件切换任务时复位筛选与分页并重新加载详情。
watch(
  () => props.taskId,
  (nextTaskId, previousTaskId) => {
    if (nextTaskId && nextTaskId !== previousTaskId) {
      activeTab.value = "all";
      keyword.value = "";
      samplePage.value = 1;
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
      <!-- 加载中展示整页 spin；失败仅弹出错误提示，详情区保持空白、不渲染占位组件。 -->
      <a-spin v-if="loading" class="tdv-state" />
      <template v-else-if="detail">
        <!-- 任务信息卡：名称 + 状态标签在头部，右侧放置操作按钮 -->
        <a-card :bordered="false" class="tdv-card">
          <template #title>
            <div class="tdv-head">
              <h1 class="tdv-name font-xxl">{{ detail.name }}</h1>
              <a-tag :class="statusTagClasses[detail.status]">{{
                statusLabel
              }}</a-tag>
            </div>
          </template>
          <template #extra>
            <div class="tdv-actions">
              <a-button type="link" @click="handleReviewRecords">{{
                t("taskManagement.taskDetail.actions.reviewRecords")
              }}</a-button>
              <!-- 审核任务操作区：审核驳回/审核通过（功能待接口接入）。 -->
              <a-button
                v-if="detail.type === 'review'"
                danger
                type="primary"
                :loading="reviewingAction === 'reject'"
                :disabled="reviewing"
                @click="handleReviewReject"
              >
                <CloseCircleOutlined />
                {{ t("taskManagement.taskDetail.actions.reviewReject") }}
              </a-button>
              <a-button
                v-if="detail.type === 'review'"
                class="tdv-approve-button"
                :loading="reviewingAction === 'approve'"
                :disabled="reviewing"
                @click="handleReviewApprove"
              >
                <CheckCircleOutlined />
                {{ t("taskManagement.taskDetail.actions.reviewApprove") }}
              </a-button>
              <!-- 进入工作台为该区主操作，按设计稿使用主色按钮。 -->
              <a-button
                v-if="detail.type !== 'review'"
                type="primary"
                :loading="openingWorkbench"
                @click="handleEnterWorkbench"
              >
                <LinkOutlined />
                {{ t("taskManagement.taskDetail.actions.workbench") }}
              </a-button>
              <a-button
                v-if="detail.type !== 'review'"
                class="tdv-submit-button"
                :loading="submitting"
                :disabled="isSubmitDisabled"
                @click="handleSubmitTask"
              >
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
                detail.projectCode || DEFAULT_EMPTY_TEXT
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
              <a-tabs
                v-model:active-key="activeTab"
                class="tdv-tabs"
                @change="handleTabChange"
              >
                <a-tab-pane
                  v-for="tab in sampleTabs"
                  :key="tab.key"
                  :tab="t(tab.labelKey)"
                />
              </a-tabs>
              <DmInput
                v-model:value="keyword"
                size="large"
                class="tdv-search"
                :placeholder="
                  t('taskManagement.taskDetail.samples.searchPlaceholder')
                "
                allow-clear
                @clear="handleSearch"
                @press-enter="handleSearch"
              >
                <template #prefix><SearchOutlined /></template>
              </DmInput>
            </div>
          </div>
          <a-spin :spinning="listLoading">
            <div class="tdv-sample-grid">
              <TaskSampleCard
                v-for="sample in samples"
                :key="sample.id"
                :sample="sample"
                :task-type="detail.type"
                @open="handleOpenSample"
              />
            </div>
            <a-empty
              v-if="sampleTotal === 0"
              :description="t('taskManagement.taskDetail.samples.empty')"
            />
          </a-spin>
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
// 提交与审核通过与设计稿一致使用绿色实心样式；审核驳回用 danger 主色按钮。
.tdv-submit-button,
.tdv-approve-button {
  background: #3fd98e;
  border-color: #3fd98e;
  color: #fff;
}

/* 悬浮/按下仅提亮背景，文字与边框保持绿色，不跟随 antd 默认按钮变蓝。 */
.tdv-submit-button:not(:disabled):hover,
.tdv-submit-button:not(:disabled):active,
.tdv-approve-button:not(:disabled):hover,
.tdv-approve-button:not(:disabled):active {
  background: #5ee2a2;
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
  // 工具栏中标签页宽度余量充足（窄屏时整组换行铺满），antd 会因选中字重变化或
  // 亚像素累计把末个标签误判为溢出而显示「...」扩展；这里隐藏扩展按钮，标签展示不受影响。
  :deep(.ant-tabs-nav-operations) {
    display: none;
  }
  :deep(.ant-tabs-tab) {
    padding: 8px 0;
    color: var(--dm-text-2);
    font-size: 0.14rem;
  }
}
.tdv-search {
  flex: 0 0 240px;
  width: 240px;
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
