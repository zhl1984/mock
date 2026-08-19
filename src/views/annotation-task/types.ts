export type AnnotationTaskStatus =
  | "annotating"
  | "qualityChecking"
  | "reworking"
  | "reviewing"
  | "completed";

export type AnnotationTaskAggregateStatus =
  | "annotating"
  | "qualityChecking"
  | "reworking"
  | "completed";

export type AnnotationTaskSampleIssueLevel = "none" | "mustFix" | "suggestion";

export type AnnotationTaskSampleIssue = {
  objectName: string;
  comment: string;
  handling: string;
  location: string;
};

export type AnnotationTask = {
  id: string;
  projectId: string;
  projectName: string;
  displayName: string;
  taskType: "normal" | "training";
  status: AnnotationTaskStatus;
  assigneeName?: string;
  sampleCount: number;
  startedAt?: string;
  deadlineAt?: string;
  workbenchType?: string;
  roundInfo?: {
    name: string;
    current: number;
    total: number;
    description?: string;
  };
  checkScope?: {
    name: string;
    description?: string;
  };
};

export type AnnotationTaskStatistics = Record<
  AnnotationTaskAggregateStatus,
  number
>;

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
  issueDetail?: {
    objectName: string;
    comment: string;
    handling: string;
    location: string;
  };
  location?: Record<string, string | number>;
};

export type AnnotationTaskSamplesParams = {
  page?: number;
  pageSize?: number;
};

export type AnnotationTaskSamplesResult = {
  list: AnnotationTaskSample[];
  total: number;
  page: number;
  pageSize: number;
  statistics: {
    mustFix: number;
    suggestion: number;
  };
};

export type AnnotationTaskValidationRecord = {
  id: string;
  submittedAt: string;
  ruleId?: string;
  ruleName: string;
  ruleVersion?: string;
  issueCount: number;
  summary?: string;
  issueSamples?: AnnotationTaskSample[];
  evidenceObjects?: string[];
};

export type AnnotationTaskQualityRecord = {
  id: string;
  submittedAt: string;
  submitterName?: string;
  reviewerName?: string;
  result: "passed" | "failed";
  issueSamples: AnnotationTaskSample[];
  comment?: string;
};

export type AnnotationTaskDetail = AnnotationTask & {
  reviewLabelScope: Array<{ id: string; name: string }>;
  validationRecords: AnnotationTaskValidationRecord[];
  qualityRecords: AnnotationTaskQualityRecord[];
};

export type AnnotationWorkbenchSession = {
  url: string;
  taskId: string;
  sampleId?: string;
  location?: Record<string, string | number>;
};
