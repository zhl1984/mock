import http from "@/api/http";
import { i18n } from "@/locales";

export type DatasetStatus = "SUCCESS" | "FAILED" | "CANCELLED";
export type DatasetImportStatus = "WAITING_UPLOAD" | "RUNNING" | DatasetStatus;
export type DatasetImportPhase =
  | "PREPARING_SOURCE"
  | "PARSING"
  | "STORING"
  | "COMPLETED";
export type DatasetUploadMode = "SINGLE" | "MULTIPART";
export type DatasetImportMethod = "BROWSER_UPLOAD" | "OBJECT_STORAGE";
export type DatasetUploadStatus =
  | "INITIALIZING"
  | "UPLOADING"
  | "COMPLETING"
  | "COMPLETED"
  | "ABORTING"
  | "ABORTED"
  | "EXPIRED"
  | "FAILED";

export type Dataset = {
  id: number;
  name: string;
  dataType: string;
  status: DatasetStatus | null;
  itemCount: number;
  projectReferenceCount: number;
  description: string | null;
  isDeleted: boolean;
  createdAt: string | null;
  updatedAt: string | null;
  scenes?: DatasetScene[] | null;
  vectorGeneration?: DatasetVectorGeneration | null;
  createdByName?: string | null;
  importRecord: DatasetImportRecord | null;
};

/** 数据集处理动作由服务端返回可用性与原因。 */
export type DatasetProcessingAction = {
  enabled: boolean;
  reason: string | null;
};
export type DatasetProcessingJob = {
  jobId: number;
  status: string;
  finished: boolean;
  failedCount: number;
  totalCount: number;
};
export type DatasetDetail = Dataset & {
  vectorGeneration?: (DatasetProcessingJob & { generatedCount: number }) | null;
  multimodalLabeling?: {
    promptTemplateId: number | null;
    templateLocked: boolean;
    latestJob: (DatasetProcessingJob & { successCount: number }) | null;
  } | null;
  actions?: {
    runVector?: DatasetProcessingAction | null;
    runMultimodal?: DatasetProcessingAction | null;
  } | null;
};

export type DatasetScene = {
  id: number;
  sceneName: string | null;
  available: boolean;
};

type DatasetVectorGeneration = {
  generatedCount: number;
  totalCount: number;
};

type DatasetCopyReceipt = {
  datasetId: number;
  importId: number;
  datasetName: string;
};

type DatasetCopyResult =
  | { accepted: true; receipt: DatasetCopyReceipt }
  | { accepted: false; retrySameRequest: boolean; message: string };

export type DatasetFormatOption = {
  code: string;
  name: string;
  sourceKinds: string[];
  fileExtensions: string[];
};

export type DatasetTypeOption = {
  code: string;
  name: string;
  itemUnit: string;
  formats: DatasetFormatOption[];
};

/** 数据集创建时可选的提示词模板。 */
export type DatasetPromptTemplateOption = { id: number; name: string };

/** 设计阶段仅返回一条模板；真实模板接口接入后替换此局部模拟。 */
export async function getDatasetPromptTemplatesApi(): Promise<
  DatasetPromptTemplateOption[]
> {
  return [{ id: 12, name: "道路2D工作台标准标注提示词" }];
}

type DatasetImportFields = {
  datasetName: string;
  description?: string | null;
  dataType: string;
  dataFormat: string;
  sceneIds?: number[];
  autoGenerateVectors: boolean;
  autoMultimodalLabeling: boolean;
  promptTemplateId?: number;
  typeConfig?: DatasetImportTypeConfig;
};

/** 按数据类型传递的导入配置；当前仅视频支持按秒抽帧。 */
export type DatasetImportTypeConfig = {
  frameIntervalSeconds: number;
};

export type BrowserDatasetImportInput = DatasetImportFields & {
  importMethod?: "BROWSER_UPLOAD";
  uploadMode?: DatasetUploadMode;
  clientRequestId?: string;
  source: {
    fileName: string;
    sizeBytes: number;
    sha256?: string;
  };
};

