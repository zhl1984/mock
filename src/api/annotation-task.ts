import utils from "@/utils";
import type {
  AnnotationTask,
  AnnotationTaskDetail,
  AnnotationTaskListParams,
  AnnotationTaskListResult,
  AnnotationTaskQualityRecord,
  AnnotationTaskSample,
  AnnotationTaskSamplesParams,
  AnnotationTaskSamplesResult,
  AnnotationTaskStatistics,
  AnnotationTaskValidationRecord,
  AnnotationWorkbenchSession,
} from "@/views/annotation-task/types";
import { getAggregateStatus } from "@/views/annotation-task/utils";

export const ANNOTATION_TASK_DEFAULT_PAGE = 1;
export const ANNOTATION_TASK_DEFAULT_PAGE_SIZE = 10;
export const ANNOTATION_TASK_SAMPLE_DEFAULT_PAGE_SIZE = 30;

let mockTasks: AnnotationTask[] = [
  {
    id: "annotation-task-001",
    projectId: "project-001",
    projectName: "甲状腺超声数据",
    displayName: "甲状腺超声数据·第 1 批常规任务",
    taskType: "normal",
    status: "annotating",
    assigneeName: "张三",
    sampleCount: 120,
    startedAt: "2026-08-10T09:00:00+08:00",
    deadlineAt: "2026-08-18T18:00:00+08:00",
    workbenchType: "medical",
    roundInfo: { name: "初检", current: 1, total: 3, description: "依次质检" },
    checkScope: {
      name: "全检 · 本任务 120 个样本",
      description: "抽检范围仅限当前标注任务",
    },
  },
  {
    id: "annotation-task-002",
    projectId: "project-002",
    projectName: "城市道路点云",
    displayName: "城市道路点云·第 2 轮第 1 批训练任务",
    taskType: "training",
    status: "reviewing",
    assigneeName: "李四",
    sampleCount: 80,
    startedAt: "2026-08-08T10:30:00+08:00",
    deadlineAt: "2026-08-16T18:00:00+08:00",
    workbenchType: "pointCloud",
    roundInfo: {
      name: "复核",
      current: 2,
      total: 3,
      description: "复核标注结果",
    },
    checkScope: {
      name: "全检 · 本任务 80 个样本",
      description: "抽检范围仅限当前标注任务",
    },
  },
  {
    id: "annotation-task-003",
    projectId: "project-003",
    projectName: "肺部 CT 数据",
    displayName: "肺部 CT 数据·第 3 批常规任务",
    taskType: "normal",
    status: "qualityChecking",
    assigneeName: "王五",
    sampleCount: 60,
    startedAt: "2026-08-07T08:00:00+08:00",
    deadlineAt: "2026-08-15T18:00:00+08:00",
    workbenchType: "medical",
    roundInfo: { name: "初检", current: 1, total: 2, description: "依次质检" },
    checkScope: {
      name: "抽检 · 本任务 60 个样本",
      description: "按质量方案抽取样本",
    },
  },
  {
    id: "annotation-task-004",
    projectId: "project-004",
    projectName: "道路设施点云",
    displayName: "道路设施点云·第 1 批返修任务",
    taskType: "normal",
    status: "reworking",
    assigneeName: "赵六",
    sampleCount: 45,
    startedAt: "2026-08-05T13:00:00+08:00",
    deadlineAt: "2026-08-14T18:00:00+08:00",
    workbenchType: "pointCloud",
    roundInfo: {
      name: "返修",
      current: 1,
      total: 1,
      description: "根据质检结果返修",
    },
    checkScope: {
      name: "全检 · 本任务 45 个样本",
      description: "抽检范围仅限当前标注任务",
    },
  },
  {
    id: "annotation-task-005",
    projectId: "project-005",
    projectName: "腹部超声数据",
    displayName: "腹部超声数据·第 4 批常规任务",
    taskType: "normal",
    status: "completed",
    assigneeName: "钱七",
    sampleCount: 30,
    startedAt: "2026-08-01T09:00:00+08:00",
    deadlineAt: "2026-08-12T18:00:00+08:00",
    workbenchType: "medical",
    roundInfo: {
      name: "终检",
      current: 3,
      total: 3,
      description: "流程已完成",
    },
    checkScope: {
      name: "全检 · 本任务 30 个样本",
      description: "抽检范围仅限当前标注任务",
    },
  },
];

