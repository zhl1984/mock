import type {
  AnnotationTaskDetail,
  AnnotationTaskLabelConfig,
  AnnotationTaskListParams,
  AnnotationTaskListResult,
  AnnotationTaskQualityRecordsParams,
  AnnotationTaskQualityRecordsResult,
  AnnotationTaskSample,
  AnnotationTaskSubmitQualityResult,
} from "@/views/annotation-task/types";
import type {
  QualityTaskDetail,
  QualityTaskListParams,
  QualityTaskListResult,
  QualityTaskQualityRecord,
  QualityTaskRecordListParams,
  QualityTaskQualityRecordResult,
  QualityTaskSample,
  QualityTaskStatusSubmitResult,
  QualityTaskSubmitResult,
  QualityTaskValidationRecordResult,
} from "@/views/quality-task/types";
import type {
  CreateQualityCommentInput,
  QualityCommentHistoryItem,
} from "@/api/quality-comment";
import utils from "@/utils";

const date = "2026-11-20T08:00:00Z";
const projectCodes = [
  "PJ202609230001",
  "PJ202609230002",
  "PJ202609230003",
  "PJ202610210001",
];
const states = [
  "annotating",
  "qualityChecking",
  "reworking",
  "completed",
] as const;
const annotations: AnnotationTaskDetail[] = Array.from(
  { length: 32 },
  (_, index) => {
    const id = index + 1;
    const status = states[index % states.length]!;
    const samples: AnnotationTaskSample[] = Array.from(
      { length: 6 + (index % 8) },
      (_, offset) => ({
        id: String(id * 100 + offset + 1),
        code: `S${id}-${offset + 1}`,
        name: `样本 ${offset + 1}`,
        status:
          status === "completed" || status === "qualityChecking"
            ? "completed"
            : status,
        issueLevel: "none",
        issueCount: 0,
      }),
    );
    return {
      id: String(id),
      projectCode: projectCodes[index % projectCodes.length],
      displayName: `标注任务 ${String(id).padStart(2, "0")}`,
      batchNo: id,
      status,
      annotatorId: 1001,
      assigneeName: "林玥",
      sampleCount: samples.length,
      samples,
      validationRecords: [],
      startedAt: date,
      deadlineAt: index % 3 ? "2026-12-01" : null,
    };
  },
);

/** 将标注样本映射为质检任务的固定范围。 */
function createQualityTask(
  task: AnnotationTaskDetail,
  status: QualityTaskDetail["status"],
  id: number,
): QualityTaskDetail {
  return {
    id: String(id),
    annotationTaskId: task.id,
    annotationTaskName: task.displayName,
    displayName: `${task.displayName} · 一级质检`,
    status,
    inspectorId: 1002,
    inspectorName: "韩真",
    sampleCount: task.sampleCount,
    startedAt: date,
    deadlineAt: task.deadlineAt,
    qualitySchemeLevelId: "1",
    qualityLevel: 1,
    qualityRoundName: "一级质检",
    totalQualityLevels: 1,
    checkScope: "FULL",
    executionType: "MANUAL",
    samples: task.samples.map((sample, index) => ({
      id: sample.id,
      code: sample.code,
      name: sample.name,
      order: index + 1,
      issueCount: 0,
      issues: [],
    })),
  };
}
const quality = annotations.flatMap((task) =>
  task.status === "annotating"
    ? []
    : [createQualityTask(task, task.status, Number(task.id) + 1000)],
);
const reviews = new Map<string, QualityTaskQualityRecord[]>();
const comments = new Map<
  string,
  Array<
    Pick<
      QualityCommentHistoryItem,
      "id" | "content" | "createdAt" | "severity"
    > & { itemId: string; objectId?: string; labelName?: string }
  >
>();
let nextQualityId = 1100;
let nextRecordId = 2000;

/** 对筛选后的列表分页，同时隔离页面对记录的修改。 */
function pageOf<T>(rows: T[], page = 1, pageSize = 10) {
  return {
    list: utils.cloneDeep(rows.slice((page - 1) * pageSize, page * pageSize)),
    total: rows.length,
    page,
    pageSize,
  };
}

/** 在相同作用域内筛选任务名称或编号。 */
function matchesKeyword(
  row: { id: string; displayName: string },
  keyword?: string,
): boolean {
  const value = keyword?.trim().toLowerCase();
  return (
    !value ||
    [row.id, row.displayName].some((field) =>
      field.toLowerCase().includes(value),
    )
  );
}