export type ObjectStorageDatasetImportInput = DatasetImportFields & {
  importMethod: "OBJECT_STORAGE";
  clientRequestId: string;
  uploadMode?: never;
  source: { relativePath: string };
};

export type CreateDatasetImportInput =
  | BrowserDatasetImportInput
  | ObjectStorageDatasetImportInput;

export type DatasetObjectCheckInput = {
  dataType: string;
  dataFormat: string;
  relativePath: string;
};

export type DatasetObjectCheckResult = {
  relativePath: string;
  fileName: string;
  sizeBytes: number;
};

export type UploadTarget = {
  method: string;
  url: string;
  headers: Record<string, string>;
  expiresInSeconds: number;
};

export type CreateDatasetImportResult = {
  datasetId: number;
  importId: number;
  importMethod?: DatasetImportMethod;
  uploadMode?: DatasetUploadMode | null;
  uploadTarget: UploadTarget | null;
  uploadSession?: DatasetUploadSessionSummary | null;
};

export type StartDatasetImportResult = {
  importId: number;
  status: DatasetImportStatus;
  phase: DatasetImportPhase | null;
};

export type DatasetImportRecord = {
  id: number;
  datasetId: number;
  dataFormat: string;
  sourceFileName: string;
  status: DatasetImportStatus;
  phase: DatasetImportPhase | null;
  processedItemCount: number;
  committedItemCount: number;
  failedItemCount: number;
  warningCount: number;
  errorMessage: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  uploadMode: DatasetUploadMode | null;
  uploadStatus: DatasetUploadStatus | null;
  uploadExpiresAt: string | null;
  canResume: boolean | null;
  canStart: boolean | null;
};

type DatasetListItem = {
  dataset: Omit<Dataset, "importRecord">;
  importRecord: DatasetImportRecord | null;
};

type DatasetListResponse = {
  pageNo: number;
  pageSize: number;
  total: number;
  hasRunningImport: boolean;
  hasPendingVectorProcessing?: boolean | null;
  list: DatasetListItem[];
};

export type DatasetListResult = {
  list: Dataset[];
  hasRunningImport: boolean;
  hasPendingVectorProcessing: boolean;
};

/** 数据集列表查询参数；均为可选项，缺省时保持原有全量查询行为。 */
export type DatasetListParams = {
  /** 数据类型编码集合（如 ["IMAGE_2D"]）；传入时服务端仅返回这些类型的数据集。 */
  dataType?: string[];
};

export type DatasetUploadSessionSummary = {
  status: DatasetUploadStatus;
  partSizeBytes: number;
  partCount: number;
  concurrency: number;
  expiresAt: string;
};

export type DatasetUploadSession = DatasetUploadSessionSummary & {
  importId: number;
  fileName: string;
  sizeBytes: number;
  sha256: string;
  canUpload: boolean;
  canResume: boolean;
  canStart: boolean;
  cleanupPending: boolean;
  errorCode: string | null;
  errorMessage: string | null;
};

export type DatasetUploadPartUrl = {
  partNumber: number;
  method: "PUT";
  url: string;
  headers: Record<string, string>;
  expiresInSeconds: number;
};

export type DatasetUploadedPart = {
  partNumber: number;
  sizeBytes: number;
  etag: string;
};

export type CompleteDatasetUploadResult = {
  status: "COMPLETING" | "COMPLETED";
  canStart: boolean;
};

export type DatasetUploadOperationResult = {
  status: "ABORTING" | "ABORTED" | "FAILED";
  cleanupPending: boolean;
  importStatus: DatasetImportStatus;
  datasetStatus: DatasetStatus;
  errorCode?: string | null;
};

export type DatasetUploadRecord = {
  datasetId: number;
  importId: number;
  datasetName: string;
  dataType: string;
  dataFormat: string;
  fileName: string;
  sizeBytes: number;
  uploadedBytes: number | null;
  uploadedPartCount: number | null;
  progressPercent: number | null;
  progressAvailable: boolean;
  submittedAt: string;
  updatedAt: string;
  uploadStatus: DatasetUploadStatus;
  importStatus: DatasetImportStatus;
  expiresAt: string;
  canResume: boolean;
  canStart: boolean;
  canCancel: boolean;
  canDelete: boolean;
  errorMessage: string | null;
};