function clone<T>(value: T): T {
  return utils.cloneDeep(value);
}

function normalizePage(
  page = ANNOTATION_TASK_DEFAULT_PAGE,
  pageSize = ANNOTATION_TASK_DEFAULT_PAGE_SIZE,
) {
  if (
    !Number.isInteger(page) ||
    page < 1 ||
    !Number.isInteger(pageSize) ||
    pageSize < 1
  ) {
    throw new Error("Invalid pagination parameters");
  }
  return { page, pageSize };
}

function createStatistics(
  tasks: readonly AnnotationTask[],
): AnnotationTaskStatistics {
  const statistics: AnnotationTaskStatistics = {
    annotating: 0,
    qualityChecking: 0,
    reworking: 0,
    completed: 0,
  };
  tasks.forEach((task) => {
    statistics[getAggregateStatus(task.status)] += 1;
  });
  return statistics;
}

/** 查询标注任务列表、聚合统计和服务端分页结果。接口文档落地后仅替换本方法实现。 */
export async function getAnnotationTaskListApi(
  params: AnnotationTaskListParams = {},
): Promise<AnnotationTaskListResult> {
  const { page, pageSize } = normalizePage(params.page, params.pageSize);
  const keyword = params.keyword?.trim().toLocaleLowerCase() ?? "";
  const filtered = mockTasks.filter((task) => {
    const matchesKeyword = [
      task.displayName,
      task.projectName,
      task.assigneeName,
    ]
      .filter(Boolean)
      .join(" ")
      .toLocaleLowerCase()
      .includes(keyword);
    const aggregateStatus = getAggregateStatus(task.status);
    const matchesStatus =
      !params.status ||
      params.status === "all" ||
      aggregateStatus === params.status;
    return matchesKeyword && matchesStatus;
  });
  const startIndex = (page - 1) * pageSize;
  return {
    list: clone(filtered.slice(startIndex, startIndex + pageSize)),
    total: filtered.length,
    page,
    pageSize,
    statistics: createStatistics(mockTasks),
  };
}

/** 查询详情顶部信息、规则校验记录与质检记录。 */
export async function getAnnotationTaskDetailApi(
  taskId: string,
): Promise<AnnotationTaskDetail> {
  const task = mockTasks.find((item) => item.id === taskId);
  if (!task) throw new Error(`Annotation task not found: ${taskId}`);
  return clone({
    ...task,
    reviewLabelScope: [
      { id: "label-001", name: "目标区域" },
      { id: "label-002", name: "病灶属性" },
    ],
    validationRecords: createValidationRecords(task).sort((left, right) =>
      right.submittedAt.localeCompare(left.submittedAt),
    ),
    qualityRecords: createQualityRecords(task).sort((left, right) =>
      right.submittedAt.localeCompare(left.submittedAt),
    ),
  });
}

