<script setup lang="ts">
import {
  computed,
  h,
  inject,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from "vue";
import { useRoute, useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import {
  CheckCircleOutlined,
  CheckSquareOutlined,
  CloseCircleOutlined,
  ExclamationCircleOutlined,
  LinkOutlined,
  SendOutlined,
} from "@ant-design/icons-vue";
import { message, Modal } from "ant-design-vue";
import type { DmTableColumn } from "@/components/Table/types";

import {
  ANNOTATION_TASK_SAMPLE_DEFAULT_PAGE_SIZE,
  completeIterativeAnnotationTaskApi,
  getAnnotationTaskDetailApi,
  getAnnotationTaskQualityRecordsApi,
  getAnnotationTaskValidationRecordsApi,
  submitAnnotationTaskQualityApi,
} from "@/api/annotation-task";
import type {
  AnnotationTaskDetail,
  AnnotationTaskQualityRecord,
  AnnotationTaskSample,
  AnnotationTaskValidationRecord,
} from "../types";
import SampleCard from "../components/SampleCard.vue";
import { getTaskStatusTagStyle } from "../utils";
import { formatDate, formatDateTime } from "@/utils/format";
import { goToScenarioWorkbench } from "@/utils/common";
import {
  MAIN_LAYOUT_BREADCRUMB,
  type MainLayoutBreadcrumbSetter,
} from "@/constants/inject";
import {
  applyProjectTaskReviewDecision,
  submitProjectAnnotationTask,
} from "@/views/task-management/project-task-mock";

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const setLayoutPath = inject<MainLayoutBreadcrumbSetter>(
  MAIN_LAYOUT_BREADCRUMB,
);
const isProjectTaskDetail = computed(
  () =>
    route.name === "project-task-annotation-detail" ||
    route.name === "project-management-task-annotation-detail" ||
    route.name === "project-task-review-detail" ||
    route.name === "project-management-task-review-detail",
);
const isReviewTaskDetail = computed(
  () =>
    route.name === "project-task-review-detail" ||
    route.name === "project-management-task-review-detail",
);
const taskId = computed(() =>
  isProjectTaskDetail.value
    ? String(route.params.taskId ?? "")
    : String(route.params.id ?? ""),
);
const detail = ref<AnnotationTaskDetail | null>(null);
const samples = ref<AnnotationTaskSample[]>([]);
const samplePage = ref(1);
const sampleTotal = ref(0);
const qualityRecords = ref<AnnotationTaskQualityRecord[]>([]);
const qualityRecordTotal = ref(0);
const qualityDrawerOpen = ref(false);
const sampleSearch = ref("");
type SampleFilter = "all" | "labeled" | "unlabeled" | "rework" | "ai";
const sampleFilter = ref<SampleFilter>("all");
const loading = ref(true);
const loadFailed = ref(false);
const actionLoading = ref(false);
const detailStatusText = computed(() =>
  isReviewTaskDetail.value
    ? t("annotationTask.detail.reviewingStatus")
    : t(`annotationTask.status.${detail.value?.status ?? "annotating"}`),
);

type ValidationRecordTableRow = AnnotationTaskValidationRecord & {
  recordNo: number;
};

function filterIssueQualityRecords(
  records: AnnotationTaskQualityRecord[],
): AnnotationTaskQualityRecord[] {
  return records
    .map((record) => ({
      ...record,
      samples: record.samples.filter(
        (sample) => sample.issueCount > 0 || sample.issueLevel !== "none",
      ),
    }))
    .filter((record) => record.result === "failed" && record.samples.length);
}

function getQualitySampleComment(sample: AnnotationTaskSample): string {
  return (
    sample.issueSummary ??
    sample.issueDetail?.comment ??
    sample.issues?.[0]?.comment ??
    t("annotationTask.detail.noIssue")
  );
}

const validationTableRows = computed<ValidationRecordTableRow[]>(() =>
  (detail.value?.validationRecords ?? []).map((record, index) => ({
    ...record,
    recordNo: index + 1,
  })),
);

const validationColumns = computed<DmTableColumn<ValidationRecordTableRow>[]>(
  () => [
    { title: "记录序号", dataIndex: "recordNo", key: "recordNo", width: 120 },
    { title: "校验时间", dataIndex: "submittedAt", key: "submittedAt" },
    { title: "校验结果", dataIndex: "result", key: "result", width: 120 },
  ],
);

const qualityColumns = computed(() => [
  { title: "记录序号", dataIndex: "recordNo", key: "recordNo", width: 120 },
  { title: "提交人", dataIndex: "submitterName", key: "submitterName" },
  { title: "质检人", dataIndex: "inspectorName", key: "inspectorName" },
  { title: "质检时间", dataIndex: "submittedAt", key: "submittedAt" },
  { title: "质检结果", dataIndex: "result", key: "result", width: 120 },
]);

const qualityTableRows = computed(() =>
  qualityRecords.value.map((record, index) => ({
    ...record,
    recordNo: index + 1,
  })),
);

/** 为任务管理三级页面提供与截图一致的前端设计数据，不调用标注任务接口。 */
function createProjectTaskMockDetail(): AnnotationTaskDetail {
  const projectCode = String(route.params.projectId ?? "PJ202609230001");
  return {
    id: taskId.value,
    projectCode,
    designerCode: "CT_DESIGNER",
    displayName: isReviewTaskDetail.value
      ? "医学影像人工标注5·第1批审核任务"
      : "医学影像人工标注5·第1批常规任务",
    taskType: "NORMAL",
    batchNo: 1,
    iterationId: null,
    iterationNo: null,
    status: "annotating",
    annotatorId: 1,
    assigneeName: "标注员A",
    sampleCount: 6,
    startedAt: "2026-09-23",
    deadlineAt: "2026-09-30",
    samples: Array.from({ length: 6 }, (_, index) => ({
      id: `project-sample-${index + 1}`,
      code: `#${index + 1}`,
      name: `样本${index + 1}`,
      status: "completed" as const,
      issueLevel:
        index === 2 || index === 3
          ? ("suggestion" as const)
          : index === 4
            ? ("mustFix" as const)
            : ("none" as const),
      issueCount: isReviewTaskDetail.value
        ? index === 2 || index === 3 || index === 4
          ? 3
          : 0
        : index === 2 || index === 3 || index === 4
          ? 1
          : 0,
      issueSummary:
        index === 2
          ? "车牌区域未完整框选"
          : index === 3
            ? "车辆框选范围存在偏移"
            : index === 4
              ? "车身属性未完成审核"
              : undefined,
    })),
    validationRecords: [],
  };
}

const sampleFilters = computed(() => [
  { key: "all" as const, label: t("annotationTask.detail.sampleFilters.all") },
  {
    key: "labeled" as const,
    label: t(
      isReviewTaskDetail.value
        ? "annotationTask.detail.sampleFilters.reviewed"
        : "annotationTask.detail.sampleFilters.labeled",
    ),
  },
  {
    key: "unlabeled" as const,
    label: t(
      isReviewTaskDetail.value
        ? "annotationTask.detail.sampleFilters.unreviewed"
        : "annotationTask.detail.sampleFilters.unlabeled",
    ),
  },
  {
    key: "rework" as const,
    label: t(
      isReviewTaskDetail.value
        ? "annotationTask.detail.sampleFilters.reviewRework"
        : "annotationTask.detail.sampleFilters.rework",
    ),
  },
  ...(isReviewTaskDetail.value
    ? []
    : [
        {
          key: "ai" as const,
          label: t("annotationTask.detail.sampleFilters.ai"),
        },
      ]),
]);

const displayedSamples = computed(() => {
  const keyword = sampleSearch.value.trim().toLowerCase();
  return samples.value.filter((sample) => {
    const matchesKeyword =
      !keyword || sample.name.toLowerCase().includes(keyword);
    const matchesFilter =
      sampleFilter.value === "all" ||
      (sampleFilter.value === "labeled" &&
        (isReviewTaskDetail.value
          ? sample.issueLevel === "none"
          : sample.issueLevel !== "none")) ||
      (sampleFilter.value === "unlabeled" &&
        (isReviewTaskDetail.value
          ? sample.issueLevel !== "none"
          : sample.issueLevel === "none")) ||
      (sampleFilter.value === "rework" && sample.issueLevel === "mustFix") ||
      (sampleFilter.value === "ai" && sample.issueLevel === "suggestion");
    return matchesKeyword && matchesFilter;
  });
});

/** 加载详情顶部及记录信息。 */
async function loadDetail() {
  loading.value = true;
  loadFailed.value = false;
  // 切换任务后先清除旧标题，避免加载失败时保留上一任务名称。
  route.meta.title = undefined;
  try {
    if (isProjectTaskDetail.value) {
      const mockDetail = createProjectTaskMockDetail();
      detail.value = mockDetail;
      qualityRecords.value = filterIssueQualityRecords([
        {
          id: "project-quality-1",
          result: "failed",
          submittedAt: "2026-08-04 18:30:26",
          submitterName: "许安",
          inspectorName: "韩真",
          samples: [mockDetail.samples[3]!],
        },
        {
          id: "project-quality-2",
          result: "failed",
          submittedAt: "2026-08-04 16:57:57",
          submitterName: "许安",
          inspectorName: "韩真",
          samples: [mockDetail.samples[2]!],
        },
      ]);
      qualityRecordTotal.value = qualityRecords.value.length;
      route.meta.title = detail.value.displayName;
      setLayoutPath?.(() => [
        {
          path:
            route.name === "project-management-task-annotation-detail"
              ? "/project-management"
              : "/task-management",
          title: t(
            route.name === "project-management-task-annotation-detail"
              ? "navigation.menus.projectManagement"
              : "navigation.menus.taskManagement",
          ),
        },
        {
          path: `${
            route.name === "project-management-task-annotation-detail"
              ? "/project-management"
              : "/task-management"
          }/${String(route.params.projectId ?? "")}/tasks`,
          title: t("navigation.pages.projectTasks"),
        },
        {
          path: route.fullPath,
          title: t(
            isReviewTaskDetail.value
              ? "navigation.pages.reviewTaskDetail"
              : "navigation.pages.annotationTaskDetail",
          ),
        },
      ]);
      updateSamplePage();
      return;
    }
    const baseDetail = await getAnnotationTaskDetailApi(taskId.value);
    const [validationResult, qualityResult] = await Promise.allSettled([
      getAnnotationTaskValidationRecordsApi(taskId.value),
      getAnnotationTaskQualityRecordsApi(taskId.value),
    ]);
    detail.value = {
      ...baseDetail,
      validationRecords:
        validationResult.status === "fulfilled" ? validationResult.value : [],
    };
    qualityRecords.value =
      qualityResult.status === "fulfilled"
        ? filterIssueQualityRecords(qualityResult.value.list)
        : [];
    qualityRecordTotal.value = qualityRecords.value.length;
    route.meta.title = baseDetail.displayName;
    setLayoutPath?.(() => [
      {
        path: "/annotation-task",
        title: t("navigation.menus.annotationTask"),
      },
      {
        path: route.fullPath,
        title: t("navigation.pages.annotationTaskDetail"),
      },
    ]);
    updateSamplePage();
  } catch {
    loadFailed.value = true;
  } finally {
    loading.value = false;
  }
}

/** 在详情接口返回的样本集合上分页，避免伪造独立样本接口。 */
function updateSamplePage() {
  const allSamples = detail.value?.samples ?? [];
  const start =
    (samplePage.value - 1) * ANNOTATION_TASK_SAMPLE_DEFAULT_PAGE_SIZE;
  samples.value = allSamples.slice(
    start,
    start + ANNOTATION_TASK_SAMPLE_DEFAULT_PAGE_SIZE,
  );
  sampleTotal.value = allSamples.length;
}

/** 调用公共工作台入口，定位到当前任务的指定样本。 */
function openWorkbench(sample?: AnnotationTaskSample) {
  const designerCode = detail.value?.designerCode;
  if (!taskId.value || !sample?.id || !designerCode) {
    message.warning(t("annotationTask.feedback.workbenchFailed"));
    return;
  }

  goToScenarioWorkbench(designerCode, {
    taskId: taskId.value,
    itemId: sample.id,
    status: detail.value?.status,
  });
}

/** 使用当前任务首个样本进入工作台。 */
function handleOpenWorkbench() {
  if (isProjectTaskDetail.value) {
    message.info(t("taskManagement.feedback.projectBuilding"));
    return;
  }
  openWorkbench(detail.value?.samples[0]);
}

/** 使用样本对应的 itemId（页面模型中的 id）定位进入工作台。 */
function handleOpenSampleWorkbench(sample: AnnotationTaskSample) {
  openWorkbench(sample);
}

/** 根据当前任务状态打开提交质检确认，任务状态由后端接口决定。 */
function handleSubmitQuality() {
  if (isProjectTaskDetail.value) {
    message.info(t("taskManagement.feedback.projectBuilding"));
    return;
  }
  const isRework = detail.value?.status === "reworking";
  Modal.confirm({
    icon: h(ExclamationCircleOutlined),
    title: t(
      isRework
        ? "annotationTask.confirm.resubmitTitle"
        : "annotationTask.confirm.submitTitle",
    ),
    content: t(
      isRework
        ? "annotationTask.confirm.resubmitContent"
        : "annotationTask.confirm.submitContent",
    ),
    okText: detailActionText.value,
    okType: "primary",
    cancelText: t("annotationTask.actions.cancel"),
    onOk: async () => {
      actionLoading.value = true;
      try {
        await submitAnnotationTaskQualityApi(taskId.value);
        message.success(t("annotationTask.feedback.actionSuccess"));
        await loadDetail();
      } catch (error: unknown) {
        // 400 业务响应由 API 层转为 Error，优先展示后端返回的可读 message。
        message.error(
          error instanceof Error
            ? error.message
            : t("annotationTask.feedback.actionFailed"),
        );
      } finally {
        actionLoading.value = false;
      }
    },
  });
}

/** 直接完成迭代预标注任务复核，确认后刷新详情数据。 */
function handleCompleteIterative() {
  Modal.confirm({
    icon: h(ExclamationCircleOutlined),
    title: t("annotationTask.confirm.completeIterativeTitle"),
    content: t("annotationTask.confirm.completeIterativeContent"),
    okText: t("annotationTask.actions.completeIterative"),
    okType: "primary",
    cancelText: t("annotationTask.actions.cancel"),
    onOk: async () => {
      actionLoading.value = true;
      try {
        await completeIterativeAnnotationTaskApi(taskId.value);
        message.success(t("annotationTask.feedback.actionSuccess"));
        await loadDetail();
      } catch (error: unknown) {
        message.error(
          error instanceof Error
            ? error.message
            : t("annotationTask.feedback.actionFailed"),
        );
      } finally {
        actionLoading.value = false;
      }
    },
  });
}

/** 顶部动作按任务状态切换文案；查看状态不触发提交请求。 */
function handleDetailAction() {
  if (isProjectTaskDetail.value) {
    if (!isReviewTaskDetail.value) {
      const projectCode = String(route.params.projectId ?? "");
      submitProjectAnnotationTask(projectCode, taskId.value);
      message.success(t("taskManagement.feedback.annotationSubmitted"));
      handleBack();
    }
    return;
  }
  if (canCompleteIterative.value) {
    handleCompleteIterative();
    return;
  }
  if (canSubmitQuality.value) {
    handleSubmitQuality();
    return;
  }
  handleOpenWorkbench();
}

/** 审核详情保留前端演示交互，点击审核结论暂不调用真实接口。 */
function handleReviewDecision(decision: "reject" | "pass"): void {
  const projectCode = String(route.params.projectId ?? "");
  applyProjectTaskReviewDecision(projectCode, taskId.value, decision);
  message.success(
    t(
      decision === "reject"
        ? "taskManagement.feedback.reviewRejected"
        : "taskManagement.feedback.reviewPassed",
    ),
  );
  handleBack();
}

/** 返回标注任务列表。 */
function handleBack() {
  if (isProjectTaskDetail.value) {
    void router.push({
      name:
        route.name === "project-management-task-annotation-detail" ||
        route.name === "project-management-task-review-detail"
          ? "project-management-tasks"
          : "project-tasks",
      params: { id: route.params.projectId },
    });
    return;
  }
  void router.push({ name: "annotation-task" });
}

/** 翻页后仅请求当前样本页。 */
function handleSamplePageChange(page: number) {
  samplePage.value = page;
  updateSamplePage();
}

/** 使用列表页统一格式展示当前样本范围和总数。 */
function formatSamplePaginationTotal(total: number, range: [number, number]) {
  return t("annotationTask.paginationTotal", {
    start: range[0],
    end: range[1],
    total,
  });
}

/** 将规则校验结果映射为页面文案，未知状态保留原值。 */
function getValidationResultText(result: string): string {
  const resultMap: Record<string, string> = {
    processing: "处理中",
    passed: "通过",
    failed: "失败",
    error: "异常",
  };
  return resultMap[result] ?? result;
}

/** 将动态属性默认值转换为稳定的详情文案。 */
/** 根据状态展示详情操作按钮。 */
const canSubmitQuality = computed(
  () =>
    detail.value?.status === "annotating" ||
    detail.value?.status === "reworking",
);
const canCompleteIterative = computed(
  () =>
    detail.value?.taskType === "ITERATIVE_PRE_ANNOTATION" &&
    detail.value?.status !== "completed",
);
const detailActionText = computed(() => {
  if (canCompleteIterative.value) {
    return t("annotationTask.actions.completeIterative");
  }
  if (detail.value?.status === "annotating") {
    return t("annotationTask.actions.submitQuality");
  }
  if (detail.value?.status === "reworking") {
    return t("annotationTask.actions.resubmitQuality");
  }
  return t("annotationTask.actions.revisit");
});
onMounted(() => {
  void loadDetail();
});

onBeforeUnmount(() => {
  // 离开详情页时清理共享路由元数据，避免动态标题污染后续页面。
  route.meta.title = undefined;
});

watch(taskId, (nextTaskId, previousTaskId) => {
  // 同一详情组件切换任务时清理旧样本，避免短暂展示上一个任务的数据。
  if (nextTaskId && nextTaskId !== previousTaskId) {
    detail.value = null;
    samples.value = [];
    qualityRecords.value = [];
    qualityRecordTotal.value = 0;
    samplePage.value = 1;
    void loadDetail();
  }
});
</script>

<template>
  <main
    class="annotation-task-detail-page"
    :class="{ 'project-task-detail-page': isProjectTaskDetail }"
  >
    <a-result
      v-if="loadFailed"
      status="404"
      :title="t('annotationTask.detail.loadFailed')"
      ><template #extra
        ><a-button @click="handleBack">{{
          t("annotationTask.actions.back")
        }}</a-button></template
      ></a-result
    >
    <template v-else-if="detail">
      <!-- 外层卡片：任务名称 + 状态在头部，右侧放置两个功能按钮 -->
      <a-card :bordered="false" class="annotation-task-detail-card">
        <template #title>
          <div class="annotation-task-detail-head">
            <h1 class="annotation-task-detail-title font-xxl">
              {{ detail.displayName }}
            </h1>
            <a-tag :style="getTaskStatusTagStyle(detail.status)">{{
              detailStatusText
            }}</a-tag>
          </div>
        </template>
        <template #extra>
          <div class="annotation-task-detail-actions">
            <a-tooltip
              v-if="isProjectTaskDetail"
              :title="t('annotationTask.detail.qualityRecords')"
            >
              <a-button
                :aria-label="t('annotationTask.detail.qualityRecords')"
                @click="qualityDrawerOpen = true"
              >
                <CheckSquareOutlined />
              </a-button>
            </a-tooltip>
            <template v-if="isReviewTaskDetail">
              <a-button
                class="annotation-task-review-reject-button"
                @click="handleReviewDecision('reject')"
              >
                <CloseCircleOutlined />
                {{ t("annotationTask.detail.reviewReject") }}
              </a-button>
              <a-button
                class="annotation-task-review-pass-button"
                @click="handleReviewDecision('pass')"
              >
                <CheckCircleOutlined />
                {{ t("annotationTask.detail.reviewPass") }}
              </a-button>
            </template>
            <template v-else>
              <a-button
                class="annotation-task-workbench-button"
                :loading="actionLoading"
                @click="handleOpenWorkbench()"
                ><LinkOutlined />{{
                  t("annotationTask.actions.workbench")
                }}</a-button
              >
              <a-button
                v-if="canSubmitQuality || canCompleteIterative"
                class="annotation-task-submit-button"
                :type="
                  canSubmitQuality || canCompleteIterative
                    ? 'primary'
                    : 'default'
                "
                :loading="actionLoading"
                @click="handleDetailAction"
                ><SendOutlined />{{
                  canCompleteIterative
                    ? detailActionText
                    : t("annotationTask.actions.submit")
                }}</a-button
              >
            </template>
          </div>
        </template>
        <div class="annotation-task-detail-body">
          <div class="annotation-task-basic-grid">
            <div class="annotation-task-basic-item">
              <span class="annotation-task-basic-label">{{
                t("annotationTask.detail.taskCode")
              }}</span>
              <span class="annotation-task-basic-value">{{
                detail.projectCode || "--"
              }}</span>
            </div>
            <div
              v-if="detail.batchNo !== undefined"
              class="annotation-task-basic-item"
            >
              <span class="annotation-task-basic-label">{{
                t("annotationTask.detail.batch")
              }}</span>
              <span class="annotation-task-basic-value">{{
                t("annotationTask.detail.batchNo", { count: detail.batchNo })
              }}</span>
            </div>
            <div class="annotation-task-basic-item">
              <span class="annotation-task-basic-label">{{
                t("annotationTask.detail.operator")
              }}</span>
              <span class="annotation-task-basic-value">{{
                detail.assigneeName || t("annotationTask.unassigned")
              }}</span>
            </div>
            <div class="annotation-task-basic-item">
              <span class="annotation-task-basic-label">{{
                t("annotationTask.detail.sampleQuantity")
              }}</span>
              <span class="annotation-task-basic-value"
                >{{ detail.sampleCount }}
                {{ t("annotationTask.detail.sampleUnit") }}</span
              >
            </div>
            <div class="annotation-task-basic-item">
              <span class="annotation-task-basic-label">{{
                t("annotationTask.detail.startedAt")
              }}</span>
              <span class="annotation-task-basic-value">{{
                formatDate(detail.startedAt)
              }}</span>
            </div>
            <div class="annotation-task-basic-item">
              <span class="annotation-task-basic-label">{{
                t("annotationTask.detail.deadlineAt")
              }}</span>
              <span class="annotation-task-basic-value">{{
                formatDate(detail.deadlineAt)
              }}</span>
            </div>
          </div>
        </div>
      </a-card>

      <a-card
        :bordered="false"
        class="annotation-task-samples-card m-t-16"
        :class="{ 'project-task-samples-card': isProjectTaskDetail }"
      >
        <template #title>
          <div class="annotation-task-section-heading">
            <div>
              <div class="annotation-task-section-title">
                {{ t("annotationTask.detail.samples") }}
              </div>
            </div>
            <div
              v-if="isProjectTaskDetail"
              class="annotation-task-sample-filters"
            >
              <button
                v-for="filter in sampleFilters"
                :key="filter.key"
                type="button"
                :class="{ 'is-active': sampleFilter === filter.key }"
                @click="sampleFilter = filter.key"
              >
                {{ filter.label }}
              </button>
              <a-input
                v-model:value="sampleSearch"
                allow-clear
                class="annotation-task-sample-search"
                :placeholder="
                  t('annotationTask.detail.sampleSearchPlaceholder')
                "
              />
            </div>
          </div>
        </template>
        <a-spin :spinning="false">
          <div v-if="isProjectTaskDetail" class="project-task-sample-grid">
            <article
              v-for="(sample, index) in displayedSamples"
              :key="sample.id"
              class="project-task-sample-card"
            >
              <div class="project-task-sample-preview" />
              <div class="project-task-sample-content">
                <strong>样本 {{ String(index + 1).padStart(3, "0") }}</strong>
                <div class="project-task-sample-tags">
                  <template v-if="isReviewTaskDetail">
                    <a-tag
                      :color="
                        sample.issueLevel === 'none' ? 'success' : 'default'
                      "
                    >
                      {{
                        sample.issueLevel === "none"
                          ? t("annotationTask.detail.sampleReviewed")
                          : t("annotationTask.detail.sampleUnreviewed")
                      }}
                    </a-tag>
                    <a-tag v-if="sample.issueCount" color="error">
                      {{
                        t("annotationTask.detail.sampleIssues", {
                          count: sample.issueCount,
                        })
                      }}
                    </a-tag>
                  </template>
                  <template v-else>
                    <a-tag color="success">人工 1</a-tag>
                    <a-tag v-if="sample.issueLevel !== 'none'" color="blue">
                      AI 1
                    </a-tag>
                    <a-tag v-if="sample.issueCount" color="error">
                      问题 {{ sample.issueCount }}
                    </a-tag>
                  </template>
                </div>
              </div>
            </article>
          </div>
          <div v-else class="annotation-task-sample-grid">
            <SampleCard
              v-for="sample in displayedSamples"
              :key="sample.id"
              :sample="sample"
              @open="handleOpenSampleWorkbench"
            />
          </div>
        </a-spin>
        <a-empty
          v-if="displayedSamples.length === 0"
          :description="t('annotationTask.detail.samplesEmpty')"
        />
        <div
          v-if="sampleTotal > 0"
          class="annotation-task-sample-pagination flex justify-end m-t-16"
        >
          <a-pagination
            :current="samplePage"
            :page-size="ANNOTATION_TASK_SAMPLE_DEFAULT_PAGE_SIZE"
            :total="sampleTotal"
            :show-size-changer="false"
            :show-total="formatSamplePaginationTotal"
            @change="handleSamplePageChange"
          />
        </div>
      </a-card>

      <a-drawer
        v-if="isProjectTaskDetail"
        v-model:open="qualityDrawerOpen"
        placement="right"
        :width="520"
        :title="t('annotationTask.detail.qualityRecords')"
      >
        <div class="annotation-task-quality-drawer-description">
          <span>{{ t("annotationTask.detail.qualityDrawerDescription") }}</span>
          <span
            >{{ qualityRecordTotal }}
            {{ t("annotationTask.detail.recordUnit") }}</span
          >
        </div>
        <div v-if="qualityRecords.length" class="annotation-task-quality-list">
          <article
            v-for="record in qualityRecords"
            :key="record.id"
            class="annotation-task-quality-record"
          >
            <div class="annotation-task-quality-record-head">
              <div class="annotation-task-quality-record-info">
                <strong>{{ formatDateTime(record.submittedAt) }}</strong>
                <span
                  >{{ t("annotationTask.detail.reviewer") }}：{{
                    record.inspectorName
                  }}</span
                >
              </div>
              <div class="annotation-task-quality-record-status">
                <span
                  >{{ t("annotationTask.detail.submitter") }}：{{
                    record.submitterName
                  }}</span
                >
                <a-tag color="error">
                  {{ t("annotationTask.detail.qualityDrawerFailed") }}
                </a-tag>
              </div>
            </div>
            <div
              v-if="record.samples.length"
              class="annotation-task-quality-record-foot"
            >
              <span
                v-for="sample in record.samples"
                :key="sample.id"
                class="annotation-task-quality-issue-hint"
                :title="getQualitySampleComment(sample)"
              >
                <span class="annotation-task-quality-sample-name">
                  {{ t("annotationTask.detail.sampleName") }}：{{ sample.name }}
                </span>
                <a-tag color="error">{{ sample.issueCount }}</a-tag>
              </span>
            </div>
            <div v-else class="annotation-task-quality-record-foot">
              <a-tag :color="record.result === 'passed' ? 'success' : 'error'">
                {{
                  t(
                    record.result === "passed"
                      ? "annotationTask.detail.qualityDrawerPassed"
                      : "annotationTask.detail.qualityDrawerFailed",
                  )
                }}
              </a-tag>
            </div>
          </article>
        </div>
        <a-empty v-else :description="t('annotationTask.detail.noData')" />
      </a-drawer>

      <div v-else class="annotation-task-records m-t-16">
        <a-card :bordered="false" class="annotation-task-record-card">
          <template #title>
            <div class="annotation-task-section-title-row">
              <div class="annotation-task-section-title">
                {{ t("annotationTask.detail.validationRecords") }}
              </div>
              <span class="annotation-task-record-count">
                {{ t("annotationTask.detail.recordCount", { count: 0 }) }}
              </span>
            </div>
          </template>
          <DmAppTable
            class="annotation-task-validation-table"
            row-key="id"
            :columns="validationColumns"
            :data-source="validationTableRows"
            :loading="false"
            :pagination="false"
            :column-manager="false"
            :table-title="false"
          >
            <template #bodyCell="{ column, record }">
              <template v-if="column.key === 'submittedAt'">
                {{ formatDateTime(record.submittedAt) }}
              </template>
              <template v-else-if="column.key === 'result'">
                <a-tag
                  :color="
                    record.result === 'passed'
                      ? 'success'
                      : record.result === 'failed'
                        ? 'error'
                        : 'processing'
                  "
                >
                  {{ getValidationResultText(record.result) }}
                </a-tag>
              </template>
            </template>
          </DmAppTable>
        </a-card>
        <a-card :bordered="false" class="annotation-task-record-card">
          <template #title>
            <div class="annotation-task-section-title-row">
              <div class="annotation-task-section-title">
                {{ t("annotationTask.detail.qualityRecords") }}
              </div>
              <span class="annotation-task-record-count">
                {{
                  t("annotationTask.detail.recordCount", {
                    count: qualityRecordTotal,
                  })
                }}
              </span>
            </div>
          </template>
          <DmAppTable
            :columns="qualityColumns"
            :data-source="qualityTableRows"
            :pagination="false"
            :column-manager="false"
            :table-title="false"
            row-key="id"
          >
            <template #bodyCell="{ column, record }">
              <template v-if="column.key === 'submittedAt'">
                {{ formatDateTime(record.submittedAt) }}
              </template>
              <template v-else-if="column.key === 'result'">
                <a-tag
                  :color="record.result === 'passed' ? 'success' : 'error'"
                >
                  {{ t(`annotationTask.detail.${record.result}`) }}
                </a-tag>
              </template>
            </template>
            <template #emptyText>
              <a-empty :description="t('annotationTask.detail.noData')" />
            </template>
          </DmAppTable>
        </a-card>
      </div>
    </template>
    <a-spin v-else :spinning="loading" />
  </main>
</template>

<style scoped lang="less">
.annotation-task-detail-page {
  min-width: 0;
}
.project-task-detail-page {
  display: flex;
  height: 100%;
  min-height: 0;
  flex-direction: column;
}
.annotation-task-detail-card {
  border: 1px solid var(--dm-border-2);
  background: var(--dm-bg-container);
}
.annotation-task-detail-card :deep(.ant-card-head) {
  min-height: 0;
  padding: 20px 20px 0;
  border-bottom: 0;
}
.annotation-task-detail-card :deep(.ant-card-head-title) {
  padding: 0;
}
.annotation-task-detail-card > :deep(.ant-card-body) {
  padding: 18px;
}
.annotation-task-detail-head {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  min-width: 0;
}
.annotation-task-detail-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
}
.annotation-task-workbench-button {
  background: #1677ff;
  border-color: #1677ff;
  color: #fff;
}
.annotation-task-submit-button {
  background: #3fd98e;
  border-color: #3fd98e;
  color: #fff;
}
.annotation-task-review-reject-button {
  background: #ff4d4f;
  border-color: #ff4d4f;
  color: #fff;
}
.annotation-task-review-pass-button {
  background: #2fbe72;
  border-color: #2fbe72;
  color: #fff;
}
.annotation-task-detail-title {
  margin: 0;
  color: var(--dm-text);
}
.annotation-task-detail-body {
  padding: 8px 0 12px 0;
}
.annotation-task-basic-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 2fr);
  gap: 12px 24px;
}
.annotation-task-basic-item {
  display: flex;
  align-items: baseline;
  gap: 16px;
  min-width: 0;
}
.annotation-task-basic-label {
  flex: 0 0 auto;
  min-width: 88px;
  color: var(--dm-text-3);
}
.annotation-task-basic-value {
  flex: 1;
  min-width: 0;
  color: var(--dm-text);
}
.annotation-task-samples-card,
.annotation-task-records :deep(.ant-card) {
  border: 1px solid var(--dm-border-2);
}
.annotation-task-record-card :deep(.ant-card-head) {
  min-height: 0;
  padding: 0 20px;
  border-bottom: 0;
}
.annotation-task-record-card :deep(.ant-card-head-title) {
  padding: 20px 0 16px;
}
.annotation-task-record-card > :deep(.ant-card-body) {
  padding: 0 20px 20px;
}
.annotation-task-samples-card :deep(.ant-card-head) {
  min-height: 0;
  padding: 0 20px;
  border-bottom: 0;
}
.annotation-task-samples-card :deep(.ant-card-head-title) {
  padding: 20px 0 16px;
}
.annotation-task-samples-card > :deep(.ant-card-body) {
  padding: 10px 20px 20px;
}
.project-task-samples-card {
  display: flex;
  min-height: 0;
  flex: 1 1 auto;
  flex-direction: column;
}
.project-task-samples-card > :deep(.ant-card-body) {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
}
.project-task-samples-card .annotation-task-sample-pagination {
  margin-top: auto !important;
  padding-top: 16px;
}
.annotation-task-record-card
  :deep(.annotation-sample-card--compact > .ant-card-body) {
  padding: 2px 8px;
}
.annotation-task-section-heading {
  display: flex;
  align-items: center;
  justify-content: flex-start;
  gap: 16px;
  min-width: 0;
}
.annotation-task-section-title {
  color: var(--dm-text);
  font-size: 0.16rem;
  font-weight: 400;
  line-height: 1.4;
}
.annotation-task-section-title-row {
  display: flex;
  align-items: center;
  gap: 8px;
}
.annotation-task-section-desc {
  margin-top: 4px;
  color: var(--dm-text-3);
  font-size: 0.13rem;
  font-weight: 400;
}
.annotation-task-record-card .annotation-task-section-title {
  font-size: 0.2rem;
  font-weight: 600;
}
.annotation-task-samples-card .annotation-task-section-title {
  font-size: 0.2rem;
  font-weight: 600;
}
.annotation-task-sample-statistics {
  display: flex;
  align-items: center;
  align-self: center;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 6px;
}
.annotation-task-sample-filters {
  display: flex;
  min-width: 0;
  flex: 1;
  align-items: center;
  justify-content: flex-end;
  gap: 18px;
}
.annotation-task-sample-filters button:not(.ant-btn) {
  position: relative;
  height: 38px;
  padding: 0;
  border: 0;
  color: var(--dm-text-2);
  background: transparent;
  cursor: pointer;
}
.annotation-task-sample-filters button.is-active {
  color: var(--dm-primary);
}
.annotation-task-sample-filters button.is-active::after {
  position: absolute;
  right: 0;
  bottom: 0;
  left: 0;
  height: 2px;
  background: var(--dm-primary);
  content: "";
}
.annotation-task-sample-search {
  width: 240px;
}
.annotation-task-sample-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 16px;
}
.project-task-sample-grid {
  display: grid;
  grid-template-columns: repeat(6, minmax(150px, 1fr));
  min-height: 360px;
  flex: 1 1 auto;
  align-content: start;
  gap: 14px;
}
.project-task-sample-card {
  min-width: 0;
  overflow: hidden;
  border: 1px solid var(--dm-border-2);
  border-radius: 8px;
  background: var(--dm-bg-container);
}
.project-task-sample-preview {
  height: 82px;
  background: #eef2f8;
}
.project-task-sample-content {
  display: flex;
  min-height: 74px;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
}
.project-task-sample-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
.project-task-sample-tags :deep(.ant-tag) {
  margin: 0;
  border: 0;
  border-radius: 10px;
}
.annotation-task-sample-pagination {
  min-height: 32px;
}
.annotation-task-records {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}
.annotation-task-record-empty {
  display: flex;
  min-height: 240px;
  align-items: center;
  flex-direction: column;
  justify-content: center;
  margin: 0;
}
.annotation-task-validation-table {
  height: auto;
}
.annotation-task-validation-table :deep(.dm-table__content),
.annotation-task-validation-table :deep(.ant-table-wrapper),
.annotation-task-validation-table :deep(.ant-spin-nested-loading),
.annotation-task-validation-table :deep(.ant-spin-container) {
  display: block;
}
.annotation-task-validation-table :deep(.ant-table-body) {
  height: auto;
  overflow-y: visible !important;
}
.annotation-task-record-count {
  margin-left: 10px;
  flex: 0 0 auto;
  color: var(--dm-text-3);
  font-size: 0.13rem;
  font-weight: 400;
}
.annotation-task-quality-people {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 16px;
  margin-top: 8px;
  color: var(--dm-text-3);
  font-size: 0.12rem;
}
.annotation-task-quality-list {
  display: grid;
  gap: 12px;
}
.annotation-task-quality-drawer-description {
  display: flex;
  justify-content: space-between;
  margin-bottom: 20px;
  color: var(--dm-text-3);
}
.annotation-task-quality-record {
  padding: 12px;
  border: 1px solid var(--dm-border-2);
  border-radius: 8px;
}
.annotation-task-quality-record-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}
.annotation-task-quality-record-info,
.annotation-task-quality-record-status {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 4px;
  color: var(--dm-text);
  font-size: 0.12rem;
}
.annotation-task-quality-record-info {
  flex: 1;
}
.annotation-task-quality-record-info span,
.annotation-task-quality-record-status span {
  color: var(--dm-text-2);
  font-size: 0.12rem;
  font-weight: 400;
}
.annotation-task-quality-record-status {
  align-items: flex-end;
  text-align: right;
}
.annotation-task-quality-record-status :deep(.ant-tag) {
  margin-inline-end: 0;
}
.annotation-task-quality-record-foot {
  display: flex;
  gap: 10px;
  margin-top: 18px;
  min-height: 24px;
}
.annotation-task-quality-issue-hint {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  cursor: help;
}
.annotation-task-quality-sample-name {
  color: var(--dm-text-2);
  font-size: 0.12rem;
}
.annotation-task-quality-samples {
  display: grid;
  gap: 6px;
  margin-top: 10px;
}
.annotation-task-rule-box {
  padding: 14px 16px;
  border: 1px solid var(--dm-border-2);
  border-radius: 8px;
  background: var(--dm-fill-4);
}
.annotation-task-rule-title {
  color: var(--dm-text);
  font-weight: 600;
}
.annotation-task-rule-summary {
  margin-top: 8px;
  color: var(--dm-text-2);
  font-size: 0.13rem;
}
.annotation-task-rule-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 12px;
  color: var(--dm-text-3);
  font-size: 0.13rem;
}
@media (width <= 992px) {
  .annotation-task-detail-card :deep(.ant-card-head) {
    padding: 16px 24px;
  }
  .annotation-task-detail-body {
    padding: 8px 16px 12px;
  }
  .annotation-task-basic-grid {
    grid-template-columns: 1fr;
  }
  .annotation-task-records {
    grid-template-columns: 1fr;
  }
  .project-task-sample-grid {
    grid-template-columns: repeat(3, minmax(160px, 1fr));
  }
  .annotation-task-sample-filters {
    flex-wrap: wrap;
    justify-content: flex-start;
  }
}
@media (width <= 576px) {
  .annotation-task-section-heading {
    flex-direction: column;
    gap: 8px;
  }
  .annotation-task-sample-statistics {
    justify-content: flex-start;
  }
}
</style>