type DatasetUploadPartPage = {
  list?: DatasetUploadedPart[] | null;
  nextPartNumberMarker?: number | null;
  hasMore?: boolean;
};

type ApiResponse<T> = {
  code: string | number;
  message?: string | null;
  data?: T | null;
};

/** 查询指定数据集的基本信息和处理状态；业务响应保留 code 与 message。 */
export async function getDatasetDetailApi(datasetId: number): Promise<
  ApiResponse<{
    dataset: DatasetDetail;
    importRecord: DatasetImportRecord | null;
  }>
> {
  return (
    await http.get<
      ApiResponse<{
        dataset: DatasetDetail;
        importRecord: DatasetImportRecord | null;
      }>
    >(`/dataset/datasets/${datasetId}`, { redirectOnNotFound: false })
  ).data;
}

/** 覆盖数据集的关联场景；sceneIds 允许空数组，响应返回保存后的场景列表。 */
export async function updateDatasetScenesApi(
  datasetId: number,
  sceneIds: number[],
): Promise<ApiResponse<{ scenes: DatasetScene[] }>> {
  return (
    await http.put<ApiResponse<{ scenes: DatasetScene[] }>>(
      `/dataset/datasets/${datasetId}/scenes`,
      { sceneIds },
      { redirectOnNotFound: false },
    )
  ).data;
}

/** 已登记的数据处理任务；后续进度以详情接口为准。 */
export type DatasetProcessingJobReceipt = {
  jobId: number;
  kind: "VECTOR" | "MULTIMODAL";
  status: string;
};

/** 启动指定数据集的向量任务；无请求体，返回业务码及任务编号。 */
export async function startDatasetVectorJobApi(
  datasetId: number,
): Promise<ApiResponse<DatasetProcessingJobReceipt>> {
  return (
    await http.post<ApiResponse<DatasetProcessingJobReceipt>>(
      `/dataset/datasets/${datasetId}/vector-jobs`,
      undefined,
      { redirectOnNotFound: false },
    )
  ).data;
}

/** 启动指定数据集的多模态标注任务；无请求体，返回业务码及任务编号。 */
export async function startDatasetMultimodalJobApi(
  datasetId: number,
): Promise<ApiResponse<DatasetProcessingJobReceipt>> {
  return (
    await http.post<ApiResponse<DatasetProcessingJobReceipt>>(
      `/dataset/datasets/${datasetId}/multimodal-jobs`,
      undefined,
      { redirectOnNotFound: false },
    )
  ).data;
}

/** 查询创建表单可用的数据类型及其导入格式选项。 */
export async function getDatasetTypesApi(): Promise<
  ApiResponse<DatasetTypeOption[]>
> {
  return (
    await http.get<ApiResponse<DatasetTypeOption[]>>("/dataset/dataset-types")
  ).data;
}

/** 提交浏览器文件元数据或对象相对路径，返回导入 ID 与适用的上传会话。 */
export async function createDatasetImportApi(
  input: CreateDatasetImportInput,
): Promise<ApiResponse<CreateDatasetImportResult>> {
  return (
    await http.post<ApiResponse<CreateDatasetImportResult>>(
      "/dataset/dataset-imports",
      input,
    )
  ).data;
}

/** 检查指定类型和格式的对象路径，返回规范化路径、文件名和大小。 */
export async function checkDatasetObjectApi(
  input: DatasetObjectCheckInput,
): Promise<DatasetObjectCheckResult> {
  const fallback = i18n.global.t(
    "datasetManagement.create.feedback.objectCheckFailed",
  );
  const response = await http.post<ApiResponse<DatasetObjectCheckResult>>(
    "/dataset/dataset-imports/object-storage/check",
    input,
    { redirectOnNotFound: false },
  );
  const result = unwrapRequired(response.data, fallback);
  // 检查成功必须包含可用对象元数据，不能把空结果展示为已验证。
  if (
    !result.relativePath ||
    !result.fileName ||
    !Number.isFinite(result.sizeBytes) ||
    result.sizeBytes <= 0
  ) {
    throw new Error(fallback);
  }
  return result;
}

