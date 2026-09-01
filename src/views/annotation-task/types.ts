export type AnnotationTaskStatus =
  | "annotating"
  | "qualityChecking"
  | "reworking"
  | "completed";

export type AnnotationTaskAggregateStatus = AnnotationTaskStatus;

export type AnnotationTaskSampleIssueLevel = "none" | "mustFix" | "suggestion";

export type AnnotationTaskSampleIssue = {
  objectName: string;
  comment: string;
  handling: string;
  location: string;
};

export type AnnotationTask = {
  id: string;
  projectCode?: string;
  displayName: string;
  taskType?: string;
  batchNo?: number;
  iterationId?: number | null;
  iterationNo?: number | null;
  status: AnnotationTaskStatus;
  annotatorId: number;
  assigneeName?: string;
  sampleCount: number;
  startedAt?: string;
  deadlineAt?: string | null;
};

export type AnnotationTaskStatistics = {
  total: number;
  annotating: number;
  qualityChecking: number;
  reworking: number;
  completed: number;
};

export type AnnotationTaskListParams = {
  status?: AnnotationTaskAggregateStatus | "all";
  keyword?: string;
  page?: number;
  pageSize?: number;
};

export type AnnotationTaskListResult = {
  list: AnnotationTask[];
  total: number;
  page: number;
  pageSize: number;
  statistics: AnnotationTaskStatistics;
};

export type AnnotationTaskSample = {
  id: string;
  code: string;
  name: string;
  issueLevel: AnnotationTaskSampleIssueLevel;
  issueCount: number;
  issueSummary?: string;
  issues?: AnnotationTaskSampleIssue[];
  issueDetail?: AnnotationTaskSampleIssue;
  location?: Record<string, string | number>;
};

export type AnnotationTaskValidationRule = {
  id: string;
  name: string;
  description: string;
  issueSamples: AnnotationTaskSample[];
};

export type AnnotationTaskValidationRecord = {
  id: string;
  submittedAt: string;
  result: "processing" | "passed" | "failed" | "error";
  rules: AnnotationTaskValidationRule[];
};

export type AnnotationTaskDetail = AnnotationTask & {
  samples: AnnotationTaskSample[];
  validationRecords: AnnotationTaskValidationRecord[];
};

export type AnnotationTaskSubmitQualityResult = {
  ruleCheckRecordId: number;
  ruleCheckResult: string;
  annotationTaskId: number;
  qualityTaskId: number | null;
};