/** 标注列表先按项目定位，再按状态和关键词筛选。 */
export function annotationList(
  params: AnnotationTaskListParams,
): AnnotationTaskListResult {
  const scope = annotations.filter(
    (task) => !params.projectCode || task.projectCode === params.projectCode,
  );
  const statistics = {
    total: scope.length,
    annotating: 0,
    qualityChecking: 0,
    reworking: 0,
    completed: 0,
  };
  scope.forEach((task) => {
    statistics[task.status]++;
  });
  const rows = scope.filter(
    (task) =>
      (!params.status ||
        params.status === "all" ||
        task.status === params.status) &&
      matchesKeyword(task, params.keyword),
  );
  return { ...pageOf(rows, params.page, params.pageSize), statistics };
}

/** 质检列表状态统计基于完整数据。 */
export function qualityList(
  params: QualityTaskListParams,
): QualityTaskListResult {
  const statistics = {
    total: quality.length,
    qualityChecking: 0,
    reworking: 0,
    completed: 0,
  };
  quality.forEach((task) => {
    statistics[task.status]++;
  });
  const rows = quality.filter(
    (task) =>
      (!params.status ||
        params.status === "all" ||
        task.status === params.status) &&
      matchesKeyword(task, params.keyword),
  );
  return { ...pageOf(rows, params.page, params.pageSize), statistics };
}

/** 确保任务查询和写入对缺失编号使用一致的失败行为。 */
function requiredTask<T extends { id: string }>(rows: T[], id: string): T {
  const task = rows.find((row) => row.id === id);
  if (!task) throw new Error("未找到任务");
  return task;
}

/** 返回标注任务及其样本和规则记录的独立副本。 */
export function annotationDetail(id: string): AnnotationTaskDetail {
  return utils.cloneDeep(requiredTask(annotations, id));
}

/** 返回质检任务及样本的独立副本。 */
export function qualityDetail(id: string): QualityTaskDetail {
  return utils.cloneDeep(requiredTask(quality, id));
}

/** 重新指派未完成任务。 */
export function assignAnnotation(
  id: string,
  annotatorId: number,
  assigneeName: string,
): void {
  const task = requiredTask(annotations, id);
  if (task.status === "completed") throw new Error("已完成任务无法改派");
  task.annotatorId = annotatorId;
  task.assigneeName = assigneeName;
}

/** 工作台可使用基础对象类型及可选备注字段。 */
export function annotationLabels(id: string): AnnotationTaskLabelConfig {
  const task = requiredTask(annotations, id);
  return {
    annotationTaskId: Number(task.id),
    projectCode: task.projectCode ?? "",
    sceneId: 2,
    qualityTaskId:
      Number(quality.find((row) => row.annotationTaskId === id)?.id) || null,
    labels: [
      {
        labelId: 1,
        labelName: "车辆",
        attributes: [
          {
            attributeId: 1,
            attributeName: "备注",
            config: {
              valueType: "TEXT",
              defaultValue: "",
              readOnly: false,
              required: false,
            },
            toolBindings: [],
          },
        ],
      },
    ],
  };
}

/** 标注完成后记录规则校验并进入质检。 */
export function submitAnnotation(
  id: string,
): AnnotationTaskSubmitQualityResult {
  const task = requiredTask(annotations, id);
  if (task.status !== "annotating" && task.status !== "reworking")
    throw new Error("当前状态不能提交质检");
  const recordId = nextRecordId++;
  task.validationRecords.unshift({
    id: String(recordId),
    submittedAt: new Date().toISOString(),
    result: "passed",
    rules: [],
  });
  task.samples.forEach((sample) => {
    sample.status = "completed";
  });
  task.status = "qualityChecking";
  const current = quality.find((row) => row.annotationTaskId === id);
  if (current) current.status = "qualityChecking";
  const review =
    current ?? createQualityTask(task, "qualityChecking", nextQualityId++);
  if (!current) quality.unshift(review);
  return {
    ruleCheckRecordId: recordId,
    ruleCheckResult: "PASSED",
    annotationTaskId: Number(id),
    qualityTaskId: Number(review.id),
  };
}

