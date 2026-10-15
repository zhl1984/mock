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

/** 读取项目任务 Mock；当前标签页没有有效状态时恢复默认任务链路。 */
export function getProjectTaskMockRows(projectCode: string): ProjectTaskRow[] {
  try {
    const saved = JSON.parse(
      sessionStorage.getItem(`${STORAGE_PREFIX}${projectCode}`) ?? "null",
    ) as unknown;
    if (Array.isArray(saved) && saved.length) {
      return cloneRows(saved as ProjectTaskRow[]);
    }
  } catch {
    // 会话数据损坏时恢复默认 Mock。
  }
  return cloneRows(defaultRows);
}

/** 保存项目任务状态，供列表、标注详情和审核详情共享。 */
function saveProjectTaskMockRows(
  projectCode: string,
  rows: ProjectTaskRow[],
): void {
  sessionStorage.setItem(
    `${STORAGE_PREFIX}${projectCode}`,
    JSON.stringify(rows),
  );
}

/** 应用审核结论：通过时完成审核；驳回时保持审核并恢复标注任务。 */
export function applyProjectTaskReviewDecision(
  projectCode: string,
  reviewTaskId: string,
  decision: ProjectTaskReviewDecision,
): ProjectTaskRow[] {
  const rows = getProjectTaskMockRows(projectCode);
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

  saveProjectTaskMockRows(projectCode, rows);
  return cloneRows(rows);
}

/** 提交标注任务：完成当前标注任务，审核任务继续保持进行中。 */
export function submitProjectAnnotationTask(
  projectCode: string,
  annotationTaskId: string,
): ProjectTaskRow[] {
  const rows = getProjectTaskMockRows(projectCode);
  const annotationTask = rows.find((row) => row.id === annotationTaskId);
  if (annotationTask?.type === "annotation") {
    annotationTask.status = "completed";
    annotationTask.rework = false;
    annotationTask.unclaimedSamples = 0;
    annotationTask.claimedSamples = annotationTask.sampleTotal;
    annotationTask.processedSamples = annotationTask.sampleTotal;
  }
  saveProjectTaskMockRows(projectCode, rows);
  return cloneRows(rows);
}

/** 本地设计态重新指派任务负责人。 */
export function reassignProjectTaskMock(
  projectCode: string,
  taskId: string,
  assigneeName: string,
): ProjectTaskRow[] {
  const rows = getProjectTaskMockRows(projectCode);
  const task = rows.find((row) => row.id === taskId);
  if (task) task.assigneeName = assigneeName;
  saveProjectTaskMockRows(projectCode, rows);
  return cloneRows(rows);
}

/** 领取待开始任务；领取后进入进行中并在当前会话内持久化。 */
export function claimProjectTaskMock(
  projectCode: string,
  taskId: string,
): ProjectTaskRow[] {
  const rows = getProjectTaskMockRows(projectCode);
  const task = rows.find((row) => row.id === taskId);
  if (task?.status === "pending") task.status = "running";
  saveProjectTaskMockRows(projectCode, rows);
  return cloneRows(rows);
}
