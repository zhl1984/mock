import http from "@/api/http";
import type { AxiosResponse } from "axios";

/** 模型配置接口统一响应包装。 */
export interface ModelConfigApiResponse<T> {
  code: string | number;
  data: T | null;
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
  averageConfidence?: number | null;
  apiEndpoint: string;
  apiKey?: string | null;
  apiProtocol: ModelApiProtocol;
  createdAt: string;
  createdBy: number;
  latestVersionId: number;
  labels?: ModelOutputLabel[] | null;
  modelDesc: string | null;
  modelId: number;
  modelName: string;
  designerIds?: number[] | null;
  selfIterationEnabled: boolean;
  status: ModelConfigStatus;
  updatedAt: string;
  updatedBy: number;
  versionId?: number;
  versionNo: string;
}

/** 模型分页查询参数。 */
export interface ModelConfigPageParams {
  ascSort?: boolean;
  keyword?: string;
  pageNo?: number;
  pageSize?: number;
  selfIterationEnabled?: boolean;
  sortField?: "createdAt";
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
  modelDesc: string;
  modelName: string;
  designerIds: number[];
  selfIterationEnabled: boolean;
}

/** 更新模型时允许修改的字段。 */
export interface UpdateModelConfigInput {
  apiEndpoint: string;
  apiKey: string;
  designerIds: number[];
  modelDesc: string;
  modelName: string;
  selfIterationEnabled: boolean;
}

/** 模型版本信息。 */
export interface ModelVersionRecord {
  accuracy: number | null;
  apiEndpoint: string;
  apiKey: string | null;
  apiProtocol: ModelApiProtocol;
  selfIterationEnabled: boolean;
  status: string;
  versionId: number;
  versionNo: string;
}

/** 按模型或设计器查询原始模型标签时的过滤条件。 */
export type ModelLabelQueryParams =
  | { designerId: number; modelId?: number }
  | { designerId?: number; modelId: number };

/** 后端从算法服务同步并保存的原始模型标签。 */
export interface ModelLabelRecord {
  id: number;
  labelName: string;
  modelId: number;
  modelName: string;
}

const MODEL_CONFIG_API = {
  modelLabels: "/model-labels",
  modelDetail: (modelId: string | number) => `/models/${modelId}`,
  modelPage: "/models/page",
  models: "/models",
  versions: (modelId: string | number) => `/models/${modelId}/versions`,
} as const;

/** 从统一响应包装中提取业务数据，页面无需感知 code/message 字段。 */
function unwrap<T>(
  response: AxiosResponse<ModelConfigApiResponse<T>>,
): T | null {
  const payload = response.data;
  if (String(payload?.code) !== "0") {
    throw new Error(payload.message || "模型配置请求失败");
  }
  return payload.data;
}

/** 按模型或设计器查询已同步的原始标签列表，返回标签所属模型信息。 */
export async function getModelLabelListApi(
  params: ModelLabelQueryParams,
): Promise<ModelLabelRecord[]> {
  const response = await http.get<ModelConfigApiResponse<ModelLabelRecord[]>>(
    MODEL_CONFIG_API.modelLabels,
    { params, redirectOnNotFound: false },
  );
  return unwrap(response) ?? [];
}

/** 分页查询模型列表，支持关键词、自迭代开启状态筛选和创建时间服务端排序。 */
export async function getModelConfigPageApi(
  params: ModelConfigPageParams = {},
): Promise<ModelConfigPageData> {
  const response = await http.get<ModelConfigApiResponse<ModelConfigPageData>>(
    MODEL_CONFIG_API.modelPage,
    { params },
  );
  return (
    unwrap(response) ?? {
      list: [],
      pageNo: 1,
      pageSize: params.pageSize ?? 10,
      total: 0,
    }
  );
}

/** 查询指定模型的最新版本详情和输出标签。 */
export async function getModelConfigDetailApi(
  modelId: string | number,
): Promise<ModelConfigRecord> {
  const response = await http.get<ModelConfigApiResponse<ModelConfigRecord>>(
    MODEL_CONFIG_API.modelDetail(modelId),
  );
  const detail = unwrap(response);
  if (!detail) throw new Error("模型详情数据为空");
  return detail;
}

/** 创建模型及其首个版本配置。 */
export async function createModelConfigApi(
  data: CreateModelConfigInput,
): Promise<boolean> {
  const response = await http.post<ModelConfigApiResponse<boolean>>(
    MODEL_CONFIG_API.models,
    data,
  );
  return unwrap(response) ?? false;
}

/** 更新模型当前版本的名称、调用配置、设计器关联、描述和 SALT 开关。 */
export async function updateModelConfigApi(
  modelId: string | number,
  data: UpdateModelConfigInput,
): Promise<boolean> {
  const response = await http.put<ModelConfigApiResponse<boolean>>(
    MODEL_CONFIG_API.modelDetail(modelId),
    data,
  );
  return unwrap(response) ?? false;
}

/** 删除指定模型。 */
export async function deleteModelConfigApi(
  modelId: string | number,
): Promise<boolean> {
  const response = await http.delete<ModelConfigApiResponse<boolean>>(
    MODEL_CONFIG_API.modelDetail(modelId),
  );
  return unwrap(response) ?? false;
}

/** 查询指定模型的历史版本列表。 */
export async function getModelVersionListApi(
  modelId: string | number,
): Promise<ModelVersionRecord[]> {
  const response = await http.get<ModelConfigApiResponse<ModelVersionRecord[]>>(
    MODEL_CONFIG_API.versions(modelId),
  );
  return unwrap(response) ?? [];
}