/** 查询详情样本，默认每页 30 条供五列网格展示。 */
export async function getAnnotationTaskSamplesApi(
  taskId: string,
  params: AnnotationTaskSamplesParams = {},
): Promise<AnnotationTaskSamplesResult> {
  const { page, pageSize } = normalizePage(
    params.page,
    params.pageSize ?? ANNOTATION_TASK_SAMPLE_DEFAULT_PAGE_SIZE,
  );
  const task = mockTasks.find((item) => item.id === taskId);
  if (!task) throw new Error(`Annotation task not found: ${taskId}`);
  const samples: AnnotationTaskSample[] = Array.from(
    { length: task.sampleCount },
    (_, index) => ({
      id: `${task.id}-sample-${index + 1}`,
      code: `S-${String(index + 1).padStart(4, "0")}`,
      name: `样本 ${index + 1}`,
      issueLevel:
        index % 13 === 0 ? "mustFix" : index % 7 === 0 ? "suggestion" : "none",
      issueCount: index % 13 === 0 ? 2 : index % 7 === 0 ? 1 : 0,
      issueSummary:
        index % 13 === 0
          ? "存在标签缺失，请补充必填属性"
          : index % 7 === 0
            ? "建议检查轮廓边界"
            : undefined,
      issueDetail:
        index % 13 === 0
          ? {
              objectName: "车辆目标",
              comment: "标签属性不完整，请补充车辆类型和车道属性。",
              handling: "必须修改",
              location: `第 ${index + 1} 帧，目标 1`,
            }
          : index % 7 === 0
            ? {
                objectName: "道路边界",
                comment: "轮廓边界与可见区域存在轻微偏差。",
                handling: "建议复核",
                location: `第 ${index + 1} 帧，目标 2`,
              }
            : undefined,
      issues:
        index % 13 === 0
          ? [
              {
                objectName: "样本",
                comment: "整体未标注",
                handling: "必须修改",
                location: "",
              },
              {
                objectName: "卡车1",
                comment: "连续帧 Track ID 连续性异常",
                handling: "必须修改",
                location: `Frame urban-lidar-${String(index + 3).padStart(3, "0")} - 车辆3D框`,
              },
            ]
          : index % 7 === 0
            ? [
                {
                  objectName: "卡车2",
                  comment: "3D框超出场景关注范围",
                  handling: "建议修改",
                  location: `Frame urban-lidar-${String(index + 4).padStart(3, "0")} - 车辆3D框`,
                },
              ]
            : undefined,
      location: { frame: index + 1 },
    }),
  );
  const startIndex = (page - 1) * pageSize;
  const mustFixCount = samples.filter(
    (sample) => sample.issueLevel === "mustFix",
  ).length;
  const suggestionCount = samples.filter(
    (sample) => sample.issueLevel === "suggestion",
  ).length;
  return {
    list: clone(samples.slice(startIndex, startIndex + pageSize)),
    total: samples.length,
    page,
    pageSize,
    statistics: { mustFix: mustFixCount, suggestion: suggestionCount },
  };
}

/** 查询规则校验记录；详情接口拆分后可直接替换为独立请求。 */
export async function getAnnotationTaskValidationRecordsApi(
  taskId: string,
): Promise<AnnotationTaskValidationRecord[]> {
  const task = await ensureTask(taskId);
  return clone(createValidationRecords(task));
}

/** 查询质检记录；详情接口拆分后可直接替换为独立请求。 */
export async function getAnnotationTaskQualityRecordsApi(
  taskId: string,
): Promise<AnnotationTaskQualityRecord[]> {
  const task = await ensureTask(taskId);
  return clone(createQualityRecords(task));
}

/** 获取工作台会话地址，禁止页面根据任务名称自行推导地址。 */
export async function createAnnotationWorkbenchSessionApi(
  taskId: string,
  sampleId?: string,
): Promise<AnnotationWorkbenchSession> {
  const task = mockTasks.find((item) => item.id === taskId);
  if (!task) throw new Error(`Annotation task not found: ${taskId}`);
  return {
    url: `/workbench?taskId=${encodeURIComponent(taskId)}${sampleId ? `&sampleId=${encodeURIComponent(sampleId)}` : ""}`,
    taskId,
    sampleId,
  };
}

/** 标注员提交质检；后端负责权限与状态迁移。 */
export async function submitAnnotationTaskQualityApi(
  taskId: string,
): Promise<void> {
  const task = await ensureTask(taskId);
  updateTaskStatus(task.id, "qualityChecking");
}

