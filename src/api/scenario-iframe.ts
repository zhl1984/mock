/** 场景工作台 v0.8-1010 协议；不包含由其他模块维护的计时心跳。 */
import http from "@/api/http";

export type ScenarioIframeId = number | string;
/** 动态标签配置与几何数据只约束为 JSON，不推测具体场景的字段。 */
export type ScenarioIframeJson =
  | string
  | number
  | boolean
  | null
  | ScenarioIframeJson[]
  | { [key: string]: ScenarioIframeJson };
/** 后端业务包装；提交样本等成功响应允许没有 data。 */
export interface ScenarioIframeResponse<T> {
  code: string | number;
  message?: string | null;
  data?: T | null;
}

/** Long 时间戳在文档示例中以字符串返回，保留精度而不强制转换。 */
export type ScenarioIframeTimestamp = number | string;
export interface ScenarioIframePageQuery {
  pageNo?: number;
  pageSize?: number;
}
/** 质检历史可按样本筛选；省略 itemId 时保持任务范围查询。 */
export interface ScenarioIframeQualityRecordsQuery
  extends ScenarioIframePageQuery {
  itemId?: ScenarioIframeId;
  /** 筛选已归档历史，current 不受筛选影响。 */
  issueLevel?: ScenarioIframeIssueLevel;
  keyword?: string;
}
export interface ScenarioIframePage<T> {
  pageNo: number;
  pageSize: number;
  total: number;
  list: T[];
}
/** 样本审核状态由 task-items 返回，旧服务允许缺省。 */
export type ScenarioIframeSampleStatus =
  | "UNREVIEWED"
  | "REWORK_REVIEW"
  | "REVIEWED";
