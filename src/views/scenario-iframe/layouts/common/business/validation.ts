import type {
  ScenarioIframeJson,
  ScenarioIframeLabelAttribute,
} from "@/api/scenario-iframe";
import type {
  DynamicFormField,
  DynamicFormValidationError,
} from "@/dynamic-form/types";
import { validateDynamicForm } from "@/dynamic-form/validation";

/** JSON 配置只接受对象，避免空值或数组进入字段规则。 */
function record(
  value: ScenarioIframeJson | undefined,
): Record<string, ScenarioIframeJson> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value
    : {};
}

/** 按既有 label-config 契约生成公共校验 schema，保留 ENUM 的多选属性。 */
function schema(
  attributes: ScenarioIframeLabelAttribute[],
): DynamicFormField[] {
  return attributes.map((attribute) => {
    const config = record(attribute.config);
    const constraint = record(config.constraint);
    const valueType = config.valueType;
    const type: DynamicFormField["type"] =
      valueType === "ENUM"
        ? config.multiple === true
          ? "MULTI_SELECTION"
          : "DROPDOWN"
        : valueType === "BOOLEAN" ||
            valueType === "NUMBER" ||
            valueType === "DATE" ||
            valueType === "JSON" ||
            valueType === "RADIO" ||
            valueType === "MULTI_SELECTION" ||
            valueType === "DROPDOWN"
          ? valueType
          : "TEXT";
    return {
      id: String(attribute.attributeId),
      name: attribute.attributeName,
      type,
      required: config.required === true,
      readOnly: config.readOnly === true,
      minValue:
        typeof constraint.min === "number" || typeof constraint.min === "string"
          ? constraint.min
          : undefined,
      maxValue:
        typeof constraint.max === "number" || typeof constraint.max === "string"
          ? constraint.max
          : undefined,
      options: Array.isArray(constraint.options)
        ? constraint.options.flatMap((entry) => {
            const option = record(entry);
            return option.value === undefined
              ? []
              : [
                  {
                    value: option.value,
                    label: String(option.label ?? option.value),
                  },
                ];
          })
        : [],
    };
  });
}

/** 与动态表单复用同一规则；独立 SDK 不导入 UI 或全局 i18n 实例。 */
export function validateAttributes(
  attributes: ScenarioIframeLabelAttribute[],
  values: ScenarioIframeJson,
) {
  const fields = schema(attributes);
  const messages: Record<DynamicFormValidationError["code"], string> = {
    required: "该字段不能为空",
    type: "字段值格式不正确",
    min: "小于允许的最小值",
    max: "超过允许的最大值",
    option: "枚举值已失效",
    schema: "字段规则配置无效",
  };
  return Object.entries(validateDynamicForm(fields, record(values))).map(
    ([attributeId, error]) => ({ attributeId, message: messages[error.code] }),
  );
}

export interface ScenarioBusinessValidationResult {
  valid: boolean;
  errors: {
    frameId: number;
    frontId: string;
    /** 后端对象主键仅用于定位，展示必须使用 objectName。 */
    objectId?: number | null;
    objectName: string | null;
    trackId: string | null;
    labelId: number;
    attributeId?: string;
    message: string;
  }[];
}
