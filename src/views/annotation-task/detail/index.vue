<script setup lang="ts">
import {
  computed,
  h,
  inject,
  onBeforeUnmount,
  onMounted,
  ref,
  shallowRef,
  watch,
} from "vue";
import { useRoute, useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import {
  CheckCircleOutlined,
  CloseCircleOutlined,
  ExclamationCircleOutlined,
  LinkOutlined,
  SendOutlined,
} from "@ant-design/icons-vue";
import { message, Modal, Input } from "ant-design-vue";
import type { DmTableColumn } from "@/components/Table/types";
import {
  OCC_DEMO_PROJECT_CODE,
  OCC_WORKBENCH_URL,
} from "@/constants/occ-workbench";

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
import { createLaneLineTaskDetail } from "@/api/lane-line-project-task";
import { LANE_LINE_PROJECT_CODE, MEDICAL_PROJECT_CODE } from "@/api/project-design-seed";
import { createMedicalTaskDetail } from "@/api/medical-project-task";
import {
  createPointCloudTaskDetail,
  POINT_CLOUD_PROJECT_CODE,
} from "@/api/point-cloud-project-task";
import { getTaskStatusTagStyle } from "../utils";
import { formatDate, formatDateTime } from "@/utils/format";
import {
  EMBODIED_DESIGNER_CODE,
  getEmbodiedTask,
  getEmbodiedSampleSubmitted,
  type EmbodiedTask,
} from "@/api/embodied-annotation-workbench";
import { goToScenarioWorkbench } from "@/utils/common";
import {
  MAIN_LAYOUT_BREADCRUMB,
  type MainLayoutBreadcrumbSetter,
} from "@/constants/inject";
import {
  applyProjectTaskReviewDecision,
  getProjectTaskMockDetailName,
  getProjectTaskMockRows,
  submitProjectAnnotationTask,
  type ProjectTaskRow,
} from "@/views/task-management/project-task-mock";

import { loadVlaTask } from "@/api/vla-annotation-workbench";
import {
  getLlmProject,
  getLlmWorkbenchContext,
  runLlmPendingTasks,
  decideLlmTask,
  type LlmWorkbenchContext,
} from "@/api/llm-image-project";
import { getLlmTaskRows } from "@/api/llm-image-project/task-adapter";

// LLM上下文独立保存，页面仍复用现有标注/质检详情及原任务路由。
const llmContext = shallowRef<LlmWorkbenchContext | null>(null);
/** 仅按稳定样本身份读取当前任务图片，不以样例顺序替换素材。 */
function getLlmSampleImage(sampleId: string): string {
  return (
    llmContext.value?.task.samples.find((sample) => sample.id === sampleId)
      ?.imageUrl ?? ""
  );
}
/** 从任务上下文打开冻结的工作台入口，审核层级不依赖 URL 参数。 */
function openLlmWorkbench(sampleId?: string): void {
  if (!llmContext.value) return;
  const { href } = router.resolve({
    name: llmContext.value.designer,
    query: {
      projectId: llmContext.value.project.projectCode,
      taskId: taskId.value,
      itemId: sampleId ?? llmContext.value.sample.id,
    },
  });
  window.open(href, "_blank", "noopener,noreferrer");
}

const VLA_DESIGN_PROJECT_CODE = "PJLOCAL9009";
const VLA_WORKBENCH_PATH = "uitool/vla-annotation";
const isVlaDemoTask = computed(
  () =>
    isProjectTaskDetail.value &&
    !isReviewTaskDetail.value &&
    String(route.params.projectId) === VLA_DESIGN_PROJECT_CODE,
);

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
const isManagerProjectTask = computed(
  () =>
    route.name === "project-management-task-annotation-detail" ||
    route.name === "project-management-task-review-detail",
);
const taskId = computed(() =>
  isProjectTaskDetail.value
    ? String(route.params.taskId ?? "")
    : String(route.params.id ?? ""),
);
// 本地具身绑定独立于真实接口的 SCENARIO_TYPE 枚举，避免扩展后端协议。
const embodiedTool = ref<EmbodiedTask | null>(null);
const detail = ref<AnnotationTaskDetail | null>(null);
// 独立医疗及点云详情保留列表状态，待开始无需扩展真实接口状态枚举。
const designTask = ref<ProjectTaskRow | null>(null);
const samples = ref<AnnotationTaskSample[]>([]);
const samplePage = ref(1);
const sampleTotal = ref(0);
const qualityRecords = ref<AnnotationTaskQualityRecord[]>([]);
const qualityRecordTotal = ref(0);
const sampleSearch = ref("");
type SampleFilter = "all" | "labeled" | "unlabeled" | "ai";
const sampleFilter = ref<SampleFilter>("all");
const loading = ref(true);
const loadFailed = ref(false);
const actionLoading = ref(false);
const detailStatusText = computed(() =>
  designTask.value
    ? t(`taskManagement.projectTasks.status.${designTask.value.status}`)
    : isReviewTaskDetail.value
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

/** 项目任务详情标题读取对应列表记录，避免通用样例名称覆盖实际任务。 */
async function createProjectTaskMockDetail(): Promise<AnnotationTaskDetail> {
  const projectCode = String(route.params.projectId ?? "PJ202609230001");
  designTask.value = null;
  llmContext.value = null;
  // 新类型读取真实拆分任务成员，普通项目继续使用原有适配。
  const llmProject = await getLlmProject(projectCode);
  if (llmProject) {
    const context = await getLlmWorkbenchContext(projectCode, taskId.value);
    const row = (await getLlmTaskRows(projectCode))?.find(
      (item) => item.id === taskId.value,
    );
    if (
      !row ||
      row.type !== (isReviewTaskDetail.value ? "review" : "annotation")
    )
      throw new Error(t("annotationTask.detail.loadFailed"));
    llmContext.value = context;
    designTask.value = row;
    return {
      id: taskId.value,
      projectCode,
      designerCode: "CT_DESIGNER",
      displayName: row.taskName,
      taskType: "NORMAL",
      batchNo: 1,
      iterationId: null,
      iterationNo: null,
      status:
        context.task.status === "published"
          ? "completed"
          : context.task.status === "rework"
            ? "reworking"
            : "qualityChecking",
      annotatorId: -1,
      assigneeName: context.project.config.modelName,
      sampleCount: context.task.samples.length,
      samples: context.task.samples.map((sample, index) => ({
        id: sample.id,
        code: "#" + (index + 1),
        name: sample.name,
        status: context.reviewLevel
          ? context.task.reviewedSampleIds.includes(sample.id) ||
            context.task.completedLevels.includes(context.reviewLevel)
            ? "completed"
            : "annotating"
          : sample.status === "generated"
            ? "completed"
            : "annotating",
        issueLevel: context.task.rejectedSampleIds.includes(sample.id)
          ? "mustFix"
          : "none",
        issueCount: context.task.rejectedSampleIds.includes(sample.id) ? 1 : 0,
        issueSummary: context.task.rejectionReason,
      })),
    };
  }
  // 医疗及点云必须匹配当前任务和类型，错误链接不回填其他项目样例。
  if (
    projectCode === LANE_LINE_PROJECT_CODE ||
    projectCode === POINT_CLOUD_PROJECT_CODE ||
    projectCode === MEDICAL_PROJECT_CODE
  ) {
    const row = (await getProjectTaskMockRows(projectCode)).find(
      (item) => item.id === taskId.value,
    );
    const expectedType = isReviewTaskDetail.value ? "review" : "annotation";
    if (!row || row.type !== expectedType) {
      throw new Error(t("annotationTask.detail.loadFailed"));
    }
    designTask.value = row;
    if (projectCode === LANE_LINE_PROJECT_CODE) return createLaneLineTaskDetail(row);
    return projectCode === MEDICAL_PROJECT_CODE
      ? createMedicalTaskDetail(row)
      : createPointCloudTaskDetail(row);
  }
  // VLA 演示从同一业务样例读取五条状态，不复用其他任务的六条通用卡片。
  const vlaSamples = isVlaDemoTask.value
    ? (await loadVlaTask(projectCode, taskId.value)).samples.map(
        (sample, index) => {
          const confirmed = sample.segments.filter(
            (segment) => segment.confirmed,
          ).length;
          const percent = Math.round(
            (confirmed / Math.max(1, sample.segments.length)) * 100,
          );
          return {
            id: sample.itemId,
            code: `#${index + 1}`,
            name: `${sample.episodeId} · ${sample.name}`,
            status:
              percent === 100
                ? ("completed" as const)
                : ("annotating" as const),
            issueLevel: "none" as const,
            issueCount: 0,
            location: {
              confirmedPercent: percent,
              submitted: Number(sample.submitted),
            },
          };
        },
      )
    : null;
  // 具身样本入口与工作台共用任务素材ID，状态以已保存的提交结果为准。
  const embodiedSamples = embodiedTool.value
    ? await Promise.all(
        embodiedTool.value.samples.map(async (sample, index) => {
          const submitted = await getEmbodiedSampleSubmitted({
            projectId: projectCode,
            taskId: taskId.value,
            itemId: sample.itemId,
          });
          return {
            id: sample.itemId,
            code: `#${index + 1}`,
            name:
              sample.url.split(/[?#]/)[0]?.split("/").pop() || sample.itemId,
            status: submitted
              ? ("completed" as const)
              : ("annotating" as const),
            issueLevel: "none" as const,
            issueCount: 0,
          };
        }),
      )
    : null;
  return {
    id: taskId.value,
    projectCode,
    designerCode: "CT_DESIGNER",
    displayName: await getProjectTaskMockDetailName(
      projectCode,
      taskId.value,
      isReviewTaskDetail.value ? "review" : "annotation",
    ),
    taskType: "NORMAL",
    batchNo: 1,
    iterationId: null,
    iterationNo: null,
    status: "annotating",
    annotatorId: 1,
    assigneeName: "标注员A",
    sampleCount: embodiedSamples?.length ?? vlaSamples?.length ?? 6,
    startedAt: "2026-09-23",
    deadlineAt: "2026-09-30",
    samples:
      embodiedSamples ??
      vlaSamples ??
      Array.from({ length: 6 }, (_, index) => ({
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
        ? "annotationTask.detail.sampleFilters.unreviewedOrRecheck"
        : "annotationTask.detail.sampleFilters.unsubmittedOrRework",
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

/** 返修或复审仍属待处理；有独立进度的任务用样本状态，其余保留旧演示映射。 */
function isSampleProcessed(sample: AnnotationTaskSample): boolean {
  if (sample.issueLevel === "mustFix") return false;
  if (designTask.value || isVlaDemoTask.value || embodiedTool.value)
    return sample.status === "completed";
  return isReviewTaskDetail.value
    ? sample.issueLevel === "none"
    : sample.issueLevel !== "none";
}

const filteredSamples = computed(() => {
  const keyword = sampleSearch.value.trim().toLowerCase();
  const source = designTask.value
    ? (detail.value?.samples ?? [])
    : samples.value;
  // AI筛选按实际生成结果识别，不复用传统样例的质检问题标签。
  const generatedSampleIds = new Set(
    llmContext.value?.task.samples
      .filter((sample) => sample.status === "generated" && sample.result)
      .map((sample) => sample.id),
  );
  return source.filter((sample) => {
    const matchesKeyword =
      !keyword || sample.name.toLowerCase().includes(keyword);
    const processed = isSampleProcessed(sample);
    // AI标注是生成来源，返修不会丢失来源；未生成项不能冒充已有AI结果。
    const aiGenerated = llmContext.value
      ? generatedSampleIds.has(sample.id)
      : !designTask.value &&
        !isVlaDemoTask.value &&
        sample.issueLevel === "suggestion";
    const matchesFilter =
      sampleFilter.value === "all" ||
      (sampleFilter.value === "labeled" && processed) ||
      (sampleFilter.value === "unlabeled" && !processed) ||
      (sampleFilter.value === "ai" && aiGenerated);
    return matchesKeyword && matchesFilter;
  });
});

// 独立项目样本先做全量筛选再分页，避免搜索只能命中当前页。
const displayedSamples = computed(() => {
  if (!designTask.value) return filteredSamples.value;
  const start =
    (samplePage.value - 1) * ANNOTATION_TASK_SAMPLE_DEFAULT_PAGE_SIZE;
  return filteredSamples.value.slice(
    start,
    start + ANNOTATION_TASK_SAMPLE_DEFAULT_PAGE_SIZE,
  );
});
const samplePaginationTotal = computed(() =>
  designTask.value ? filteredSamples.value.length : sampleTotal.value,
);
watch([sampleSearch, sampleFilter], () => {
  if (designTask.value) samplePage.value = 1;
});

/** 加载详情顶部及记录信息。 */
async function loadDetail() {
  loading.value = true;
  loadFailed.value = false;
  // 切换任务后先清除旧标题，避免加载失败时保留上一任务名称。
  route.meta.title = undefined;
  try {
    if (isProjectTaskDetail.value) {
      embodiedTool.value = await getEmbodiedTask(
        String(route.params.projectId ?? ""),
        taskId.value,
      );
      const mockDetail = await createProjectTaskMockDetail();
      detail.value = mockDetail;
      const mockQualityRecords =
        designTask.value ||
        embodiedTool.value ||
        isVlaDemoTask.value ||
        taskId.value === "project-task-no-record"
          ? []
          : [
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
            ];
      qualityRecords.value = filterIssueQualityRecords(mockQualityRecords);
      qualityRecordTotal.value = qualityRecords.value.length;
      route.meta.title = detail.value.displayName;
      setLayoutPath?.(() => [
        {
          path: isManagerProjectTask.value
            ? "/project-management"
            : "/task-management",
          title: t(
            isManagerProjectTask.value
              ? "navigation.menus.projectManagement"
              : "navigation.menus.taskManagement",
          ),
        },
        {
          path: `${
            isManagerProjectTask.value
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
        path: "/task-management",
        title: t("navigation.menus.taskManagement"),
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
  // 医疗入口提示建设中，点云任务跳转本工程工具。
  if (designTask.value) {
    openDesignWorkbench(sample);
    return;
  }
  const designerCode = detail.value?.designerCode;
  if (!taskId.value || !sample?.id || !designerCode) {
    message.warning(t("annotationTask.feedback.workbenchFailed"));
    return;
  }

  // 本地具身任务使用明确工具绑定；其他工具继续使用现有接口分发。
  if (embodiedTool.value?.toolCode === EMBODIED_DESIGNER_CODE) {
    const query = new URLSearchParams({
      projectId: String(route.params.projectId),
      taskId: taskId.value,
      itemId: sample.id,
      entry: route.fullPath.startsWith("/project-management/")
        ? "project-management"
        : "task-management",
    });
    if (isReviewTaskDetail.value) query.set("mode", "review");
    window.open(
      `${import.meta.env.BASE_URL}uitool/embodied-annotation?${query}`,
      "_blank",
      "noopener,noreferrer",
    );
    return;
  }

  goToScenarioWorkbench(designerCode, {
    taskId: taskId.value,
    itemId: sample.id,
    status: detail.value?.status,
  });
}

/** 医疗与点云分别打开独立路由，保留原型项目、任务及样本上下文。 */
function openDesignWorkbench(sample?: AnnotationTaskSample) {
  const projectId = String(route.params.projectId ?? "");
  const { href } = router.resolve({
    name:
      projectId === LANE_LINE_PROJECT_CODE
        ? "lane-line-designer"
        : projectId === MEDICAL_PROJECT_CODE
          ? "medical-annotation-workbench"
          : "point-cloud-designer",
    query: {
      projectId,
      taskId: taskId.value,
      itemId: sample?.id,
    },
  });
  window.open(href, "_blank", "noopener,noreferrer");
}

/** VLA顶部与卡片共用入口，保证指定样本ID传入工作台。 */
function openVlaWorkbench(sample?: AnnotationTaskSample) {
  if (!sample?.id || !taskId.value) {
    message.warning(t("annotationTask.feedback.workbenchFailed"));
    return;
  }
  const query = new URLSearchParams({
    projectId: String(route.params.projectId),
    taskId: taskId.value,
    itemId: sample.id,
  });
  window.open(
    `${import.meta.env.BASE_URL}${VLA_WORKBENCH_PATH}?${query}`,
    "_blank",
    "noopener,noreferrer",
  );
}
/** VLA卡片状态区分完成、进行中与待标注，避免借用质检问题标记。 */
function getVlaSampleStatusText(sample: AnnotationTaskSample): string {
  const percent = Number(sample.location?.confirmedPercent ?? 0);
  return t(
    percent === 100
      ? "vlaWorkbench.completed"
      : percent > 0
        ? "vlaWorkbench.inProgress"
        : "vlaWorkbench.pending",
    { percent },
  );
}

/** 按项目分发静态演示与各业务工作台，保留业务任务的样本上下文。 */
function handleOpenWorkbench() {
  const projectId = String(route.params.projectId ?? "");
  // OCC 只是静态演示，直接打开项目随附的工作台 HTML。
  if (
    isProjectTaskDetail.value &&
    !isReviewTaskDetail.value &&
    projectId === OCC_DEMO_PROJECT_CODE
  ) {
    window.open(OCC_WORKBENCH_URL, "_blank", "noopener,noreferrer");
    return;
  }
  if (llmContext.value) {
    openLlmWorkbench();
    return;
  }
  if (designTask.value && !isReviewTaskDetail.value) {
    openDesignWorkbench(detail.value?.samples[0]);
    return;
  }
  if (
    isProjectTaskDetail.value &&
    !isReviewTaskDetail.value &&
    !embodiedTool.value &&
    projectId === VLA_DESIGN_PROJECT_CODE
  ) {
    openVlaWorkbench(detail.value?.samples[0]);
    return;
  }
  if (
    isProjectTaskDetail.value &&
    !isReviewTaskDetail.value &&
    projectId === "PJ202609230001"
  ) {
    const { href } = router.resolve({
      name: "image-annotation-workbench",
      query: {
        projectId,
        taskId: taskId.value,
        itemId: detail.value?.samples[0]?.id,
      },
    });
    window.open(href, "_blank", "noopener,noreferrer");
    return;
  }
  if (isProjectTaskDetail.value && !embodiedTool.value) {
    message.info(t("taskManagement.feedback.projectBuilding"));
    return;
  }
  openWorkbench(detail.value?.samples[0]);
}

/** 使用样本对应的 itemId（页面模型中的 id）定位进入工作台。 */
function handleOpenSampleWorkbench(sample: AnnotationTaskSample) {
  openWorkbench(sample);
}

/** 设计样本定位到各自工具，具身入口保留任务绑定的实际素材ID。 */
function handleOpenProjectSample(sample: AnnotationTaskSample) {
  if (llmContext.value) {
    openLlmWorkbench(sample.id);
    return;
  }
  if (designTask.value) openDesignWorkbench(sample);
  else if (embodiedTool.value) openWorkbench(sample);
  else if (isVlaDemoTask.value) openVlaWorkbench(sample);
}

/** 独立项目样本标签按任务类型与实际提交进度显示。 */
function getDesignSampleStatusText(sample: AnnotationTaskSample): string {
  // 合并筛选不合并样本状态，返修／复审仍在卡片中单独识别。
  if (sample.issueLevel === "mustFix")
    return t(
      isReviewTaskDetail.value
        ? "annotationTask.detail.sampleFilters.reviewRework"
        : "annotationTask.detail.sampleFilters.rework",
    );
  const submitted = isSampleProcessed(sample);
  const key = isReviewTaskDetail.value
    ? submitted
      ? "reviewed"
      : "unreviewed"
    : submitted
      ? "labeled"
      : "unlabeled";
  return t(`annotationTask.detail.sampleFilters.${key}`);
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
async function handleDetailAction() {
  const context = llmContext.value;
  if (canStartWorkflow.value && context && !actionLoading.value) {
    actionLoading.value = true;
    try {
      const project = await runLlmPendingTasks(
        context.project.projectCode,
        taskId.value,
      );
      const task = project.tasks.find(
        ({ annotationTaskId }) => annotationTaskId === taskId.value,
      );
      if (task?.generation === "failed") {
        const firstError = task.samples.find((sample) => sample.error)?.error;
        message.error(firstError || t("annotationTask.feedback.actionFailed"));
      } else if (task?.generation === "ready") {
        message.success(t("taskManagement.feedback.annotationSubmitted"));
      }
      await loadDetail();
    } catch (cause) {
      message.error(
        cause instanceof Error
          ? cause.message
          : t("annotationTask.feedback.actionFailed"),
      );
    } finally {
      actionLoading.value = false;
    }
    return;
  }
  // 试标提交由模型完成后的自动流程负责，详情入口仅保留禁用展示。
  if (isTrialAnnotation.value) return;
  if (isProjectTaskDetail.value) {
    if (!isReviewTaskDetail.value) {
      const projectCode = String(route.params.projectId ?? "");
      try {
        await submitProjectAnnotationTask(projectCode, taskId.value);
        message.success(t("taskManagement.feedback.annotationSubmitted"));
        handleBack();
      } catch (error: unknown) {
        // 持久化失败停留详情，不能提前完成任务或返回列表。
        message.error(
          error instanceof Error
            ? error.message
            : t("annotationTask.feedback.actionFailed"),
        );
      }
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
async function handleReviewDecision(
  decision: "reject" | "pass",
): Promise<void> {
  const projectCode = String(route.params.projectId ?? "");
  // 本类驳回必须记录具体原因；普通任务沿用既有演示交互。
  if (llmContext.value && decision === "reject") {
    const reason = ref("");
    Modal.confirm({
      title: t("llmImageProject.reason"),
      centered: true,
      content: () =>
        h(Input.TextArea, {
          value: reason.value,
          rows: 4,
          "onUpdate:value": (value: string) => {
            reason.value = value;
          },
        }),
      async onOk() {
        await decideLlmTask(
          projectCode,
          taskId.value,
          "reject",
          reason.value,
          llmContext.value?.project.revision,
        );
        handleBack();
      },
    });
    return;
  }
  try {
    if (llmContext.value)
      await decideLlmTask(
        projectCode,
        taskId.value,
        decision,
        undefined,
        llmContext.value.project.revision,
      );
    else
      await applyProjectTaskReviewDecision(projectCode, taskId.value, decision);
    message.success(
      t(
        decision === "reject"
          ? "taskManagement.feedback.reviewRejected"
          : "taskManagement.feedback.reviewPassed",
      ),
    );
    handleBack();
  } catch (error: unknown) {
    // 审核保存失败保留详情，供用户重试同一结论。
    message.error(
      error instanceof Error
        ? error.message
        : t("annotationTask.feedback.actionFailed"),
    );
  }
}

/** 进入四级审核记录列表；项目经理和操作员沿用各自任务入口。 */
function handleOpenQualityRecords(): void {
  const isManagerEntry =
    route.name === "project-management-task-annotation-detail";
  void router.push({
    name: isManagerEntry
      ? "project-management-task-review-records"
      : "project-task-review-records",
    params: {
      projectId: route.params.projectId,
      taskId: taskId.value,
    },
  });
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
  void router.push({ name: "task-management" });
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
/** 试标标注任务沿用提交入口，审核任务仍使用原审核操作。 */
const isTrialAnnotation = computed(
  () => Boolean(llmContext.value?.task.isTrial) && !isReviewTaskDetail.value,
);
const canStartWorkflow = computed(() => {
  const context = llmContext.value;
  return (
    !!context?.project.config.workflow &&
    !isReviewTaskDetail.value &&
    context.task.status === "waiting" &&
    !context.task.requiresInspection &&
    (context.task.isTrial || context.project.gateOpen) &&
    ["waiting", "paused", "failed"].includes(context.task.generation)
  );
});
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

watch([taskId, () => route.params.projectId], () => {
  // 同一详情组件切换任务时清理旧样本，避免短暂展示上一个任务的数据。
  if (taskId.value) {
    detail.value = null;
    designTask.value = null;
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
    :class="{
      'project-task-detail-page': isProjectTaskDetail,
      'point-cloud-task-detail-page': designTask,
    }"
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
            <a-button
              v-if="isProjectTaskDetail"
              type="link"
              class="annotation-task-quality-records-link"
              :disabled="qualityRecords.length === 0"
              @click="handleOpenQualityRecords"
              >{{ t("annotationTask.detail.qualityRecords") }}</a-button
            >
            <template v-if="isReviewTaskDetail">
              <a-button
                v-if="embodiedTool || llmContext"
                class="annotation-task-workbench-button"
                @click="handleOpenWorkbench"
                ><LinkOutlined />{{
                  t("annotationTask.actions.workbench")
                }}</a-button
              >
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
                v-if="
                  canStartWorkflow ||
                  isTrialAnnotation ||
                  canSubmitQuality ||
                  canCompleteIterative
                "
                class="annotation-task-submit-button"
                :disabled="isTrialAnnotation && !canStartWorkflow"
                :type="
                  canStartWorkflow || canSubmitQuality || canCompleteIterative
                    ? 'primary'
                    : 'default'
                "
                :loading="actionLoading"
                @click="handleDetailAction"
                ><SendOutlined />{{
                  canStartWorkflow
                    ? t("opsWorkflows.platform.projectRun")
                    : canCompleteIterative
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
        <div
          class="annotation-task-samples-scroll"
          :class="{
            'annotation-task-samples-scroll--empty':
              displayedSamples.length === 0,
          }"
        >
          <a-spin v-if="displayedSamples.length > 0" :spinning="false">
            <div v-if="isProjectTaskDetail" class="project-task-sample-grid">
              <article
                v-for="(sample, index) in displayedSamples"
                :key="sample.id"
                class="project-task-sample-card"
                :role="
                  designTask || embodiedTool || isVlaDemoTask || llmContext
                    ? 'button'
                    : undefined
                "
                :tabindex="
                  designTask || embodiedTool || isVlaDemoTask || llmContext
                    ? 0
                    : undefined
                "
                :aria-label="
                  designTask || embodiedTool || isVlaDemoTask || llmContext
                    ? sample.name
                    : undefined
                "
                @click="handleOpenProjectSample(sample)"
                @keydown.enter="handleOpenProjectSample(sample)"
                @keydown.space.prevent="handleOpenProjectSample(sample)"
              >
                <div class="project-task-sample-preview">
                  <img
                    v-if="llmContext"
                    :src="getLlmSampleImage(sample.id)"
                    :alt="sample.name"
                    class="atd-llm-image"
                  />
                </div>
                <div class="project-task-sample-content">
                  <strong
                    v-if="
                      designTask || embodiedTool || isVlaDemoTask || llmContext
                    "
                    >{{ sample.name }}</strong
                  >
                  <strong v-else
                    >样本 {{ String(index + 1).padStart(3, "0") }}</strong
                  >
                  <div class="project-task-sample-tags">
                    <template v-if="designTask || embodiedTool">
                      <a-tag
                        :color="
                          isSampleProcessed(sample) ? 'success' : 'default'
                        "
                      >
                        {{ getDesignSampleStatusText(sample) }}
                      </a-tag>
                    </template>
                    <template v-else-if="isVlaDemoTask">
                      <a-tag
                        :color="
                          sample.status === 'completed' ? 'success' : 'default'
                        "
                        >{{ getVlaSampleStatusText(sample) }}</a-tag
                      >
                    </template>
                    <template v-else-if="isReviewTaskDetail">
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
            v-else
            :description="t('annotationTask.detail.samplesEmpty')"
          />
        </div>
        <div
          v-if="samplePaginationTotal > 0"
          class="annotation-task-sample-pagination flex justify-end m-t-16"
        >
          <a-pagination
            :current="samplePage"
            :page-size="ANNOTATION_TASK_SAMPLE_DEFAULT_PAGE_SIZE"
            :total="samplePaginationTotal"
            :show-size-changer="false"
            :show-total="formatSamplePaginationTotal"
            @change="handleSamplePageChange"
          />
        </div>
      </a-card>

      <div v-if="!isProjectTaskDetail" class="annotation-task-records m-t-16">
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
  padding: 18px 20px 20px;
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
.annotation-task-submit-button:not(:disabled) {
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
  padding: 8px 0 0;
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
/* 空态占据样本内容区，避免空网格和滚动区将其推向卡片底部。 */
.annotation-task-samples-scroll--empty {
  display: flex;
  min-height: 360px;
  align-items: center;
  justify-content: center;
}
.project-task-samples-card .annotation-task-sample-pagination {
  margin-top: auto !important;
  padding-top: 16px;
}
.point-cloud-task-detail-page .annotation-task-detail-card,
.point-cloud-task-detail-page :deep(.ant-card-head),
.point-cloud-task-detail-page .annotation-task-sample-pagination {
  flex-shrink: 0;
}
.point-cloud-task-detail-page .project-task-samples-card {
  overflow: hidden;
}
.point-cloud-task-detail-page
  .project-task-samples-card
  > :deep(.ant-card-body) {
  min-height: 0;
}
.point-cloud-task-detail-page .annotation-task-samples-scroll {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
}
.point-cloud-task-detail-page .project-task-sample-card {
  cursor: pointer;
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
.atd-llm-image {
  width: 100%;
  height: 100%;
  object-fit: contain;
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