export interface ScenarioIframeSample {
  itemId: number;
  itemName: string;
  itemOrder: number;
  itemStatus?: ScenarioIframeSampleStatus;
}
export interface ScenarioIframeTask {
  id: number;
  /** 文档未穷举任务类型编码，保留后端原始值。 */
  taskType: string;
  productionTaskType: string;
  projectCode: string;
  designerId: number;
  annotatorId: number;
  taskName?: string;
  annotatorName?: string;
  status: "COMPLETED" | "ANNOTATING" | "QUALITY_CHECKING" | "REWORKING";
  samples: ScenarioIframeSample[];
}
export interface ScenarioIframeToolBinding {
  toolId: number;
  toolCode: string;
  toolName: string;
  toolDescription: string | null;
  toolPropertyCode: string | null;
  toolPropertyType: string | null;
  toolPropertyName: string | null;
}
export interface ScenarioIframeLabelAttribute {
  attributeId: number;
  attributeName: string;
  config: ScenarioIframeJson;
  attributeDescription: string | null;
  /** 未配置排序时后端返回 null，展示层按默认顺序处理。 */
  sortOrder: number | null;
  /** 示例省略此字段，未绑定工具时可不返回。 */
  toolBindings?: ScenarioIframeToolBinding[];
}
export interface ScenarioIframeLabel {
  labelId: number;
  labelType: ScenarioIframeLabelType;
  labelName: string;
  labelColor: string | null;
  attributes: ScenarioIframeLabelAttribute[];
  /** 标签绑定单个绘制工具，未配置时为 null。 */
  toolBinding: ScenarioIframeToolBinding | null;
}
export interface ScenarioIframeLabelConfig {
  taskId: number;
  projectCode: string;
  labelTemplateId: number;
  labelTemplateVersionId: number;
  labels: ScenarioIframeLabel[];
}
export interface ScenarioIframeFrame {
  frameId: number;
  frameKey: string;
  sequenceNo: number;
  timestamp: ScenarioIframeTimestamp;
}
export interface ScenarioIframeRepresentation {
  id: number;
  sequenceNo: number;
  representationType: string;
  fileName: string;
  url: string;
}
export interface ScenarioIframeResource {
  id: number;
  role: string;
  resourceKind: string;
  channelKey: string;
  representations: ScenarioIframeRepresentation[];
}
export interface ScenarioIframeFrameResources {
  frameId: number;
  sequenceNo: number;
  timestamp: ScenarioIframeTimestamp;
  resources: ScenarioIframeResource[];
}
export interface ScenarioIframeResourcesResult {
  itemId: number;
  list: ScenarioIframeFrameResources[];
}
/** 资源查询 frameIds 必填；必须非空、不重复且全部属于指定样本。 */
export interface ScenarioIframeResourcesQuery {
  frameIds: number[];
}
export type ScenarioIframeTargetType = "GLOBAL" | "FRAME" | "SEGMENT";
/** FRAME 必须显式提供 frameIds，空数组表示查询全部帧。 */
export interface ScenarioIframeAnnotationsQuery {
  scope: {
    targetTypes: ScenarioIframeTargetType[];
    frameIds?: number[];
  };
  /** 默认清除人工删除记录及被删除或修改覆盖的预标注；请求携带此值，过滤在前端执行。 */
  clearDeletes?: boolean;
}
/** 人工结果使用 frontObject；modelObject 可省略，不要求人工编辑同步模型表示。 */
export interface ScenarioIframeClassAttributes {
  modelObject?: ScenarioIframeJson;
  frontObject: ScenarioIframeJson;
  /** PC 关键帧唯一持久化字段，缺失或非布尔值按 false 处理。 */
  keyFrame?: boolean;
}
export type ScenarioIframeReviewAction = "ADD" | "MODIFY" | "DELETE";
/** 人工操作与插值生成方式；与来源、人工覆盖关系分别保存。 */
export type ScenarioIframeGenerationType = "MANUAL" | "INTERPOLATION";
export interface ScenarioIframeAnnotationObject {
  id: number;
  name: string | null;
  labelId: number;
  labelAttributes: ScenarioIframeJson;
  source: "HUMAN" | "MODEL";
  originObjectId: number | null;
  trackId: string | null;
  /** MODEL/DELETE 为 null；旧结果允许缺省，沿用接口的默认与保留规则。 */
  generationType?: ScenarioIframeGenerationType | null;
  reviewAction: ScenarioIframeReviewAction | null;
  classAttributes: ScenarioIframeClassAttributes | null;
  confidence: number;
  createdBy: number | null;
  createdByName: string | null;
  createdAt: string;
  updatedAt: string;
}
export interface ScenarioIframeGlobalLabelAttribute {
  /** 全局 JSON 中的可选 ID，沿用后端返回值，不作为保存成功的依据。 */
  id?: number | null;
  name: string;
  labelId: number;
  labelAttributes: ScenarioIframeJson;
}
export interface ScenarioIframeAnnotationsResult {
  itemId: number;
  annotationResultId: number;
  scope: ScenarioIframeAnnotationsQuery["scope"];
  GLOBAL?: ScenarioIframeGlobalLabelAttribute[];
  FRAME?: { frameId: number; objects: ScenarioIframeAnnotationObject[] }[];
  SEGMENT?: ScenarioIframeAnnotationObject[];
}
/** 新增必须提供请求内唯一 frontId，更新必须提供已有人工对象 id。 */
type ScenarioIframeObjectIdentity =
  | { id: number; frontId?: string }
  | { id?: null; frontId: string };

/** 操作标记表示人工结果与模型的关系，不表示本次数据库新增或更新。 */
type ScenarioIframeObjectContent = {
  labelAttributes?: ScenarioIframeJson;
  trackId?: string | null;
  generationType?: ScenarioIframeGenerationType | null;
} & (
  | {
      reviewAction: "ADD";
      originObjectId?: null;
      name: string;
      labelId: number;
      classAttributes: ScenarioIframeClassAttributes;
    }
  | {
      reviewAction: "MODIFY";
      originObjectId: number;
      name: string;
      labelId: number;
      classAttributes: ScenarioIframeClassAttributes;
    }
  | {
      reviewAction: "DELETE";
      originObjectId: number;
      name?: string | null;
      labelId?: number | null;
      classAttributes?: null;
    }
);
export type ScenarioIframeAnnotationInput = ScenarioIframeObjectIdentity &
  ScenarioIframeObjectContent;
