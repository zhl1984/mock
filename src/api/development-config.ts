import * as mock from "@/mock/configuration/development";

/** 开发配置接口统一响应包装。 */
export interface DevelopmentConfigApiResponse<T> {
  code: string;
  data: T;
  message: string;
}

export type DevelopmentConfigStatus = "ENABLED" | "DISABLED";
export type DesignerPresetType = "PLATFORM_PRESET" | string;

export interface DesignerToolPropertyItem {
  code: string;
  name: string;
}

export interface DesignerToolProperties {
  description: string;
  name: string;
  properties: DesignerToolPropertyItem[];
  value: string;
}

export interface AnnotationDesignerTool {
  status: DevelopmentConfigStatus;
  toolDesc: string;
  toolId: number;
  toolName: string;
  toolProperties: DesignerToolProperties;
}

export interface AnnotationDesigner {
  designerCode: string;
  designerDesc: string;
  designerId: number;
  designerName: string;
  inputFormats: string;
  outputFormats: string;
  presetType: DesignerPresetType;
  status: DevelopmentConfigStatus;
  tools: AnnotationDesignerTool[];
}

export interface AnnotationDesignerListParams {
  status?: DevelopmentConfigStatus;
}

export interface AnnotationTypeRecord {
  annotationTypeDesc: string;
  annotationTypeId: number;
  annotationTypeName: string;
  dataFormat: string;
  designerId: number;
  designerName: string;
  isUsed: boolean;
  status: DevelopmentConfigStatus;
}

export interface AnnotationTypePageParams {
  keyword?: string;
  pageNo?: number;
  pageSize?: number;
  status?: DevelopmentConfigStatus;
}

export interface AnnotationTypePageData {
  list: AnnotationTypeRecord[];
  pageNo: number;
  pageSize: number;
  total: number;
}

export interface CreateAnnotationTypeInput {
  annotationTypeDesc?: string;
  annotationTypeName: string;
  dataFormat: string;
  designerId: number;
}

export interface CreateAnnotationTypeParams {
  status?: DevelopmentConfigStatus;
}

export interface UpdateAnnotationTypeInput {
  annotationTypeDesc: string;
  annotationTypeName: string;
  dataFormat: string;
  designerId: number;
}

export type AnnotationToolProperty = {
  code: string;
  name: string;
  type: "number" | "json" | "boolean";
};

export type AnnotationTool = {
  toolId: number;
  toolCode: string;
  toolName: string;
  toolDesc: string;
  toolProperties: AnnotationToolProperty[];
};

/** 查询标注设计器列表。 */
export async function getAnnotationDesignerListApi(
  params: AnnotationDesignerListParams = {},
): Promise<AnnotationDesigner[]> {
  return mock.listDesigners(params);
}

/** 查询指定设计器详情。 */
export async function getAnnotationDesignerDetailApi(
  id: string | number,
): Promise<AnnotationDesigner> {
  return mock.getDesigner(id);
}

/** 分页查询标注类型。 */
export async function getAnnotationTypePageApi(
  params: AnnotationTypePageParams = {},
): Promise<AnnotationTypePageData> {
  return mock.listAnnotationTypes(params);
}

/** 新建标注类型。 */
export async function createAnnotationTypeApi(
  input: CreateAnnotationTypeInput,
  params: CreateAnnotationTypeParams = {},
): Promise<boolean> {
  return mock.createAnnotationType(input, params);
}

/** 更新指定标注类型。 */
export async function updateAnnotationTypeApi(
  id: string | number,
  input: UpdateAnnotationTypeInput,
): Promise<boolean> {
  return mock.updateAnnotationType(id, input);
}

/** 删除未被引用的标注类型。 */
export async function deleteAnnotationTypeApi(
  id: string | number,
): Promise<boolean> {
  return mock.deleteAnnotationType(id);
}

/** 查询可用标注工具。 */
export async function getAnnotationToolsApi(): Promise<AnnotationTool[]> {
  return mock.listAnnotationTools();
}
