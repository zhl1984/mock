import { getSearchDesignSamples } from "@/api/semantic-search/dataset-adapter";
import {
  LLM_DEMO_DATASET_ID,
  getLlmDesignSamples,
  LLM_VIDEO_DEMO_DATASET_ID,
  getLlmVideoDesignSamples,
} from "@/api/llm-image-project/demo-dataset";
import http from "@/api/http";
import { getDatasetCatalog } from "@/api/dataset-catalog";
import { i18n } from "@/locales";
import { getEmbodiedVideoSamples } from "./embodied-video-dataset";
import { getMultiSourceDemoSamples } from "./multi-source-demo-dataset";

export type DatasetStatus = "SUCCESS" | "FAILED";
export type DatasetImportStatus = "WAITING_UPLOAD" | "RUNNING" | DatasetStatus;
export type DatasetImportPhase =
  | "PREPARING_SOURCE"
  | "PARSING"
  | "STORING"
  | "COMPLETED";

export type Dataset = {
  id: number;
  /** 检索服务记录与旧本地样例可能共用编号，详情按来源读取。 */
  dataSource?: "search";
  /** 已有向量的样本数，仅检索来源提供。 */
  vectorCount?: number;
  /** 新建确认后生成的14位业务ID；历史记录继续显示原主键。 */
  datasetCode?: string;
  createdBy?: string | null;
  /** 引用副本的来源，仅供溯源，不把副本当作新的上传文件。 */
  sourceDatasetId?: number;
  /** 本地内置样例关联的场景 ID。 */
  sceneIds?: number[];
  /** 本地保存的导入向量策略，不代表向量任务已运行。 */
  autoVector?: boolean;
  name: string;
  dataType: string;
  /** Recorded by the import API. Legacy datasets may have no format metadata. */
  dataFormat?: string;
  status: DatasetStatus | null;
  itemCount: number;
  projectReferenceCount: number;
  description: string | null;
  isDeleted: boolean;
  createdAt: string | null;
  updatedAt: string | null;
};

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

export type CreateDatasetImportInput = {
  datasetName: string;
  description?: string | null;
  dataType: string;
  dataFormat: string;
  source: {
    fileName: string;
    sizeBytes: number;
  };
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
  uploadTarget: UploadTarget;
};

export type StartDatasetImportResult = {
  importId: number;
  status: DatasetImportStatus;
  phase: DatasetImportPhase | null;
};

type DatasetImportRecord = {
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
};

type DatasetListItem = {
  dataset: Omit<Dataset, "createdBy"> & { createdBy?: unknown };
  importRecord: DatasetImportRecord | null;
};

type DatasetListResponse = {
  pageNo: number;
  pageSize: number;
  total: number;
  hasRunningImport: boolean;
  list: DatasetListItem[];
};

export type DatasetListResult = {
  list: Dataset[];
  hasRunningImport: boolean;
};

type ApiResponse<T> = {
  code: string | number;
  message?: string | null;
  data?: T | null;
};

/** 查询创建表单可用的数据类型及其导入格式选项。 */
export async function getDatasetTypesApi(): Promise<
  ApiResponse<DatasetTypeOption[]>
> {
  return (await http.get<ApiResponse<DatasetTypeOption[]>>("/dataset-types"))
    .data;
}

/** 创建导入记录，返回导入 ID 和浏览器直传所需的预签名目标。 */
export async function createDatasetImportApi(
  input: CreateDatasetImportInput,
): Promise<ApiResponse<CreateDatasetImportResult>> {
  return (
    await http.post<ApiResponse<CreateDatasetImportResult>>(
      "/dataset-imports",
      input,
    )
  ).data;
}

/** 校验已上传源文件并异步启动指定导入记录。 */
export async function startDatasetImportApi(
  importId: number,
): Promise<ApiResponse<StartDatasetImportResult>> {
  return (
    await http.post<ApiResponse<StartDatasetImportResult>>(
      `/dataset-imports/${importId}/start`,
    )
  ).data;
}

/** 分页查询数据集并返回摘要集合及后端的新鲜度标记。 */
export async function getDatasetListApi(
  includeImportFormat = false,
): Promise<ApiResponse<DatasetListResult | null>> {
  const datasets = new Map<number, Dataset>();
  let hasRunningImport = false;
  let received = 0;
  let pageSize = 10000;

  for (let pageNo = 1; ; pageNo++) {
    const { data: result } = await http.get<ApiResponse<DatasetListResponse>>(
      "/datasets",
      { params: { pageNo, pageSize } },
    );
    if (String(result.code) !== "0") return { ...result, data: null };
    const data = result.data;
    const rows = data?.list ?? [];
    // 用未过滤的行数判断分页是否结束；中间页可能没有已就绪的数据。
    received += rows.length;
    hasRunningImport ||= data?.hasRunningImport === true;
    for (const { dataset, importRecord } of rows) {
      if (dataset?.status !== "SUCCESS") continue;
      datasets.set(dataset.id, {
        ...dataset,
        // The platform can return an account ID where the UI expects a name.
        createdBy:
          typeof dataset.createdBy === "string" ? dataset.createdBy : null,
        ...(includeImportFormat && importRecord?.dataFormat
          ? { dataFormat: importRecord.dataFormat }
          : {}),
      });
    }
    if (received >= (data?.total ?? received))
      return {
        ...result,
        data: { list: [...datasets.values()], hasRunningImport },
      };
    // 页码不前进或提前返回空页时，避免把不完整结果发布给列表。
    if (!rows.length || data?.pageNo !== pageNo)
      throw new Error(i18n.global.t("datasetManagement.error.description"));
    pageSize = data?.pageSize || pageSize;
  }
}

