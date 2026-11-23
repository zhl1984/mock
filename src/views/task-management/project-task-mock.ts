import { readMockStorage, writeMockStorage } from "@/api/mock-storage";
import { getProjectDesignRows } from "@/api/project-design";
import { taskManagementProjectSeeds } from "@/api/task-management-projects";
import {
  LANE_LINE_PROJECT_CODE,
  LANE_LINE_SAMPLE_TOTAL,
  MEDICAL_PROJECT_CODE,
} from "@/api/project-design-seed";
import { getMedicalProjectTaskRows } from "@/api/medical-project-task";
import { i18n } from "@/locales";
import { getLlmTaskRows } from "@/api/llm-image-project/task-adapter";
import {
  decideLlmTask,
  getLlmProject,
  runLlmPendingTasks,
} from "@/api/llm-image-project";
import {
  getPointCloudProjectTaskRows,
  migratePointCloudProjectTaskRows,
  POINT_CLOUD_PROJECT_CODE,
} from "@/api/point-cloud-project-task";

export type ProjectTaskType = "annotation" | "review";
export type ProjectTaskStatus = "pending" | "running" | "completed";
export type ProjectTaskReviewDecision = "reject" | "pass";

export type ProjectTaskRow = {
  id: string;
  taskName: string;
  type: ProjectTaskType;
  status: ProjectTaskStatus;
  sampleTotal: number;
  unclaimedSamples: number;
  claimedSamples: number;
  processedSamples: number;
  assigneeName?: string;
  rework?: boolean;
  /** 本类项目的状态说明独立于原任务主状态，不影响传统任务筛选。 */
  llmState?: string;
  isTrial?: boolean;
  reviewLevel?: number;
};

const STORAGE_PREFIX = "project-task-mocks:";
const ROAD_2D_PROJECT_CODE = "PJ202609230001";
// Only known legacy names are migrated; user-renamed and custom tasks remain intact.
const road2DTaskNames: Record<string, { legacy: string; key: string }> = {
  "project-task-1": { legacy: "医学影像标注任务", key: "road2DAnnotation" },
  "project-task-2": { legacy: "医学影像审核任务", key: "road2DReview" },
  "project-task-3": {
    legacy: "医学影像标注任务二",
    key: "intersection2DAnnotation",
  },
  "project-task-4": { legacy: "历史影像审核任务", key: "intersection2DReview" },
  "project-task-5": {
    legacy: "待领取影像标注任务",
    key: "pedestrian2DAnnotation",
  },
  "project-task-6": { legacy: "已完成影像审核任务", key: "pedestrian2DReview" },
};
// 固定任务 ID 与业务名称对应，兼容旧快照的顺序及已保存任务状态。
const embodiedTaskNameKeys: Record<string, string> = {
  "project-task-1": "graspAnnotation",
  "project-task-2": "graspReview",
  "project-task-3": "trajectoryAnnotation",
  "project-task-4": "trajectoryReview",
  "project-task-5": "intentAnnotation",
  "project-task-6": "intentReview",
};

const defaultRows: ProjectTaskRow[] = [
  {
    id: "project-task-1",
    taskName: "医学影像标注任务",
    type: "annotation",
    status: "completed",
    sampleTotal: 1200,
    unclaimedSamples: 0,
    claimedSamples: 1200,
    processedSamples: 1200,
    assigneeName: "未分配",
  },
  {
    id: "project-task-2",
    taskName: "医学影像审核任务",
    type: "review",
    status: "running",
    sampleTotal: 1200,
    unclaimedSamples: 180,
    claimedSamples: 1020,
    processedSamples: 640,
    assigneeName: "未分配",
  },
  {
    id: "project-task-3",
    taskName: "医学影像标注任务二",
    type: "annotation",
    status: "running",
    sampleTotal: 800,
    unclaimedSamples: 200,
    claimedSamples: 600,
    processedSamples: 360,
    assigneeName: "未分配",
  },
  {
    id: "project-task-4",
    taskName: "历史影像审核任务",
    type: "review",
    status: "pending",
    sampleTotal: 800,
    unclaimedSamples: 800,
    claimedSamples: 0,
    processedSamples: 0,
    assigneeName: "未分配",
  },
  {
    id: "project-task-5",
    taskName: "待领取影像标注任务",
    type: "annotation",
    status: "pending",
    sampleTotal: 500,
    unclaimedSamples: 500,
    claimedSamples: 0,
    processedSamples: 0,
    assigneeName: "未分配",
  },
  {
    id: "project-task-6",
    taskName: "已完成影像审核任务",
    type: "review",
    status: "completed",
    sampleTotal: 500,
    unclaimedSamples: 0,
    claimedSamples: 500,
    processedSamples: 500,
    assigneeName: "未分配",
  },
];