/** 完成迭代复核时直接更新关联标注及质检状态。 */
export function completeAnnotation(id: string): boolean {
  const task = requiredTask(annotations, id);
  task.status = "completed";
  task.samples.forEach((sample) => {
    sample.status = "completed";
  });
  quality
    .filter((row) => row.annotationTaskId === id)
    .forEach((row) => {
      row.status = "completed";
    });
  return true;
}

/** 整理任务规则校验历史，支持指定记录和样本筛选。 */
export function qualityValidation(
  id: string,
  params: QualityTaskRecordListParams,
): QualityTaskValidationRecordResult {
  const task = requiredTask(quality, id);
  const records = requiredTask(
    annotations,
    task.annotationTaskId,
  ).validationRecords;
  const picked = records.filter(
    (row) =>
      params.recordId === undefined || row.id === String(params.recordId),
  );
  return pageOf(
    picked.map((row) => ({
      id: row.id,
      createdAt: row.submittedAt,
      result: row.result,
      rules: row.rules.map((rule) => ({
        id: rule.id,
        name: rule.name,
        description: rule.description,
        samples: task.samples.filter(
          (sample) =>
            rule.issueSamples.some((issue) => issue.id === sample.id) &&
            (params.itemId === undefined ||
              sample.id === String(params.itemId)),
        ),
      })),
    })),
    params.page,
    params.pageSize,
  );
}

/** 为质检历史按样本和严重程度筛选，保留记录级结果。 */
function filterReviewSamples(
  samples: QualityTaskSample[],
  params: QualityTaskRecordListParams,
): QualityTaskSample[] {
  const level =
    params.issueLevel === "MUST_FIX"
      ? "mustFix"
      : params.issueLevel === "SUGGESTION"
        ? "suggestion"
        : undefined;
  return samples.flatMap((sample) => {
    if (params.itemId !== undefined && sample.id !== String(params.itemId))
      return [];
    if (!level) return [sample];
    const issues = sample.issues.filter((issue) => issue.level === level);
    return issues.length
      ? [{ ...sample, issues, issueCount: issues.length }]
      : [];
  });
}

/** 读取质检提交记录，应用记录号及样本范围过滤。 */
export function qualityRecords(
  id: string,
  params: QualityTaskRecordListParams,
): QualityTaskQualityRecordResult {
  requiredTask(quality, id);
  const rows = (reviews.get(id) ?? []).flatMap((record) => {
    if (
      params.submissionId !== undefined &&
      record.id !== String(params.submissionId)
    )
      return [];
    const samples = filterReviewSamples(record.samples, params);
    return samples.length || (params.itemId === undefined && !params.issueLevel)
      ? [{ ...record, samples }]
      : [];
  });
  return pageOf(rows, params.page, params.pageSize);
}

/** 标注端从相同质检提交快照读取处理建议。 */
export function annotationRecords(
  id: string,
  params: AnnotationTaskQualityRecordsParams,
): AnnotationTaskQualityRecordsResult {
  requiredTask(annotations, id);
  const records = quality
    .filter((task) => task.annotationTaskId === id)
    .flatMap(
      (task) =>
        qualityRecords(task.id, {
          ...params,
          page: 1,
          pageSize: Number.MAX_SAFE_INTEGER,
        }).list,
    );
  return pageOf(
    records.map((record) => ({
      id: record.id,
      result: record.result,
      submittedAt: record.createdAt,
      submitterName: record.submitterName,
      inspectorName: record.inspectorName,
      samples: record.samples.map((sample) => ({
        id: sample.id,
        code: sample.code,
        name: sample.name,
        issueLevel: sample.issues.some((issue) => issue.level === "mustFix")
          ? "mustFix"
          : sample.issues.length
            ? "suggestion"
            : "none",
        issueCount: sample.issueCount,
        issueSummary: sample.issueSummary,
        issues: sample.issues.map((issue) => ({
          objectName: issue.objectName ?? "",
          comment: issue.description,
          handling: "",
        })),
      })),
    })),
    params.page,
    params.pageSize,
  );
}