/** 校验已上传源文件并异步启动指定导入记录。 */
export async function startDatasetImportApi(
  importId: number,
): Promise<ApiResponse<StartDatasetImportResult>> {
  return (
    await http.post<ApiResponse<StartDatasetImportResult>>(
      `/dataset/dataset-imports/${importId}/start`,
    )
  ).data;
}

/** 查询 Multipart 上传会话及后端允许的最新操作能力。 */
export async function getDatasetUploadSessionApi(
  importId: number,
): Promise<DatasetUploadSession> {
  const response = await http.get<ApiResponse<DatasetUploadSession>>(
    `/dataset/dataset-imports/${importId}/upload`,
  );
  return unwrapRequired(
    response.data,
    i18n.global.t("datasetManagement.create.feedback.error"),
  );
}

/** 为一个或多个分片申请 MinIO 预签名 PUT 地址。 */
export async function getDatasetUploadPartUrlsApi(
  importId: number,
  partNumbers: number[],
): Promise<DatasetUploadPartUrl[]> {
  const response = await http.post<
    ApiResponse<{ parts?: DatasetUploadPartUrl[] | null }>
  >(`/dataset/dataset-imports/${importId}/upload/part-urls`, {
    partNumbers,
  });
  const data = unwrapRequired(
    response.data,
    i18n.global.t("datasetManagement.create.feedback.error"),
  );
  return data.parts ?? [];
}

/** 分页遍历 MinIO 已确认分片，供暂停恢复和响应丢失后重建状态。 */
export async function getDatasetUploadedPartsApi(
  importId: number,
): Promise<DatasetUploadedPart[]> {
  const parts: DatasetUploadedPart[] = [];
  let marker = 0;
  let hasMore = true;

  while (hasMore) {
    const response = await http.get<ApiResponse<DatasetUploadPartPage>>(
      `/dataset/dataset-imports/${importId}/upload/parts`,
      {
        params: { partNumberMarker: marker, pageSize: 1000 },
      },
    );
    const data = unwrapRequired(
      response.data,
      i18n.global.t("datasetManagement.create.feedback.error"),
    );
    parts.push(...(data.list ?? []));
    hasMore = data.hasMore === true;

    // 后端声明仍有下一页时必须返回递增 marker，防止异常响应造成死循环。
    if (hasMore) {
      const nextMarker = data.nextPartNumberMarker;
      if (
        nextMarker === null ||
        nextMarker === undefined ||
        nextMarker <= marker
      )
        throw new Error(
          i18n.global.t("datasetManagement.create.feedback.error"),
        );
      marker = nextMarker;
    }
  }
  return parts;
}

/** 提交完整分片清单并请求后端合并 Multipart 对象。 */
export async function completeDatasetUploadApi(
  importId: number,
  parts: Array<{ partNumber: number; etag: string }>,
): Promise<CompleteDatasetUploadResult> {
  const response = await http.post<ApiResponse<CompleteDatasetUploadResult>>(
    `/dataset/dataset-imports/${importId}/upload/complete`,
    { parts },
  );
  return unwrapRequired(
    response.data,
    i18n.global.t("datasetManagement.create.feedback.error"),
  );
}

/** 用户明确取消上传时终止会话并让后端清理 Multipart 分片。 */
export async function abortDatasetUploadApi(
  importId: number,
): Promise<DatasetUploadOperationResult> {
  const response = await http.post<ApiResponse<DatasetUploadOperationResult>>(
    `/dataset/dataset-imports/${importId}/upload/abort`,
    undefined,
  );
  return unwrapRequired(
    response.data,
    i18n.global.t("datasetManagement.create.feedback.error"),
  );
}

