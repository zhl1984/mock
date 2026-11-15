import type { DynamicFormField, DynamicFormValues } from "@/dynamic-form/types";
import { validateDynamicForm } from "@/dynamic-form/validation";
import { i18n } from "@/locales";

/** 兼容原属性模板的展示模型；不是后端协议，也不依赖具体业务 layout。 */
export interface PropertyFormAttribute {
  attributeId: number;
  attributeName: string;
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
    constraint?: {
      min?: number;
      max?: number;
      maxLength?: number;
      options?: { value: string | number; label: string }[];
    };
  };
}

/** 布局批量校验与模板使用同一旧规则；保留字段键以便定位出错对象。 */
export function validateSchemaValues(
  schema: DynamicFormField[],
  values: DynamicFormValues,
) {
  return Object.entries(validateDynamicForm(schema, values)).map(
    ([field, error]) => ({
      field,
      message: i18n.global.t(`scenarioPropertyForm.validation.${error.code}`, {
        bound: error.bound ?? "",
      }),
    }),
  );
}
