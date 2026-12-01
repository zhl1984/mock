import type { LabelTemplateRecord } from "@/api/label-template";

// 页面只操作业务草稿；正式接口字段及枚举默认值由 API 转换层负责。
export type TemplatePropertyType =
  | "text"
  | "number"
  | "date"
  | "boolean"
  | "enum"
  | "json";

export interface TemplateEnumOption {
  modelValue?: string;
  id: string;
  name: string;
  value: string;
  description: string;
  // 空描述在协议中可能为 null，未编辑时保留原语义。
  descriptionWasNull?: boolean;
}

export interface TemplateProperty {
  modelAttribute?: string | null;
  id: string;
  name: string;
  type: TemplatePropertyType;
  required: boolean;
  readonly: boolean;
  // 空值表示不设置默认；枚举保存选项 ID，多选时保存 ID 数组，改值不丢关联。
  defaultValue: string | number | boolean | string[] | null;
  min?: number | null;
  max?: number | null;
  unit?: string;
  options?: TemplateEnumOption[];
  multiple?: boolean;
  // 保留接口 config 的未知扩展；已知字段在提交时用当前表单值覆盖。
  configExtensions?: Record<string, unknown>;
}

export interface TemplateLabel {
  id: string;
  name: string;
  // 全局标签只展示已有颜色，缺失时不生成默认色。
  color?: string;
  toolId?: string;
  toolName?: string;
  description?: string | null;
  properties: TemplateProperty[];
}

export interface TemplateMapping {
  labelId: string;
  modelLabelId: string;
  modelLabelName?: string | null;
}

export interface TemplateTool {
  id: string;
  name: string;
}

export interface TemplateModelLabel {
  attributes?: {
    attributeName: string;
    valueType: string;
    multiple: boolean;
    options: string[];
  }[];
  id: string;
  name: string;
  /** 来源用于区分不同模型的同名标签，不写入标签名称快照。 */
  modelId?: string;
  modelName?: string;
}

export interface LabelTemplateDetail extends LabelTemplateRecord {
  /** 详情数据类型编码，由接口 dataTypeCode 转换，用于识别具身智能等场景。 */
  typeCode: string;
  versionId?: number | null;
  // 顶层空描述在 JSON 往返时保持 null，界面仍使用可直接绑定的字符串。
  descriptionWasNull?: boolean;
  labels: TemplateLabel[];
  globalLabels: TemplateLabel[];
  /** 具身智能操作片段，协议 labelType 为 ACTION_SEGMENT，编辑规则与全局标签相同。 */
  actionSegments: TemplateLabel[];
  mappings: TemplateMapping[];
}

// 保存白名单仅包含可编辑字段；关闭匹配后由 API 转换清空已保存关系。
export interface SaveLabelTemplateInput {
  name: string;
  modelMatched: boolean;
  labels: TemplateLabel[];
  globalLabels: TemplateLabel[];
  actionSegments: TemplateLabel[];
  mappings: TemplateMapping[];
}