/** 质检员通过任务；后端负责权限与状态迁移。 */
export async function passQualityTaskApi(taskId: string): Promise<void> {
  const task = await ensureTask(taskId);
  updateTaskStatus(task.id, "completed");
}

/** 质检员驳回任务；后端负责权限与状态迁移。 */
export async function failQualityTaskApi(taskId: string): Promise<void> {
  const task = await ensureTask(taskId);
  updateTaskStatus(task.id, "reworking");
}

function updateTaskStatus(
  taskId: string,
  status: AnnotationTask["status"],
): void {
  mockTasks = mockTasks.map((task) =>
    task.id === taskId ? { ...task, status } : task,
  );
}

function createValidationRecords(
  task: AnnotationTask,
): AnnotationTaskValidationRecord[] {
  return task.status === "annotating"
    ? []
    : [
        {
          id: `${task.id}-validation-001`,
          submittedAt: "2026-08-12T15:20:00+08:00",
          ruleId: "RULE-LABEL-001",
          ruleName: "标签完整性校验",
          ruleVersion: "v1.2",
          issueCount: 3,
          summary: "发现 3 个样本缺少必填属性",
          issueSamples: [
            {
              id: `${task.id}-sample-3`,
              code: "S-0003",
              name: "样本 3",
              issueLevel: "mustFix",
              issueCount: 2,
              issueSummary: "标签属性不完整",
              issueDetail: {
                objectName: "车辆目标",
                comment: "标签属性不完整，请补充车辆类型和车道属性。",
                handling: "必须修改",
                location: "第 3 帧，目标 1",
              },
              issues: [
                {
                  objectName: "样本",
                  comment: "整体未标注",
                  handling: "必须修改",
                  location: "",
                },
                {
                  objectName: "卡车1",
                  comment: "连续帧 Track ID 连续性异常",
                  handling: "必须修改",
                  location: "Frame urban-lidar-003 - 车辆3D框",
                },
              ],
              location: { frame: 3 },
            },
          ],
          evidenceObjects: ["目标对象 1", "目标对象 2", "目标对象 3"],
        },
      ];
}

function createQualityRecords(
  task: AnnotationTask,
): AnnotationTaskQualityRecord[] {
  return task.status === "annotating"
    ? []
    : [
        {
          id: `${task.id}-quality-001`,
          submittedAt: "2026-08-12T16:00:00+08:00",
          submitterName: task.assigneeName,
          reviewerName: "质检员",
          result: task.status === "completed" ? "passed" : "failed",
          issueSamples: [
            {
              id: `${task.id}-sample-3`,
              code: "S-0003",
              name: "样本 3",
              issueLevel: "mustFix",
              issueCount: 2,
              issueSummary: "标签属性不完整",
              location: { frame: 3 },
            },
            {
              id: `${task.id}-sample-4`,
              code: "S-0004",
              name: "样本 4",
              issueLevel: "suggestion",
              issueCount: 1,
              issueSummary: "建议复核边界",
              issueDetail: {
                objectName: "道路边界",
                comment: "轮廓边界与可见区域存在轻微偏差。",
                handling: "建议复核",
                location: "第 4 帧，目标 2",
              },
              issues: [
                {
                  objectName: "卡车2",
                  comment: "3D框超出场景关注范围",
                  handling: "建议修改",
                  location: "Frame urban-lidar-004 - 车辆3D框",
                },
              ],
              location: { frame: 4 },
            },
          ],
          comment:
            task.status === "completed" ? "本次质检通过" : "请关注问题样本",
        },
      ];
}

async function ensureTask(taskId: string): Promise<AnnotationTask> {
  const task = mockTasks.find((item) => item.id === taskId);
  if (!task) {
    throw new Error(`Annotation task not found: ${taskId}`);
  }
  return task;
}
