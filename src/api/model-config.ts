import * as mock from "@/mock/configuration/models";

/** 模型配置接口统一响应包装。 */
export interface ModelConfigApiResponse<T> {
  code: string;
  data: T;
  message: string;
}

export type ModelConfigStatus = "ENABLED" | "DISABLED" | string;
export type ModelApiProtocol = "HTTP_JSON" | string;

/** 模型输出标签及其关联的平台标签。 */
export interface ModelOutputLabel {
  outputLabelName: string;
  platformLabelId: number;
  platformLabelName?: string;
}

/** 模型列表、详情和版本接口共用的模型信息。 */
export interface ModelConfigRecord {
  accuracy: number | null;
  apiEndpoint: string;
  apiKey?: string | null;
  apiProtocol: ModelApiProtocol;
  createdAt: string;
  createdBy: number;
  latestVersionId: number;
  labels: ModelOutputLabel[];
  modelDesc: string | null;
  modelId: number;
  modelName: string;
  selfIterationEnabled: boolean;
  selfIterationSupported: boolean;
  status: ModelConfigStatus;
  updatedAt: string;
  updatedBy: number;
  versionId?: number;
  versionNo: string;
}

/** 模型分页查询参数。 */
export interface ModelConfigPageParams {
  keyword?: string;
  pageNo?: number;
  pageSize?: number;
  selfIterationEnabled?: boolean;
  selfIterationSupported?: boolean;
}

/** 模型分页查询结果。 */
export interface ModelConfigPageData {
  list: ModelConfigRecord[];
  pageNo: number;
  pageSize: number;
  total: number;
}

/** 新增模型时提交的模型基础信息和输出标签。 */
export interface CreateModelConfigInput {
  apiEndpoint: string;
  apiKey: string;
  apiProtocol: ModelApiProtocol;
  labels: ModelOutputLabelInput[];
  modelDesc: string;
  modelName: string;
  selfIterationEnabled: boolean;
  selfIterationSupported: boolean;
}

/** 更新模型时允许修改的字段。 */
export interface UpdateModelConfigInput {
  apiEndpoint: string;
  apiKey: string;
  labels: ModelOutputLabelInput[];
  modelDesc: string;
  modelName: string;
  selfIterationEnabled: boolean;
  selfIterationSupported: boolean;
}

/** 新增和更新模型提交的输出标签字段。 */
export interface ModelOutputLabelInput {
  outputLabelName: string;
  platformLabelId: number;
}

/** 模型版本信息。 */
export interface ModelVersionRecord {
  accuracy: number | null;
  apiEndpoint: string;
  apiKey: string | null;
  apiProtocol: ModelApiProtocol;
  selfIterationEnabled: boolean;
  selfIterationSupported: boolean;
  status: string;
  versionId: number;
  versionNo: string;
}

/** 查询已关联模型的标签 ID 列表。 */
export async function getAssociatedModelLabelIdsApi(): Promise<number[]> {
  return mock.listAssociatedModelLabelIds();
}
/** 查询模型分页，按搜索词及自迭代状态筛选。 */
export async function getModelConfigPageApi(
  params: ModelConfigPageParams = {},
): Promise<ModelConfigPageData> {
  return mock.listModels(params);
}
/** 查询指定模型的最新版本详情和输出标签。 */
export async function getModelConfigDetailApi(
  id: string | number,
): Promise<ModelConfigRecord> {
  return mock.getModel(id);
}
/** 创建模型及其首个版本配置。 */
export async function createModelConfigApi(
  input: CreateModelConfigInput,
): Promise<boolean> {
  return mock.createModel(input);
}
/** 更新指定模型的最新版本配置。 */
export async function updateModelConfigApi(
  id: string | number,
  input: UpdateModelConfigInput,
): Promise<boolean> {
  return mock.updateModel(id, input);
}
/** 删除指定模型。 */
export async function deleteModelConfigApi(
  id: string | number,
): Promise<boolean> {
  return mock.deleteModel(id);
}
/** 查询指定模型的历史版本列表。 */
export async function getModelVersionListApi(
  id: string | number,
): Promise<ModelVersionRecord[]> {
  return mock.listModelVersions(id);
}
