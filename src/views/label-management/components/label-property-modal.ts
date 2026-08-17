import type {
  LabelProperty,
  LabelPropertyInput,
  LabelPropertyOption,
  LabelPropertyType,
  LabelPropertyUpdate,
} from "@/api/label";

export type LabelPropertyModalMode = "create" | "edit";
type BaseForm = {
  name: string;
  description: string;
  unit: string;
  readonly: boolean;
  required: boolean;
};
export type LabelPropertyForm =
  | (BaseForm & {
      type: "number";
      defaultValue?: number;
      min?: number;
      max?: number;
      options: [];
      optionsMultiple: false;
    })
  | (BaseForm & {
      type: "text" | "date";
      defaultValue?: string;
      options: [];
      optionsMultiple: false;
    })
  | (BaseForm & {
      type: "boolean";
      defaultValue?: boolean;
      options: [];
      optionsMultiple: false;
    })
  | (BaseForm & {
      type: "enum";
      defaultValue?: string | number | Array<string | number>;
      options: LabelPropertyOption[];
      optionsMultiple: boolean;
    })
  | (BaseForm & {
      type: "json";
      defaultValue?: undefined;
      unit: string;
      readonly: boolean;
      options: [];
      optionsMultiple: false;
    });

/** 创建按类型收窄的独立表单。 */
export function createPropertyForm(
  property?: LabelProperty,
): LabelPropertyForm {
  const base = {
    name: property?.name ?? "",
    description: property?.description ?? "",
    unit: property?.unit ?? "",
    readonly: property?.readonly ?? false,
    required: property?.required ?? false,
  };
  if (property?.type === "number")
    return {
      ...base,
      type: "number",
      defaultValue:
        typeof property.defaultValue === "number"
          ? property.defaultValue
          : undefined,
      min: property.min,
      max: property.max,
      options: [],
      optionsMultiple: false,
    };
  if (property?.type === "boolean")
    return {
      ...base,
      type: "boolean",
      defaultValue:
        typeof property.defaultValue === "boolean"
          ? property.defaultValue
          : undefined,
      options: [],
      optionsMultiple: false,
    };
  if (property?.type === "enum")
    return {
      ...base,
      type: "enum",
      defaultValue: Array.isArray(property.defaultValue)
        ? [...property.defaultValue]
        : typeof property.defaultValue === "string" ||
            typeof property.defaultValue === "number"
          ? property.defaultValue
          : undefined,
      options: property.options?.map((item) => ({ ...item })) || [
        { label: "", value: "", description: "" },
      ],
      optionsMultiple: property.optionsMultiple ?? false,
    };
  if (property?.type === "json")
    return {
      ...base,
      type: "json",
      defaultValue: undefined,
      unit: "",
      readonly: true,
      options: [],
      optionsMultiple: false,
    };
  return {
    ...base,
    type: property?.type ?? "text",
    defaultValue:
      typeof property?.defaultValue === "string"
        ? property.defaultValue
        : undefined,
    options: [],
    optionsMultiple: false,
  };
}

/** 切换类型并清空旧类型专属字段。 */
export function changePropertyType(
  _form: LabelPropertyForm,
  type: LabelPropertyType,
): LabelPropertyForm {
  const base = {
    name: _form.name,
    description: _form.description,
    unit: "",
    readonly: _form.readonly,
    required: _form.required,
  };
  if (type === "number")
    return {
      ...base,
      type,
      defaultValue: undefined,
      min: undefined,
      max: undefined,
      options: [],
      optionsMultiple: false,
    };
  if (type === "boolean")
    return {
      ...base,
      type,
      defaultValue: undefined,
      options: [],
      optionsMultiple: false,
    };
  if (type === "enum")
    return {
      ...base,
      type,
      defaultValue: undefined,
      options: [{ label: "", value: "", description: "" }],
      optionsMultiple: false,
    };
  if (type === "json")
    return {
      ...base,
      type,
      defaultValue: undefined,
      readonly: false,
      options: [],
      optionsMultiple: false,
    };
  return {
    ...base,
    type,
    defaultValue: undefined,
    options: [],
    optionsMultiple: false,
  };
}

/** 转换为 API 新增参数。 */
export function buildLabelPropertyInput(
  form: LabelPropertyForm,
  labelId: string | number,
): LabelPropertyInput {
  return {
    ...form,
    labelId,
    defaultValue: form.defaultValue ?? null,
    options: form.options.map((item) => ({ ...item })),
  } as LabelPropertyInput;
}

/** 转换为 API 编辑参数。 */
export function buildLabelPropertyUpdate(
  form: LabelPropertyForm,
): LabelPropertyUpdate {
  return {
    ...form,
    defaultValue: form.defaultValue ?? null,
    options: form.options.map((item) => ({ ...item })),
  } as LabelPropertyUpdate;
}

/** 过滤枚举默认值，仅保留当前枚举项中仍然存在的值。 */
export function normalizeEnumDefaultValue(
  value: string | number | Array<string | number> | undefined,
  options: readonly LabelPropertyOption[],
  multiple: boolean,
): string | number | Array<string | number> | undefined {
  const validValues = new Set(
    options.flatMap((option) =>
      option.value === undefined || option.value === "" ? [] : [option.value],
    ),
  );
  if (multiple) {
    return Array.isArray(value)
      ? value.filter((item) => validValues.has(item))
      : [];
  }
  return value !== undefined && !Array.isArray(value) && validValues.has(value)
    ? value
    : undefined;
}