/** Partitions omitted from this request are not written. Empty arrays retain clear semantics. */
export interface ScenarioIframeSaveAnnotationsInput {
  clearDeletes?: boolean;
  GLOBAL?: ScenarioIframeAnnotationInput[];
  SEGMENT?: ScenarioIframeAnnotationInput[];
  FRAME?: { frameId: number; objects: ScenarioIframeAnnotationInput[] }[];
}
export type ScenarioIframeIssueLevel = "MUST_FIX" | "SUGGESTION";
export interface ScenarioIframeQualityIssue {
  issueSource: "MANUAL";
  issueLevel: ScenarioIframeIssueLevel;
  trackId: string;
  annotationObjectId: number | null;
  annotationObjectName: string | null;
  description: string;
}
/**
 * 质检问题历史记录。
 * 接口按问题逐条返回扁平列表，不按审核批次嵌套 samples/issues。
 */
export interface ScenarioIframeQualityRecord {
  id: number;
  qualityTaskId: number;
  itemId: number;
  itemName: string;
  /** 对象轨道标识；样本级问题为空。 */
  trackId: string | null;
  annotationObjectId: number | null;
  annotationObjectName: string | null;
  issueLevel: ScenarioIframeIssueLevel;
  description: string;
  createdAt: string;
  /** 问题创建人（审核人）姓名，用于按审核人分组展示。 */
  createdByName: string | null;
}
export interface ScenarioIframeQualityIssueInput {
  itemId?: number;
  itemName?: string;
  trackId?: string;
  annotationObjectId?: number;
  annotationObjectName?: string;
  issueLevel: ScenarioIframeIssueLevel;
  description: string;
}
/** 正在审核和历史分组里的单条问题。id 用于编辑和删除。 */
export interface ScenarioIframeQualityIssueDetail {
  id: number;
  qualityTaskId: number;
  itemId: number;
  itemName: string;
  annotationObjectId: number | null;
  annotationObjectName: string | null;
  trackId: string | null;
  issueLevel: ScenarioIframeIssueLevel;
  description: string;
  createdBy: number;
  createdByName: string;
  createdAt: string;
  updatedBy: number;
  updatedAt: string;
}
/** 当前样本尚未归档的问题和操作权限。无问题时 issues 为空数组，审核人信息仍返回。 */
export interface ScenarioIframeQualityCurrent {
  qualityTaskId: number;
  itemId: number;
  itemName: string;
  reviewerId: number;
  reviewerName: string;
  editable: boolean;
  canReview: boolean;
  blockedReason: string | null;
  issues: ScenarioIframeQualityIssueDetail[];
}
/** 一次审核归档后的分组。id 是分组 ID，组内 issues[].id 才是问题 ID。 */
export interface ScenarioIframeQualityHistoryGroup {
  id: number;
  qualityTaskId: number;
  itemId: number;
  itemName: string;
  operationLogId: number;
  reviewerId: number;
  reviewerName: string;
  reviewResult: "APPROVED" | "REJECTED";
  recordTime: string;
  issueCount: number;
  issues: ScenarioIframeQualityIssueDetail[];
}
/**
 * 分组查询结果。不传 itemId 时 current 为 null，history 覆盖任务下全部样本。
 * 与审核提交的 ScenarioIframeQualityReviewResult 不是同一个结构。
 */
export interface ScenarioIframeQualityReviewRecords {
  current: ScenarioIframeQualityCurrent | null;
  history: ScenarioIframePage<ScenarioIframeQualityHistoryGroup>;
}
/** 编辑正在审核的问题。只改级别和描述，不改批注目标。 */
export interface ScenarioIframeQualityIssueUpdate {
  issueLevel: ScenarioIframeIssueLevel;
  description: string;
}
/** 按审核请求示例允许仅提交结果；意见独立保存，可选字段保留供其他调用方使用。 */
export type ScenarioIframeQualityReviewInput =
  | { reviewResult: "APPROVED" }
  | {
      reviewResult: "REJECTED";
      reason?: string;
      feedbackType?: "MUST_FIX" | "SUGGESTION";
    };
