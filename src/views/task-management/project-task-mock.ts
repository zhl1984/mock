import { readMockStorage, writeMockStorage } from "@/api/mock-storage";
import { getCreatedProjectDesignDetail } from "@/api/project-design";
import { MEDICAL_PROJECT_CODE } from "@/api/project-design-seed";
import { getMedicalProjectTaskRows } from "@/api/medical-project-task";
import { i18n } from "@/locales";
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

/** 仅匹配指定的新建演示项目，不把递增项目编号当作业务类型。 */
async function isEmbodiedDesignProject(projectCode: string): Promise<boolean> {
  return (
    projectCode.startsWith("PJLOCAL") &&
    (await getCreatedProjectDesignDetail(projectCode))?.projectName ===
      "测试具身智能"
  );
}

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

/** 恢复项目独立任务；医疗使用专属样例，旧项目保留既有迁移、进度及空集合。 */
export async function getProjectTaskMockRows(
  projectCode: string,
): Promise<ProjectTaskRow[]> {
  const saved = await readMockStorage(
    `${STORAGE_PREFIX}${projectCode}`,
    isTaskRows,
  );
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
  // Rename by stable project/task IDs without touching progress or the workbench binding.
  if (projectCode === ROAD_2D_PROJECT_CODE) {
    const renamed = rows.map((row) => {
      const definition = road2DTaskNames[row.id];
      return definition && row.taskName === definition.legacy
        ? {
            ...row,
            taskName: i18n.global.t(
              `taskManagement.projectTasks.designNames.${definition.key}`,
            ),
          }
        : row;
    });
    if (renamed.some((row, index) => row.taskName !== rows[index]?.taskName)) {
      await saveProjectTaskMockRows(projectCode, renamed);
    }
    return renamed;
  }
  if (!(await isEmbodiedDesignProject(projectCode))) return rows;
  const renamed = rows.map((row) => {
    const nameKey = embodiedTaskNameKeys[row.id];
    // 未知任务可能是后续业务添加的记录，不替换其名称或补造默认任务。
    return {
      ...row,
      taskName: nameKey
        ? i18n.global.t(`taskManagement.projectTasks.designNames.${nameKey}`)
        : row.taskName,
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

/** 独立医疗、道路、点云和具身详情使用任务原名，其他项目保留既有演示文案。 */
export async function getProjectTaskMockDetailName(
  projectCode: string,
  taskId: string,
  type: ProjectTaskType,
): Promise<string> {
  if (
    projectCode !== POINT_CLOUD_PROJECT_CODE &&
    projectCode !== ROAD_2D_PROJECT_CODE &&
    projectCode !== MEDICAL_PROJECT_CODE &&
    !(await isEmbodiedDesignProject(projectCode))
  ) {
    return i18n.global.t(
      `taskManagement.projectTasks.designNames.legacy${type === "review" ? "Review" : "Annotation"}`,
    );
  }
  const task = (await getProjectTaskMockRows(projectCode)).find(
    (row) => row.id === taskId,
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
