/** 标签模板及候选接口的统一业务响应包装。 */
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
    options?: {
      label: string;
      value: string;
      description: string | null;
      modelValue?: string;
    }[];
  };
  // 文档允许 config 扩展；未被表单识别的字段也必须保留。
  [key: string]: unknown;
}

/** 新增属性尚无 ID；保存请求通过转换器移除只读 ID。 */
export interface TemplateAttributeDto {
  modelAttribute?: string | null;
  id?: number;
  attributeName: string;
  config: TemplateConfigDto;
}

/**
 * NORMAL 使用工具；GLOBAL 与 ACTION_SEGMENT 必须省略工具。
 * ACTION_SEGMENT 仅具身智能场景在界面展示，协议上与另外两类同属 labels。
 */
export interface TemplateLabelDto {
  id?: number;
  labelName: string;
  labelType: "NORMAL" | "GLOBAL" | "ACTION_SEGMENT";
  annotationToolId?: number;
  annotationToolName?: string | null;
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
  dataTypeName: string | null;
  /**
   * 数据类型编码，与设计器编码一致。
   * 具身智能为 IMAGE_EMBODIED_INTELLIGENCE_DESIGNER；服务端缺失或 null 时详情仍可打开。
   */
  dataTypeCode?: string | null;
  description?: string | null;
  versionId: number | null;
  modelMatchEnabled: 0 | 1;
  labels: TemplateLabelDto[];
}

/** 创建人只在列表响应出现；详情不能用演示名称补造该信息。 */
export interface TemplateListItemDto {
  /** 列表授权字段，缺失时不允许编辑或删除，不推断引用状态。 */
  modifiable?: boolean;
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

/** 标签模板真实请求白名单，页面状态与创建人不进入请求。 */
export interface TemplateRequest {
  method: "GET" | "POST" | "PUT" | "DELETE";
  path: string;
  params?: {
    pageNo?: number;
    pageSize?: number;
    keyword?: string;
    versionId?: number;
    designerId?: number;
  };
  data?: unknown;
}

/** 仅协议测试夹具使用，生产请求不依赖测试上下文。 */
export interface TemplateMockRequest extends TemplateRequest {
  creatorName?: string;
}