/** 复用仓库已有 OHIF 接口契约，不将 studyId 猜测为新字段。 */
export interface ScenarioIframeOhifStudy {
  studyInstanceUID: string;
}
/** 元数据与审核响应在设计文档中尚未定义，显式保留 unknown。 */
export type ScenarioIframeOhifMetadata = unknown;
export type ScenarioIframeQualityReviewResult = unknown;

/** Minimal response contract shared by both HTTP implementations. */
export interface ScenarioHttpResponse<T> {
  data: T;
  message?: string;
}
/** Transport interface limited to the requests used by this module. */
export interface ScenarioHttpClient {
  get<T>(
    url: string,
    config?: { params?: object },
  ): Promise<ScenarioHttpResponse<T>>;
  post<T>(url: string, data?: unknown): Promise<ScenarioHttpResponse<T>>;
}

/** Build business requests with an explicitly selected transport. */
/** 校验业务码，优先返回内层业务消息，其次采用外层消息。 */
function assertSuccess<T>(
  response: ScenarioHttpResponse<ScenarioIframeResponse<T>>,
): void {
  // HTTP 200/400 都可能 fulfilled，不能以 HTTP 状态替代业务成功判定。
  if (String(response.data?.code) !== "0") {
    throw new Error(
      response.data?.message ||
        (response as { message?: string }).message ||
        "Scenario workbench request failed",
    );
  }
}

/** 提取必需数据，缺失时拒绝，避免向调用方返回伪造的空业务对象。 */
function requiredData<T>(
  response: ScenarioHttpResponse<ScenarioIframeResponse<T>>,
): T {
  assertSuccess(response);
  // false 与 0 是合法响应，只有 null/undefined 表示缺失。
  if (response.data.data == null)
    throw new Error("Scenario workbench response data is missing");
  return response.data.data;
}

/** 校验列表结构，避免成功码下的错误结构引发页面遍历异常。 */
function requireArray(value: unknown): void {
  if (!Array.isArray(value))
    throw new Error("Scenario workbench list is invalid");
}

/** 查询 taskId 对应任务及样本列表；返回原始任务模型。 */
export async function getScenarioIframeTaskApi(
  taskId: ScenarioIframeId,
): Promise<ScenarioIframeTask> {
  const data = requiredData(
    await http.get<ScenarioIframeResponse<ScenarioIframeTask>>(
      `/production/task-items/${taskId}`,
    ),
  );
  requireArray(data.samples);
  return data;
}

/** 标签配置的三种类型；未指定筛选时返回完整 labels。 */
export type ScenarioIframeLabelType = "NORMAL" | "GLOBAL" | "ACTION_SEGMENT";

/** 查询任务标签配置；可按 labelType 从统一 labels 集合选取面板所需配置。 */
export async function getScenarioIframeLabelConfigApi(
  taskId: ScenarioIframeId,
  labelType?: ScenarioIframeLabelType,
): Promise<ScenarioIframeLabelConfig> {
  const data = requiredData(
    await http.get<ScenarioIframeResponse<ScenarioIframeLabelConfig>>(
      `/production/annotation-tasks/${taskId}/label-config`,
    ),
  );
  requireArray(data.labels);
  // 后端仍返回完整配置；只替换过滤后的集合，不修改响应原始数据。
  return labelType
    ? {
        ...data,
        labels: data.labels.filter((label) => label.labelType === labelType),
      }
    : data;
}

/** 按 itemId 查询分页帧列表；不传 query 时保留旧调用的服务端默认分页。 */
export async function getScenarioIframeFramesApi(
  itemId: ScenarioIframeId,
  query?: ScenarioIframePageQuery,
): Promise<ScenarioIframePage<ScenarioIframeFrame>> {
  const params =
    query?.pageNo !== undefined || query?.pageSize !== undefined
      ? {
          ...(query?.pageNo !== undefined ? { pageNo: query.pageNo } : {}),
          ...(query?.pageSize !== undefined
            ? { pageSize: query.pageSize }
            : {}),
        }
      : undefined;
  const data = requiredData(
    await http.get<
      ScenarioIframeResponse<ScenarioIframePage<ScenarioIframeFrame>>
    >(
      `/production/annotation-items/${itemId}/frames`,
      params ? { params } : undefined,
    ),
  );
  requireArray(data.list);
  return data;
}

