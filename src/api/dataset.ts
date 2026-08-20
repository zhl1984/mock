import http from "@/api/http";

export type DatasetStatus = "SUCCESS" | "FAILED";
export type DatasetImportStatus = "WAITING_UPLOAD" | "RUNNING" | DatasetStatus;
export type DatasetImportPhase =
  | "PREPARING_SOURCE"
  | "PARSING"
  | "STORING"
  | "COMPLETED";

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
  dataset: Dataset;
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
  code: string;
  message: string;
  data: T;
};

/** 查询创建表单可用的数据类型及其导入格式选项。 */
export async function getDatasetTypesApi(): Promise<DatasetTypeOption[]> {
  return (await http.get<ApiResponse<DatasetTypeOption[]>>("/dataset-types"))
    .data.data;
}

/** 创建导入记录，返回导入 ID 和浏览器直传所需的预签名目标。 */
export async function createDatasetImportApi(
  input: CreateDatasetImportInput,
): Promise<CreateDatasetImportResult> {
  return (
    await http.post<ApiResponse<CreateDatasetImportResult>>(
      "/dataset-imports",
      input,
    )
  ).data.data;
}

/** 校验已上传源文件并异步启动指定导入记录。 */
export async function startDatasetImportApi(
  importId: number,
): Promise<StartDatasetImportResult> {
  return (
    await http.post<ApiResponse<StartDatasetImportResult>>(
      `/dataset-imports/${importId}/start`,
    )
  ).data.data;
}

/** 分页查询数据集并返回摘要集合及后端的新鲜度标记。 */
export async function getDatasetListApi(): Promise<DatasetListResult> {
  const response = await http.get<ApiResponse<DatasetListResponse>>(
    "/datasets",
    {
      params: { pageNo: 1, pageSize: 10000 },
    },
  );

  return {
    list: response.data.data.list.map(({ dataset }) => dataset),
    hasRunningImport: response.data.data.hasRunningImport,
  };
}
