import { getSearchDesignSamples } from "@/api/semantic-search/dataset-adapter";
import {
  LLM_DEMO_DATASET_ID,
  getLlmDesignSamples,
  LLM_VIDEO_DEMO_DATASET_ID,
  getLlmVideoDesignSamples,
} from "@/api/llm-image-project/demo-dataset";
import {
  confirmDatasetSource,
  finishDatasetImport,
  listDatasetSamples,
  listDatasets,
  listDatasetTypes,
  prepareDatasetImport,
} from "@/mock/datasets/datasets";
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
  /** 记录导入或本地演示数据集的格式编码。 */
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

export type DatasetListResult = {
  list: Dataset[];
  hasRunningImport: boolean;
};

type ApiResponse<T> = {
  code: string | number;
  message?: string | null;
  data?: T | null;
};

/** 查询创建表单可用的本地类型和导入格式。 */
export async function getDatasetTypesApi(): Promise<
  ApiResponse<DatasetTypeOption[]>
> {
  return { code: "0", data: listDatasetTypes() };
}

/** 创建本地导入记录并返回会话内的上传目标。 */
export async function createDatasetImportApi(
  input: CreateDatasetImportInput,
): Promise<ApiResponse<CreateDatasetImportResult>> {
  try {
    return { code: "0", data: await prepareDatasetImport(input) };
  } catch (error) {
    return {
      code: "INVALID_IMPORT",
      message: error instanceof Error ? error.message : undefined,
    };
  }
}

/** 启动已确认上传的本地导入记录。 */
export async function startDatasetImportApi(
  importId: number,
): Promise<ApiResponse<StartDatasetImportResult>> {
  try {
    return { code: "0", data: await finishDatasetImport(importId) };
  } catch (error) {
    return {
      code: "UPLOAD_REQUIRED",
      message: error instanceof Error ? error.message : undefined,
    };
  }
}

/** 返回已就绪的本地数据集，供列表和项目选项共用。 */
export async function getDatasetListApi(
  _includeImportFormat = false,
): Promise<ApiResponse<DatasetListResult | null>> {
  const [rows, catalog] = await Promise.all([
    listDatasets(),
    getDatasetCatalog(),
  ]);
  const list = rows.filter((row) => !catalog.deletedLocalIds?.includes(row.id));
  return { code: "0", data: { list, hasRunningImport: false } };
}

/** 详情页样本图库默认每页展示 10 条。 */
export const DATASET_SAMPLE_DEFAULT_PAGE_SIZE = 10;

/** 样本及其可选的预览元数据。 */
export type DatasetSample = {
  id: number;
  name: string | null;
  imagePath: string | null;
  filePath?: string | null;
  width?: number | null;
  height?: number | null;
  ingestedAt?: string | null;
  vectorState?: "ready" | "running" | "failed" | "none" | null;
  sourceVideo?: string;
  timestamp?: number;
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

/** 分页查询已有设计样本、引用副本或本地业务样本。 */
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
  const catalog = await getDatasetCatalog();
  if (catalog.deletedLocalIds?.includes(params.datasetId))
    throw new Error(
      i18n.global.t("datasetManagement.error.samplesDescription"),
    );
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
  // 副本沿用复制时保存的原始样本快照。
  if (params.datasetId >= 10_000_000_000_000) {
    const copy = catalog.copies.find(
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
  return listDatasetSamples(params.datasetId, page, pageSize);
}

/** 检查所选文件与会话内的导入记录是否匹配。 */
export async function uploadDatasetSource(
  target: UploadTarget,
  file: File,
): Promise<void> {
  confirmDatasetSource(target, file);
}