/** 根据样本和必填 frameIds 查询帧资源及资源的多种表示。 */
export async function queryScenarioIframeResourcesApi(
  itemId: ScenarioIframeId,
  input: ScenarioIframeResourcesQuery,
): Promise<ScenarioIframeResourcesResult> {
  const data = requiredData(
    await http.post<ScenarioIframeResponse<ScenarioIframeResourcesResult>>(
      `/production/annotation-items/${itemId}/frames/resources/query`,
      input,
    ),
  );
  requireArray(data.list);
  return data;
}

/** 查询指定帧结果；clearDeletes 默认过滤删除记录及删除、修改覆盖的模型对象，保留人工修改。 */
/** Filter deletion and model overrides independently inside each partition or frame. */
function filterDeletedObjects<
  T extends {
    id?: number | null;
    source?: string;
    reviewAction?: string | null;
    originObjectId?: number | null;
  },
>(objects: T[]): T[] {
  const overridden = new Set(
    objects
      .filter(
        (object) =>
          object.source === "HUMAN" &&
          ["DELETE", "MODIFY"].includes(object.reviewAction ?? ""),
      )
      .map((object) => object.originObjectId)
      .filter((id) => id != null),
  );
  return objects.filter(
    (object) =>
      !(object.source === "HUMAN" && object.reviewAction === "DELETE") &&
      !(
        object.source === "MODEL" &&
        object.id != null &&
        overridden.has(object.id)
      ),
  );
}

export async function queryScenarioIframeAnnotationsApi(
  taskId: ScenarioIframeId,
  itemId: ScenarioIframeId,
  input: ScenarioIframeAnnotationsQuery,
): Promise<ScenarioIframeAnnotationsResult> {
  const { clearDeletes = true, scope } = input;
  if (
    !scope ||
    !Array.isArray(scope.targetTypes) ||
    scope.targetTypes.some(
      (type) => !["GLOBAL", "FRAME", "SEGMENT"].includes(type),
    ) ||
    (scope.targetTypes.includes("FRAME") && !Array.isArray(scope.frameIds))
  ) {
    throw new Error(
      "Annotation query scope requires explicit frameIds for FRAME",
    );
  }
  const data = requiredData(
    await http.post<ScenarioIframeResponse<ScenarioIframeAnnotationsResult>>(
      `/production/annotation-tasks/${taskId}/items/${itemId}/annotation-results/query`,
      { scope },
    ),
  );
  for (const type of scope.targetTypes) requireArray(data[type]);
  if (!clearDeletes) return data;
  return {
    ...data,
    ...(data.GLOBAL ? { GLOBAL: filterDeletedObjects(data.GLOBAL) } : {}),
    ...(data.SEGMENT ? { SEGMENT: filterDeletedObjects(data.SEGMENT) } : {}),
    ...(data.FRAME
      ? {
          FRAME: data.FRAME.map((frame) => {
            requireArray(frame.objects);
            return { ...frame, objects: filterDeletedObjects(frame.objects) };
          }),
        }
      : {}),
  };
}

/** 保存完整人工快照；clearDeletes 默认 false 交由后端处理，返回后端布尔结果。 */
export async function saveScenarioIframeAnnotationsApi(
  taskId: ScenarioIframeId,
  itemId: ScenarioIframeId,
  input: ScenarioIframeSaveAnnotationsInput,
): Promise<boolean> {
  return requiredData(
    await http.post<ScenarioIframeResponse<boolean>>(
      `/production/annotation-tasks/${taskId}/items/${itemId}/annotation-results/save`,
      { ...input, clearDeletes: input.clearDeletes ?? false },
    ),
  );
}

/**
 * 查询正在审核和已归档分组。
 * current 不分页；history.total 是分组数。不传 itemId 时 current 为 null。
 */
