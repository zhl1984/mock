import type { DynamicFormField } from "@/dynamic-form/types";

/** Demo 动态属性展示模型，独立于新版工作台 API 的传输结构。 */
export interface DemoLabelAttribute {
  attributeId: number;
  attributeName: string;
  toolBindings: unknown[];
  /** 控件配置沿用 Demo mock，切换对象时保留已有值与校验规则。 */
  config: {
    valueType:
      | "TEXT"
      | "NUMBER"
      | "BOOLEAN"
      | "ENUM"
      | "TIME"
      | "DATE"
      | "JSON";
    defaultValue?: unknown;
    required: boolean;
    readOnly: boolean;
    /** 本地校验与控件共用约束，避免输入提示和收集校验不一致。 */
    constraint?: {
      min?: number;
      max?: number;
      maxLength?: number;
      options?: { value: string | number; label: string }[];
    };
  };
}

/** Demo 标签配置只服务本地 mock 与属性编辑，不作为请求参数。 */
export interface DemoLabel {
  labelId: number;
  labelName: string;
  attributes: DemoLabelAttribute[];
  /** 全类型调试沿用旧动态表单契约；未提供时仍使用原 demo 属性控件。 */
  schema?: DynamicFormField[];
}