/** 深复制任务列表，避免页面直接修改默认 Mock 定义。 */
function cloneRows(rows: ProjectTaskRow[]): ProjectTaskRow[] {
  return rows.map((row) => ({ ...row }));
}

/** 验证恢复的任务快照，拒绝缺字段或无效状态，空集合保持为空。 */
function isTaskRows(value: unknown): value is ProjectTaskRow[] {
  return (
    Array.isArray(value) &&
    value.every((row: unknown) => {
      if (typeof row !== "object" || row === null) return false;
      const item = row as Record<string, unknown>;
      return (
        typeof item.id === "string" &&
        typeof item.taskName === "string" &&
        (item.type === "annotation" || item.type === "review") &&
        (item.status === "pending" ||
          item.status === "running" ||
          item.status === "completed") &&
        [
          item.sampleTotal,
          item.unclaimedSamples,
          item.claimedSamples,
          item.processedSamples,
        ].every(
          (count) =>
            typeof count === "number" && Number.isFinite(count) && count >= 0,
        ) &&
        (item.assigneeName === undefined ||
          typeof item.assigneeName === "string") &&
        (item.rework === undefined || typeof item.rework === "boolean")
      );
    })
  );
}

/** 按项目列表名称迁移任务默认名，保留自定义名称与全部业务状态。 */
export async function getProjectTaskMockRows(
  projectCode: string,
): Promise<ProjectTaskRow[]> {
  const llmRows = await getLlmTaskRows(projectCode);
  if (llmRows) return llmRows;
  const saved = await readMockStorage(
    `${STORAGE_PREFIX}${projectCode}`,
    isTaskRows,
  );
  // 车道线样例只有第 1 批，使用独立项目键保留已保存的指派。
  if (projectCode === LANE_LINE_PROJECT_CODE) {
    return cloneRows(
      saved ?? [
        {
          id: "lane-line-task-1",
          taskName: i18n.global.t("laneLineDesigner.batchName"),
          type: "annotation",
          status: "running",
          sampleTotal: LANE_LINE_SAMPLE_TOTAL,
          unclaimedSamples: 0,
          claimedSamples: LANE_LINE_SAMPLE_TOTAL,
          processedSamples: 0,
          assigneeName: "林玥",
        },
      ],
    );
  }
  // 新医疗项目使用独立文件键；已保存空集合和自定义任务不回填默认样例。
  if (projectCode === MEDICAL_PROJECT_CODE) {
    return cloneRows(saved ?? getMedicalProjectTaskRows());
  }
  // 点云样例和迁移均按明确项目编号分发，其他项目继续沿用现有任务。
  if (projectCode === POINT_CLOUD_PROJECT_CODE) {
    const rows = saved
      ? migratePointCloudProjectTaskRows(saved)
      : getPointCloudProjectTaskRows();
    if (saved?.some((row, index) => row.id !== rows[index]?.id)) {
      await saveProjectTaskMockRows(projectCode, rows);
    }
    return rows;
  }
  const rows = cloneRows(saved ?? defaultRows);
  // 两个入口使用独立项目编号，均从对应列表的同一份项目数据匹配名称。
  const project =
    (await getProjectDesignRows()).find(
      (item) => item.projectCode === projectCode,
    ) ??
    taskManagementProjectSeeds.find((item) => item.projectCode === projectCode);
  // 医学影像沿用医疗样例；未知项目不猜名称，其余内置项目与新建项目共用命名。
  if (
    !project ||
    projectCode === "PJ202609230001" ||
    projectCode === "PJ202609220001"
  )
    return rows;
  const embodied = project.projectName === "测试具身智能";
  const renamed = rows.map((row) => {
    const index = defaultRows.findIndex((item) => item.id === row.id);
    const original = defaultRows[index];
    // 普通项目只迁移已知默认名称，未知任务、自定义名称及类型不符的记录保留。
    if (
      !original ||
      original.type !== row.type ||
      (!embodied && row.taskName !== original.taskName)
    )
      return row;
    const nameKey = embodiedTaskNameKeys[row.id];
    return {
      ...row,
      taskName:
        embodied && nameKey
          ? i18n.global.t(`taskManagement.projectTasks.designNames.${nameKey}`)
          : i18n.global.t(
              `taskManagement.projectTasks.designNames.project${row.type === "review" ? "Review" : "Annotation"}`,
              {
                projectName: project.projectName,
                batch: Math.floor(index / 2) + 1,
              },
            ),
    };
  });
  // 旧记录和首次样例写入成功才返回；失败由页面反馈且原快照保持不变。
  if (
    !saved ||
    renamed.some((row, index) => row.taskName !== rows[index]?.taskName)
  ) {
    await saveProjectTaskMockRows(projectCode, renamed);
  }
  return renamed;
}

