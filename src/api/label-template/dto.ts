/** 标签模板 OpenAPI 协议；候选接口尚未提供，不在这里补造端点。 */
export interface TemplateResponse<T> {
  code: string | number;
  message: string;
  data?: T;
}

export interface TemplateConfigDto {
  valueType: string;
  required: boolean;
  multiple: boolean;
  defaultValue: string | number | boolean | string[] | null;
  constraint: Record<string, unknown> & {
    options?: { label: string; value: string; description: string | null }[];
  };
  // 文档允许 config 扩展；未被表单识别的字段也必须保留。
  [key: string]: unknown;
}

/** 新增属性尚无 ID；保存请求通过转换器移除只读 ID。 */
export interface TemplateAttributeDto {
  id?: number;
  attributeName: string;
  config: TemplateConfigDto;
}

/** NORMAL/GLOBAL 共用标签配置；工具字段仅用于 NORMAL，全局标签必须省略。 */
export interface TemplateLabelDto {
  id?: number;
  labelName: string;
  labelType: "NORMAL" | "GLOBAL";
  annotationToolId?: number;
  annotationToolName?: string;
  labelColor?: string | null;
  description?: string | null;
  modelLabelId?: number | null;
  modelLabelName?: string | null;
  attributes: TemplateAttributeDto[];
}

/** 无版本的模板返回空标签和 null 版本号，不以 0 伪造已保存版本。 */
export interface TemplateDetailDto {
  id: number;
  templateName: string;
  dataTypeId: number;
  dataTypeName: string;
  description?: string | null;
  versionId: number | null;
  modelMatchEnabled: 0 | 1;
  labels: TemplateLabelDto[];
}

/** 创建人只在列表响应出现；详情不能用演示名称补造该信息。 */
export interface TemplateListItemDto {
  id: number;
  templateName: string;
  dataTypeId?: number | null;
  dataTypeName?: string | null;
  modelMatchEnabled: 0 | 1;
  creatorName: string;
  description: string | null;
}

export interface TemplatePageDto {
  pageNo: number;
  pageSize: number;
  total: number;
  list: TemplateListItemDto[];
}

export interface TemplateCreateDto {
  templateName: string;
  dataTypeId: number;
  description?: string | null;
}

/** PUT 不含模板类型和描述，保存成功后返回的新版本需另行读取详情。 */
export interface TemplateSaveDto {
  templateName: string;
  modelMatchEnabled: 0 | 1;
  labels: TemplateLabelDto[];
}

/** 仅本地 mock 传输上下文；创建人不混入正式 POST 请求体。 */
export interface TemplateMockRequest {
  method: "GET" | "POST" | "PUT" | "DELETE";
  path: string;
  params?: {
    pageNo?: number;
    pageSize?: number;
    keyword?: string;
    versionId?: number;
  };
  data?: unknown;
  creatorName?: string;
}