/** 提交结果同步标注和质检任务，并保存当时的样本问题。 */
export function submitQuality(
  id: string,
  result: QualityTaskSubmitResult,
): QualityTaskStatusSubmitResult {
  const task = requiredTask(quality, id);
  if (task.status !== "qualityChecking")
    throw new Error("当前状态不能提交质检结果");
  const annotation = requiredTask(annotations, task.annotationTaskId);
  const status = result === "pass" ? "completed" : "reworking";
  const submissionId = String(nextRecordId++);
  const history = reviews.get(id) ?? [];
  history.unshift({
    id: submissionId,
    result: result === "pass" ? "passed" : "failed",
    createdAt: new Date().toISOString(),
    inspectorName: task.inspectorName,
    submitterName: annotation.assigneeName,
    samples: utils.cloneDeep(task.samples),
  });
  reviews.set(id, history);
  task.status = status;
  annotation.status = status;
  annotation.samples.forEach((sample) => {
    sample.status = status;
    const reviewed = task.samples.find((item) => item.id === sample.id);
    sample.issueCount = reviewed?.issueCount ?? 0;
    sample.issueSummary = reviewed?.issueSummary;
    sample.issueLevel = reviewed?.issues.some(
      (issue) => issue.level === "mustFix",
    )
      ? "mustFix"
      : sample.issueCount
        ? "suggestion"
        : "none";
    sample.issues = reviewed?.issues.map((issue) => ({
      objectName: issue.objectName ?? "",
      comment: issue.description,
      handling: "",
    }));
  });
  return {
    submissionId,
    result,
    qualityTaskStatus: status,
    annotationTaskStatus: status.toUpperCase(),
  };
}

/** 将样本评论同步到当前质检任务，并在会话内保留记录编号。 */
export function createComment(input: CreateQualityCommentInput): string {
  const task = requiredTask(quality, input.qualityTaskId);
  const sample = requiredTask(task.samples, input.itemId);
  const content = input.description.trim();
  if (!content || task.status !== "qualityChecking")
    throw new Error("无法保存质检评论");
  const id = String(nextRecordId++);
  const objectId = input.annotationObjectId ?? undefined;
  const labelName = input.annotationObjectName ?? undefined;
  const entries = comments.get(task.id) ?? [];
  entries.unshift({
    id,
    itemId: sample.id,
    content,
    severity: input.issueLevel,
    createdAt: new Date().toISOString(),
    objectId,
    labelName,
  });
  comments.set(task.id, entries);
  sample.issues.push({
    source: "MANUAL",
    level: input.issueLevel === "MUST_FIX" ? "mustFix" : "suggestion",
    objectId,
    objectName: labelName,
    description: content,
  });
  sample.issueCount = sample.issues.length;
  sample.issueSummary = content;
  return id;
}

/** 关联样本评论可从标注入口或质检入口读取，维持同一历史。 */
export function commentHistory(
  annotationTaskId: string,
  itemId: string | undefined,
  unitType: "SAMPLE" | "CLIP",
  platformSource: string,
  qualityTaskId?: string,
): QualityCommentHistoryItem[] {
  const tasks = qualityTaskId
    ? quality.filter((task) => task.id === qualityTaskId)
    : quality.filter((task) => task.annotationTaskId === annotationTaskId);
  return tasks.flatMap((task) =>
    (comments.get(task.id) ?? [])
      .filter((entry) => !itemId || entry.itemId === itemId)
      .map(
        (entry): QualityCommentHistoryItem => ({
          id: entry.id,
          scope: entry.objectId ? "OBJECT" : "CLIP",
          content: entry.content,
          severity: entry.severity,
          reviewerName: task.inspectorName ?? "",
          createdAt: entry.createdAt,
          target: {
            qualityTaskId: task.id,
            unitType,
            unitId: entry.itemId,
            unitName: task.samples.find((sample) => sample.id === entry.itemId)
              ?.name,
            platformSource,
            objectId: entry.objectId,
            labelName: entry.labelName,
          },
        }),
      ),
  );
}

/** 删除项目成功后清理关联任务，防止任务列表和详情引用已删除项目。 */
export function removeProjectTasks(projectCode: string): void {
  const removed = new Set(
    annotations
      .filter((task) => task.projectCode === projectCode)
      .map((task) => task.id),
  );
  for (let index = quality.length - 1; index >= 0; index -= 1) {
    if (removed.has(quality[index]!.annotationTaskId)) quality.splice(index, 1);
  }
  for (let index = annotations.length - 1; index >= 0; index -= 1) {
    if (removed.has(annotations[index]!.id)) annotations.splice(index, 1);
  }
}