/** 详情页样本图库默认每页展示 10 条。 */
export const DATASET_SAMPLE_DEFAULT_PAGE_SIZE = 10;

/** 详情页样本模型；元数据仅由支持的来源提供，生产 DTO 暂不包含这些可选字段。 */
export type DatasetSample = {
  id: number;
  name: string | null;
  imagePath: string | null;
  /** 原文件路径或对象 key，与 imagePath 渲染地址独立。 */
  filePath?: string | null;
  width?: number | null;
  height?: number | null;
  /** 图片本身的入库时间，不使用数据集创建时间代替。 */
  ingestedAt?: string | null;
  vectorState?: "ready" | "running" | "failed" | "none" | null;
  /** 视频标注样本仅在来源明确的派生帧中提供，不从文件名推断。 */
  sourceVideo?: string;
  timestamp?: number;
  /** 原视频样本可提供独立播放地址及已生成帧数。 */
  videoUrl?: string;
  frameCount?: number;
};

export type DatasetSampleListParams = {
  datasetId: number;
  dataSource?: Dataset["dataSource"];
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
function assertSuccess<T>(response: ApiResponse<T> | undefined): void {
  if (String(response?.code) !== "0") {
    throw new Error(
      response?.message ||
        i18n.global.t("datasetManagement.error.samplesTitle"),
    );
  }
}

/** 在业务码校验通过后取出响应数据，数据缺失时抛出模块兜底提示。 */
function unwrapRequired<T>(
  response: ApiResponse<T> | undefined,
  message: string,
): T {
  assertSuccess(response);
  // 即使业务码成功也不无条件信任 data 一定存在，读取前统一兜底。
  if (response?.data === null || response?.data === undefined) {
    throw new Error(message);
  }
  return response.data;
}

/** 按生产 DTO 转换基础字段；未提供的图片详情元数据保持缺省。 */
function toDatasetSample(dto: DatasetSampleDto): DatasetSample {
  return {
    id: dto.itemId,
    name: dto.name ?? null,
    imagePath: dto.imagePath ?? null,
  };
}

/**
 * 分页查询指定数据集下的样本列表。
 *
 * @param params.datasetId 数据集 ID。
 * @param params.page 页码，从 1 开始，默认第一页。
 * @param params.pageSize 每页数量，默认 DATASET_SAMPLE_DEFAULT_PAGE_SIZE。
 * @returns 样本集合、总数以及后端确认的页码与页大小；分页由后端处理。
 * 语义来源附带可用图片元数据；生产接口未提供的可选字段保持缺省。
 * 样本资源返回 404 时由详情页展示统一空状态，避免全局拦截器将整个页面跳走。
 */
export async function getDatasetSamplesApi(
  params: DatasetSampleListParams,
): Promise<DatasetSampleListResult> {
  const page = params.page ?? 1;
  const pageSize = params.pageSize ?? DATASET_SAMPLE_DEFAULT_PAGE_SIZE;
  // 显式选中的检索记录不可回退到同 ID 的本地图片。
  if (params.dataSource === "search") {
    const result = await getSearchDesignSamples(
      params.datasetId,
      page,
      pageSize,
    );
    if (!result)
      throw new Error(
        i18n.global.t("datasetManagement.error.samplesDescription"),
      );
    return result;
  }
  // 独立设计样例在项目与数据集中使用同一批素材，真实数据集继续原接口。
  if (params.datasetId === LLM_DEMO_DATASET_ID)
    return getLlmDesignSamples(page, pageSize);
  if (params.datasetId === LLM_VIDEO_DEMO_DATASET_ID)
    return getLlmVideoDesignSamples(page, pageSize);
  const videoSample = getEmbodiedVideoSamples(params.datasetId, page, pageSize);
  if (videoSample) return videoSample;
  const multiSourceSample = getMultiSourceDemoSamples(
    params.datasetId,
    page,
    pageSize,
  );
  if (multiSourceSample) return multiSourceSample;
  // 引用副本只读取冻结的样本URL，不请求后端不存在的副本主键。
  if (params.datasetId >= 10_000_000_000_000) {
    const copy = (await getDatasetCatalog()).copies.find(
      (entry) => entry.dataset.id === params.datasetId,
    );
    if (copy)
      return {
        list: copy.samples.slice((page - 1) * pageSize, page * pageSize),
        total: copy.samples.length,
        page,
        pageSize,
      };
  }
  const design = await getSearchDesignSamples(params.datasetId, page, pageSize);
  if (design) return design;
  const response = await http.get<ApiResponse<DatasetSamplePageDto>>(
    "/datasets/samples/pageList",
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

/** 按既有预签名目标直传原文件，不附加平台鉴权或改变上传方法。 */
export async function uploadDatasetSource(
  target: UploadTarget,
  file: File,
): Promise<void> {
  const response = await fetch(target.url, {
    method: target.method,
    headers: target.headers,
    body: file,
  });
  if (!response.ok)
    throw new Error(`Dataset source upload failed: ${response.status}`);
}