/** 上传上下文真正丢失时将任务标记为失败；暂停和断网不得调用。 */
export async function abandonDatasetUploadApi(
  importId: number,
): Promise<DatasetUploadOperationResult> {
  const response = await http.post<ApiResponse<DatasetUploadOperationResult>>(
    `/dataset/dataset-imports/${importId}/upload/abandon`,
    { reason: "CLIENT_UPLOAD_CONTEXT_LOST" },
  );
  return unwrapRequired(
    response.data,
    i18n.global.t("datasetManagement.create.feedback.error"),
  );
}

/** 查询当前用户全部未隐藏的 Multipart 上传记录。 */
export async function getDatasetUploadRecordsApi(): Promise<
  DatasetUploadRecord[]
> {
  const response = await http.get<ApiResponse<DatasetUploadRecord[]>>(
    "/dataset/dataset-uploads",
  );
  assertSuccess(response.data);
  return response.data.data ?? [];
}

/** 隐藏一条终态上传历史，不删除数据集、导入记录或存储对象。 */
export async function deleteDatasetUploadRecordApi(
  importId: number,
): Promise<void> {
  const response = await http.delete<ApiResponse<unknown>>(
    `/dataset/dataset-uploads/${importId}`,
  );
  assertSuccess(response.data);
}

/** 软删除满足后端门禁的数据集并释放其名称。 */
export async function deleteDatasetApi(datasetId: number): Promise<void> {
  const response = await http.delete<ApiResponse<unknown>>(
    `/dataset/datasets/${datasetId}`,
  );
  assertSuccess(response.data);
}

/** 提交指定来源的复制请求，返回受理凭证或清晰区分请求被拒与受理结果不明。 */
export async function copyDatasetApi(
  datasetId: number,
  clientRequestId: string,
): Promise<DatasetCopyResult> {
  const response = await http.post<ApiResponse<DatasetCopyReceipt>>(
    `/dataset/datasets/${datasetId}/copy`,
    { clientRequestId },
    {
      redirectOnNotFound: false,
      validateStatus: (status) =>
        (status >= 200 && status < 300) || status === 404,
    },
  );
  const receipt = response.data?.data;
  if (
    response.status === 202 &&
    String(response.data?.code) === "0" &&
    receipt &&
    receipt.datasetId > 0 &&
    receipt.importId > 0 &&
    typeof receipt.datasetName === "string" &&
    receipt.datasetName.trim()
  ) {
    return { accepted: true, receipt };
  }

  const retrySameRequest =
    response.status >= 200 &&
    response.status < 300 &&
    (response.data?.code == null || String(response.data.code) === "0");
  return {
    accepted: false,
    retrySameRequest,
    message: retrySameRequest
      ? i18n.global.t("datasetManagement.copy.unconfirmed")
      : response.data?.message ||
        i18n.global.t("datasetManagement.copy.failed"),
  };
}

/**
 * 分页查询数据集并返回摘要集合及后端的新鲜度标记。
 *
 * @param params.dataType 数据类型编码集合，按 OpenAPI form/explode 约定以重复键发送
 *   （dataType=A&dataType=B）。注意空数组不会发送该参数、等同于不过滤，
 *   调用方需自行避免以空数组请求全量数据。
 */
export async function getDatasetListApi(
  params: DatasetListParams = {},
): Promise<ApiResponse<DatasetListResult | null>> {
  const response = await http.get<ApiResponse<DatasetListResponse>>(
    "/dataset/datasets",
    {
      params: {
        pageNo: 1,
        pageSize: 10000,
        dataType: params.dataType,
      },
      // 数组参数以重复键发送（与 executive-dashboard 一致），不加索引下标。
      paramsSerializer: { indexes: null },
    },
  );

  // 分页数据整体可能缺失，读取前统一兜底为空集合。
  const data = response.data.data ?? null;
  const datasetList =
    data?.list?.flatMap(({ dataset, importRecord }) =>
      dataset ? [{ ...dataset, importRecord: importRecord ?? null }] : [],
    ) || [];
  return {
    ...response.data,
    data: {
      list: datasetList,
      hasRunningImport: data?.hasRunningImport === true,
      hasPendingVectorProcessing: data?.hasPendingVectorProcessing === true,
    },
  };
}