/** 列表与两种详情共用任务记录；未知任务或错误详情类型不显示其他任务名称。 */
export async function getProjectTaskMockDetailName(
  projectCode: string,
  taskId: string,
  type: ProjectTaskType,
): Promise<string> {
  const task = (await getProjectTaskMockRows(projectCode)).find(
    (row) => row.id === taskId && row.type === type,
  );
  // 已删除或未知任务进入现有加载错误状态，避免显示其他任务的名称。
  if (!task || task.type !== type)
    throw new Error(i18n.global.t("annotationTask.detail.loadFailed"));
  return task.taskName;
}

/** 写入成功后调用方才更新显示，保证列表、标注与审核详情共享已保存状态。 */
async function saveProjectTaskMockRows(
  projectCode: string,
  rows: ProjectTaskRow[],
): Promise<void> {
  await writeMockStorage(`${STORAGE_PREFIX}${projectCode}`, rows);
}

/** 应用审核结论：通过时完成审核；驳回时保持审核并恢复标注任务。 */
export async function applyProjectTaskReviewDecision(
  projectCode: string,
  reviewTaskId: string,
  decision: ProjectTaskReviewDecision,
): Promise<ProjectTaskRow[]> {
  if (await getLlmProject(projectCode)) {
    await decideLlmTask(projectCode, reviewTaskId, decision);
    return (await getLlmTaskRows(projectCode)) ?? [];
  }
  const rows = await getProjectTaskMockRows(projectCode);
  const reviewTask = rows.find((row) => row.id === reviewTaskId);
  if (reviewTask?.type === "review" && decision === "pass") {
    reviewTask.status = "completed";
  }

  if (decision === "reject") {
    const annotationTask = rows.find((row) => row.type === "annotation");
    if (annotationTask) {
      annotationTask.status = "running";
      annotationTask.rework = true;
    }
  }

  await saveProjectTaskMockRows(projectCode, rows);
  return cloneRows(rows);
}

/** 提交标注任务：完成当前标注任务，审核任务继续保持进行中。 */
export async function submitProjectAnnotationTask(
  projectCode: string,
  annotationTaskId: string,
): Promise<ProjectTaskRow[]> {
  if (await getLlmProject(projectCode)) {
    await runLlmPendingTasks(projectCode, annotationTaskId);
    return (await getLlmTaskRows(projectCode)) ?? [];
  }
  const rows = await getProjectTaskMockRows(projectCode);
  const annotationTask = rows.find((row) => row.id === annotationTaskId);
  if (annotationTask?.type === "annotation") {
    annotationTask.status = "completed";
    annotationTask.rework = false;
    annotationTask.unclaimedSamples = 0;
    annotationTask.claimedSamples = annotationTask.sampleTotal;
    annotationTask.processedSamples = annotationTask.sampleTotal;
  }
  await saveProjectTaskMockRows(projectCode, rows);
  return cloneRows(rows);
}

/** 本地设计态重新指派任务负责人。 */
export async function reassignProjectTaskMock(
  projectCode: string,
  taskId: string,
  assigneeName: string,
): Promise<ProjectTaskRow[]> {
  const rows = await getProjectTaskMockRows(projectCode);
  const task = rows.find((row) => row.id === taskId);
  if (task) task.assigneeName = assigneeName;
  await saveProjectTaskMockRows(projectCode, rows);
  return cloneRows(rows);
}

/** 领取待开始任务；领取后进入进行中并在项目文件持久化。 */
export async function claimProjectTaskMock(
  projectCode: string,
  taskId: string,
): Promise<ProjectTaskRow[]> {
  const rows = await getProjectTaskMockRows(projectCode);
  const task = rows.find((row) => row.id === taskId);
  if (task?.status === "pending") task.status = "running";
  await saveProjectTaskMockRows(projectCode, rows);
  return cloneRows(rows);
}