export async function getScenarioIframeQualityRecordsApi(
  qualityTaskId: ScenarioIframeId,
  query: ScenarioIframeQualityRecordsQuery = {},
): Promise<ScenarioIframeQualityReviewRecords> {
  const data = requiredData(
    await http.get<ScenarioIframeResponse<ScenarioIframeQualityReviewRecords>>(
      `/production/quality-tasks/${qualityTaskId}/quality-records`,
      { params: query, redirectOnNotFound: false },
    ),
  );
  if (data.current != null) requireArray(data.current.issues);
  if (!data.history) throw new Error("Scenario workbench list is invalid");
  requireArray(data.history.list);
  data.history.list.forEach((group) => requireArray(group.issues));
  return data;
}

/**
 * 编辑正在审核的问题，只提交级别和描述。
 * 历史问题不能通过这个接口修改。
 */
export async function updateScenarioIframeQualityIssueApi(
  qualityTaskId: ScenarioIframeId,
  issueId: ScenarioIframeId,
  input: ScenarioIframeQualityIssueUpdate,
): Promise<void> {
  assertSuccess(
    await http.put<ScenarioIframeResponse<unknown>>(
      `/production/quality-tasks/${qualityTaskId}/quality-issues/${issueId}`,
      input,
      { redirectOnNotFound: false },
    ),
  );
}

/** 删除正在审核的问题。删除后该目标可以重新添加批注。 */
export async function deleteScenarioIframeQualityIssueApi(
  qualityTaskId: ScenarioIframeId,
  issueId: ScenarioIframeId,
): Promise<void> {
  assertSuccess(
    await http.delete<ScenarioIframeResponse<unknown>>(
      `/production/quality-tasks/${qualityTaskId}/quality-issues/${issueId}`,
      { redirectOnNotFound: false },
    ),
  );
}

/** 保存质检任务下单个问题；输入样本或对象关联与描述，返回问题 ID。 */
export async function saveScenarioIframeQualityIssueApi(
  qualityTaskId: ScenarioIframeId,
  input: ScenarioIframeQualityIssueInput,
): Promise<number> {
  return requiredData(
    await http.post<ScenarioIframeResponse<number>>(
      `/production/quality-tasks/${qualityTaskId}/quality-issues`,
      input,
    ),
  );
}

/** 提交 taskId 下当前样本；成功响应不包含业务 data。 */
export async function submitScenarioIframeSampleApi(
  taskId: ScenarioIframeId,
  itemId: ScenarioIframeId,
): Promise<void> {
  assertSuccess(
    await http.post<ScenarioIframeResponse<never>>(
      `/production/annotation-tasks/${taskId}/items/${itemId}/submit`,
    ),
  );
}

/** 审核指定质检样本；驳回须携带原因和意见类型，响应结构待后端补充。 */
export async function reviewScenarioIframeSampleApi(
  taskId: ScenarioIframeId,
  itemId: ScenarioIframeId,
  input: ScenarioIframeQualityReviewInput,
): Promise<ScenarioIframeQualityReviewResult> {
  const response = await http.post<
    ScenarioIframeResponse<ScenarioIframeQualityReviewResult>
  >(`/production/quality-tasks/${taskId}/items/${itemId}/review`, input);
  assertSuccess(response);
  return response.data.data;
}

/** GET 查询 itemId 下全部 DCM 元数据；文档未定义响应，返回原始数据供后续收窄。 */
export async function getScenarioIframeOhifMetadataApi(
  itemId: ScenarioIframeId,
): Promise<ScenarioIframeOhifMetadata> {
  const response = await http.get<ScenarioIframeOhifMetadata>(
    `/production/annotation-tasks/ohif/metadata/${itemId}`,
  );
  return response.data;
}

/** GET 查询样本影像 study；沿用已有接口包装，返回含 studyInstanceUID 的对象。 */
export async function getScenarioIframeOhifStudyApi(
  itemId: ScenarioIframeId,
): Promise<ScenarioIframeOhifStudy> {
  return requiredData(
    await http.get<ScenarioIframeResponse<ScenarioIframeOhifStudy>>(
      `/production/annotation-tasks/ohif/${itemId}`,
    ),
  );
}