/** 详情页样本图库默认每页展示 10 条。 */
export const DATASET_SAMPLE_DEFAULT_PAGE_SIZE = 10;

/** 详情页使用的样本模型；名称与图片地址按接口契约允许为空。 */
export type DatasetSample = {
  id: number;
  name: string | null;
  imagePath: string | null;
  /** 列表缩略图地址；为空时由展示层回退原图。 */
  thumbnailPath: string | null;
};

export type DatasetSampleListParams = {
  datasetId: number;
  page?: number;
  pageSize?: number;
};

export type DatasetSampleListResult = {
  list: DatasetSample[];
  total: number;
  page: number;
  pageSize: number;
};

type DatasetSampleDto = {
  itemId: number;
  imagePath?: string | null;
  thumbnailPath?: string | null;
  name?: string | null;
};

type DatasetSamplePageDto = {
  pageNo: number;
  pageSize: number;
  total: number;
  list?: DatasetSampleDto[] | null;
};

/**
 * 校验统一响应包装的业务码。
 * HTTP 200/400 都不能代表业务成功，必须先判断 code；失败时优先使用后端 message。
 */
function assertSuccess<T>(
  response: ApiResponse<T> | undefined,
  fallbackMessage = i18n.global.t("datasetManagement.error.samplesTitle"),
): void {
  if (String(response?.code) !== "0") {
    throw new Error(response?.message || fallbackMessage);
  }
}

/** 在业务码校验通过后取出响应数据，数据缺失时抛出模块兜底提示。 */
function unwrapRequired<T>(
  response: ApiResponse<T> | undefined,
  message: string,
): T {
  assertSuccess(response, message);
  // 即使业务码成功也不无条件信任 data 一定存在，读取前统一兜底。
  if (response?.data === null || response?.data === undefined) {
    throw new Error(message);
  }
  return response.data;
}

/** 将接口样本项转换为页面模型，空值原样保留交由展示层处理。 */
function toDatasetSample(dto: DatasetSampleDto): DatasetSample {
  return {
    id: dto.itemId,
    name: dto.name ?? null,
    imagePath: dto.imagePath ?? null,
    thumbnailPath: dto.thumbnailPath ?? null,
  };
}

/**
 * 分页查询指定数据集下的样本列表。
 *
 * @param params.datasetId 数据集 ID。
 * @param params.page 页码，从 1 开始，默认第一页。
 * @param params.pageSize 每页数量，默认 DATASET_SAMPLE_DEFAULT_PAGE_SIZE。
 * @returns 样本集合、总数以及后端确认的页码与页大小；分页由后端处理。
 * 样本资源返回 404 时由详情页展示统一空状态，避免全局拦截器将整个页面跳走。
 */
export async function getDatasetSamplesApi(
  params: DatasetSampleListParams,
): Promise<DatasetSampleListResult> {
  const page = params.page ?? 1;
  const pageSize = params.pageSize ?? DATASET_SAMPLE_DEFAULT_PAGE_SIZE;
  const response = await http.get<ApiResponse<DatasetSamplePageDto>>(
    "/dataset/datasets/samples/pageList",
    {
      // 仅此请求接管 404；401 和其他异常继续遵循全局鉴权及错误处理。
      validateStatus: (status) =>
        (status >= 200 && status < 300) || status === 404,
      // 契约中三个查询参数均声明为字符串，按原样发送避免后端解析差异。
      params: {
        pageNo: String(page),
        pageSize: String(pageSize),
        datasetId: String(params.datasetId),
      },
    },
  );

  // HTTP 404 即使附带成功业务码也不是有效样本结果，必须进入图库失败态。
  if (response.status === 404) {
    throw new Error(
      response.data?.message ||
        i18n.global.t("datasetManagement.error.samplesDescription"),
    );
  }

  const data = unwrapRequired(
    response.data,
    i18n.global.t("datasetManagement.error.samplesDescription"),
  );
  return {
    list: (data.list ?? []).map(toDatasetSample),
    total: data.total ?? 0,
    page: data.pageNo ?? page,
    pageSize: data.pageSize ?? pageSize,
  };
}
