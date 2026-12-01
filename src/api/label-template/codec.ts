// 使用已有 UUID 实现兼容 HTTP 域名，临时标识不要求安全上下文。
import { v4 as uuidv4 } from "uuid";
import type {
  LabelTemplateDetail,
  SaveLabelTemplateInput,
  TemplateLabel,
  TemplateProperty,
  TemplatePropertyType,
} from "@/types/label-template";
import type {
  TemplateAttributeDto,
  TemplateConfigDto,
  TemplateDetailDto,
  TemplateLabelDto,
  TemplateSaveDto,
} from "./dto";

/** JSON 输入与保存转换的错误路径，调用方按当前场景显示国际化提示。 */
export class TemplateContractError extends Error {
  constructor(
    public path: string,
    public kind = "structure",
  ) {
    super(`Invalid template at ${path}`);
  }
}

/** 用户输入不接受隐式类型转换，避免 JSON 错误覆盖当前草稿。 */
function check(
  valid: boolean,
  path: string,
  kind = "structure",
): asserts valid {
  if (!valid) throw new TemplateContractError(path, kind);
}

/** 对象只校验明确字段；config/constraint 的扩展由专用校验保留。 */
function object(
  value: unknown,
  path: string,
  keys?: string[],
): Record<string, unknown> {
  check(
    value !== null && typeof value === "object" && !Array.isArray(value),
    path,
  );
  if (keys)
    for (const key of Object.keys(value))
      check(keys.includes(key), `${path}.${key}`, "unknownField");
  return value as Record<string, unknown>;
}

/** 接口标识必须是正安全整数，不能让浮点或精度丢失的 ID 建立关系。 */
function id(value: unknown, path: string): asserts value is number {
  check(
    typeof value === "number" && Number.isSafeInteger(value) && value > 0,
    path,
  );
}

/** 校验配置已知字段及枚举引用，未知扩展保持原值。 */
function validateConfig(value: unknown, path: string): void {
  const config = object(value, path);
  check(
    typeof config.valueType === "string" &&
      ["TEXT", "NUMBER", "DATE", "BOOLEAN", "ENUM", "JSON"].includes(
        config.valueType,
      ),
    `${path}.valueType`,
  );
  check(typeof config.required === "boolean", `${path}.required`);
  check(typeof config.multiple === "boolean", `${path}.multiple`);
  if ("readonly" in config)
    check(typeof config.readonly === "boolean", `${path}.readonly`);
  const constraint = object(config.constraint, `${path}.constraint`);
  for (const key of ["min", "max"])
    if (key in constraint)
      check(
        constraint[key] === null ||
          (typeof constraint[key] === "number" &&
            Number.isFinite(constraint[key])),
        `${path}.constraint.${key}`,
      );
  if ("unit" in constraint)
    check(typeof constraint.unit === "string", `${path}.constraint.unit`);
  let optionValues: string[] = [];
  if ("options" in constraint) {
    check(Array.isArray(constraint.options), `${path}.constraint.options`);
    optionValues = constraint.options.map((entry, index) => {
      const optionPath = `${path}.constraint.options[${index}]`;
      const option = object(entry, optionPath, [
        "label",
        "modelValue",
        "value",
        "description",
      ]);
      check(typeof option.label === "string", `${optionPath}.label`);
      if ("modelValue" in option)
        check(
          typeof option.modelValue === "string",
          `${optionPath}.modelValue`,
        );
      check(typeof option.value === "string", `${optionPath}.value`);
      check(
        option.description === null || typeof option.description === "string",
        `${optionPath}.description`,
      );
      return option.value as string;
    });
  }
  const defaultValue = config.defaultValue;
  check("defaultValue" in config, `${path}.defaultValue`);
  if (defaultValue === null) return;
  if (config.valueType === "ENUM") {
    check(
      config.multiple
        ? Array.isArray(defaultValue) &&
            defaultValue.every((entry) => typeof entry === "string")
        : typeof defaultValue === "string",
      `${path}.defaultValue`,
    );
    const selected = Array.isArray(defaultValue)
      ? defaultValue
      : [defaultValue];
    check(
      new Set(selected).size === selected.length,
      `${path}.defaultValue`,
      "reference",
    );
    // 重复 value 本身合法；只有默认值无法唯一对应枚举项时拒绝歧义。
    for (const entry of selected)
      check(
        optionValues.filter((value) => value === entry).length === 1,
        `${path}.defaultValue`,
        "reference",
      );
  } else if (config.valueType === "NUMBER")
    check(
      typeof defaultValue === "number" && Number.isFinite(defaultValue),
      `${path}.defaultValue`,
    );
  else if (config.valueType === "BOOLEAN")
    check(typeof defaultValue === "boolean", `${path}.defaultValue`);
  else check(typeof defaultValue === "string", `${path}.defaultValue`);
}

/** 校验用户编辑的 JSON；服务端响应不经过此严格输入校验。 */
export function parseTemplateDetailDto(
  value: unknown,
  allowIncomplete = false,
): TemplateDetailDto {
  const dto = object(value, "$", [
    "id",
    "templateName",
    "dataTypeId",
    "dataTypeName",
    "dataTypeCode",
    "description",
    "versionId",
    "modelMatchEnabled",
    "labels",
  ]);
  id(dto.id, "$.id");
  id(dto.dataTypeId, "$.dataTypeId");
  check(typeof dto.templateName === "string", "$.templateName");
  check(typeof dto.dataTypeName === "string", "$.dataTypeName");
  // 编码是只读元数据，手写 JSON 必须原样带回，不能省略或改成其他类型。
  check(typeof dto.dataTypeCode === "string", "$.dataTypeCode");
  check(
    dto.description === undefined ||
      dto.description === null ||
      typeof dto.description === "string",
    "$.description",
  );
  if (dto.versionId !== null) id(dto.versionId, "$.versionId");
  check(
    dto.modelMatchEnabled === 0 || dto.modelMatchEnabled === 1,
    "$.modelMatchEnabled",
  );
  check(Array.isArray(dto.labels), "$.labels");
  const labelIds = new Set<number>();
  for (const [index, entry] of dto.labels.entries()) {
    const path = `$.labels[${index}]`;
    const label = object(entry, path, [
      "id",
      "labelName",
      "labelType",
      "annotationToolId",
      "annotationToolName",
      "labelColor",
      "description",
      "modelLabelId",
      "modelLabelName",
      "attributes",
    ]);
    if ("id" in label) {
      id(label.id, `${path}.id`);
      check(!labelIds.has(label.id), `${path}.id`, "duplicateId");
      labelIds.add(label.id);
    }
    check(typeof label.labelName === "string", `${path}.labelName`);
    check(
      label.labelType === "NORMAL" ||
        label.labelType === "GLOBAL" ||
        label.labelType === "ACTION_SEGMENT",
      `${path}.labelType`,
    );
    if (label.labelType === "NORMAL") {
      // 0 仅为自定义标签 JSON 草稿的未选占位，真实响应及保存要求正整数。
      if (!(allowIncomplete && label.annotationToolId === 0))
        id(label.annotationToolId, `${path}.annotationToolId`);
      if ("annotationToolName" in label)
        check(
          typeof label.annotationToolName === "string",
          `${path}.annotationToolName`,
        );
    } else {
      // 全局标签和操作片段都没有工具，拒绝 JSON 中误加的字段，避免切回表单时静默丢失。
      for (const key of ["annotationToolId", "annotationToolName"])
        check(!(key in label), `${path}.${key}`, "unknownField");
    }
    for (const key of ["labelColor", "description", "modelLabelName"])
      if (key in label)
        check(
          label[key] === null || typeof label[key] === "string",
          `${path}.${key}`,
        );
    if (label.modelLabelId != null) {
      id(label.modelLabelId, `${path}.modelLabelId`);
    }
    check(Array.isArray(label.attributes), `${path}.attributes`);
    const attributeIds = new Set<number>();
    for (const [attributeIndex, entry] of label.attributes.entries()) {
      const attributePath = `${path}.attributes[${attributeIndex}]`;
      const attribute = object(entry, attributePath, [
        "id",
        "attributeName",
        "modelAttribute",
        "config",
      ]);
      if ("id" in attribute) {
        id(attribute.id, `${attributePath}.id`);
        check(
          !attributeIds.has(attribute.id),
          `${attributePath}.id`,
          "duplicateId",
        );
        attributeIds.add(attribute.id);
      }
      check(
        typeof attribute.attributeName === "string",
        `${attributePath}.attributeName`,
      );
      validateConfig(attribute.config, `${attributePath}.config`);
      if ("modelAttribute" in attribute)
        check(
          attribute.modelAttribute === null ||
            typeof attribute.modelAttribute === "string",
          `${attributePath}.modelAttribute`,
        );
    }
  }
  return JSON.parse(JSON.stringify(dto)) as TemplateDetailDto;
}

/** 将协议枚举 value 转为仅供控件选中的临时 ID，扩展配置保存独立快照。 */
function fromAttribute(dto: TemplateAttributeDto): TemplateProperty {
  const config = dto.config;
  const options = config.constraint.options?.map((option, index) => ({
    // 选项 ID 仅在当前属性内使用，稳定索引避免无修改往返时无谓重建控件。
    id: `enum-option-${index}`,
    name: option.label,
    value: option.value,
    ...(option.modelValue !== undefined
      ? { modelValue: option.modelValue }
      : {}),
    description: option.description ?? "",
    ...(option.description === null ? { descriptionWasNull: true } : {}),
  }));
  let defaultValue = config.defaultValue;
  if (config.valueType === "ENUM" && defaultValue !== null) {
    const values = Array.isArray(defaultValue) ? defaultValue : [defaultValue];
    const selected = values.map(
      (value) => options!.find((option) => option.value === value)!.id,
    );
    defaultValue = config.multiple ? selected : selected[0]!;
  }
  return {
    id: dto.id === undefined ? uuidv4() : String(dto.id),
    name: dto.attributeName,
    ...(dto.modelAttribute !== undefined
      ? { modelAttribute: dto.modelAttribute }
      : {}),
    type: config.valueType.toLowerCase() as TemplatePropertyType,
    required: config.required,
    readonly: config.readonly === true,
    defaultValue,
    multiple: config.multiple,
    ...(options ? { options } : {}),
    ...(config.constraint.min !== undefined
      ? { min: config.constraint.min as number | null }
      : {}),
    ...(config.constraint.max !== undefined
      ? { max: config.constraint.max as number | null }
      : {}),
    ...(config.constraint.unit !== undefined
      ? { unit: config.constraint.unit as string }
      : {}),
    configExtensions: JSON.parse(JSON.stringify(config)) as Record<
      string,
      unknown
    >,
  };
}

/** 按接口字段转换两组标签；展示名称为空不阻断详情，JSON 输入由调用方先校验。 */
export function fromTemplateDetailDto(
  dto: TemplateDetailDto,
): LabelTemplateDetail {
  const detail: LabelTemplateDetail = {
    id: String(dto.id),
    name: dto.templateName,
    typeId: String(dto.dataTypeId),
    typeName: dto.dataTypeName ?? "",
    // 缺失或 null 不当成具身智能，也不阻断详情打开。
    typeCode: typeof dto.dataTypeCode === "string" ? dto.dataTypeCode : "",
    categoryId: String(dto.dataTypeId),
    categoryName: dto.dataTypeName ?? "",
    description: dto.description ?? "",
    ...(dto.description === null ? { descriptionWasNull: true } : {}),
    creatorName: "",
    versionId: dto.versionId,
    modelMatched: dto.modelMatchEnabled === 1,
    labels: [],
    globalLabels: [],
    actionSegments: [],
    mappings: [],
  };
  for (const item of dto.labels) {
    const label: TemplateLabel = {
      id: item.id === undefined ? uuidv4() : String(item.id),
      name: item.labelName,
      ...(item.labelType === "NORMAL"
        ? {
            toolId:
              item.annotationToolId === 0 ? "" : String(item.annotationToolId),
          }
        : {}),
      ...(item.labelType === "NORMAL" && item.annotationToolName != null
        ? { toolName: item.annotationToolName }
        : {}),
      ...(item.labelColor != null ? { color: item.labelColor } : {}),
      ...(item.description !== undefined
        ? { description: item.description }
        : {}),
      properties: item.attributes.map(fromAttribute),
    };
    (item.labelType === "GLOBAL"
      ? detail.globalLabels
      : item.labelType === "ACTION_SEGMENT"
        ? detail.actionSegments
        : detail.labels
    ).push(label);
    if (item.labelType === "NORMAL" && item.modelLabelId != null)
      detail.mappings.push({
        labelId: label.id,
        modelLabelId: String(item.modelLabelId),
        ...(item.modelLabelName !== undefined
          ? { modelLabelName: item.modelLabelName }
          : {}),
      });
  }
  return detail;
}

/** 本地 UUID 不作为服务端 ID 发送；候选必须来自数字 ID 协议。 */
function numericId(value: string | undefined): number | undefined {
  return value &&
    /^[1-9]\d*$/.test(value) &&
    Number.isSafeInteger(Number(value))
    ? Number(value)
    : undefined;
}

/** 从当前表单重建已知配置，同时无损合并未知 config/constraint 字段。 */
function toAttribute(
  property: TemplateProperty,
  includeId: boolean,
  includeMapping: boolean,
  path: string,
): TemplateAttributeDto {
  const original = property.configExtensions ?? {};
  const constraint = {
    ...object(original.constraint ?? {}, `${path}.constraint`),
  };
  // TODO：readonly、数值约束和 JSON 类型为现有本地扩展，待后端确认正式布局。
  if (property.type === "number") {
    // 只覆盖当前类型的可编辑约束，其他动态约束保持原样；换类型由编辑器清理快照。
    for (const key of ["min", "max", "unit"]) delete constraint[key];
    for (const key of ["min", "max", "unit"] as const)
      if (property[key] !== undefined) constraint[key] = property[key];
  }
  let defaultValue = property.defaultValue;
  if (property.type === "enum") {
    constraint.options = (property.options ?? []).map((option) => ({
      label: option.name,
      ...(includeMapping &&
      typeof property.modelAttribute === "string" &&
      option.modelValue !== undefined
        ? { modelValue: option.modelValue }
        : {}),
      value: option.value,
      description:
        option.descriptionWasNull && option.description === ""
          ? null
          : option.description,
    }));
    if (defaultValue !== null) {
      const ids = Array.isArray(defaultValue) ? defaultValue : [defaultValue];
      const selected = ids.map((id) => {
        const option = property.options?.find((option) => option.id === id);
        check(Boolean(option), `${path}.defaultValue`, "reference");
        return option!.value;
      });
      defaultValue = property.multiple ? selected : selected[0]!;
    }
  }
  const config: TemplateConfigDto = {
    ...original,
    valueType: property.type.toUpperCase(),
    required: property.required,
    multiple:
      property.type === "enum"
        ? Boolean(property.multiple)
        : Boolean(original.multiple),
    defaultValue,
    constraint,
    ...(property.readonly || "readonly" in original
      ? { readonly: property.readonly }
      : {}),
  };
  validateConfig(config, path);
  const propertyId = numericId(property.id);
  return {
    ...(includeId && propertyId !== undefined ? { id: propertyId } : {}),
    attributeName: property.name,
    ...(includeMapping && property.modelAttribute !== undefined
      ? { modelAttribute: property.modelAttribute }
      : {}),
    config,
  };
}

/** 同一转换用于详情展示和提交；只有提交时清除关闭后的模型关系及响应补充字段。 */
function toLabels(
  input: SaveLabelTemplateInput,
  detail: boolean,
): TemplateLabelDto[] {
  const result: TemplateLabelDto[] = [];
  // 操作片段放在最后，已有自定义和全局标签的相对顺序保持不变。
  const groups: {
    labels: SaveLabelTemplateInput["labels"];
    labelType: "NORMAL" | "GLOBAL" | "ACTION_SEGMENT";
    plain: boolean;
  }[] = [
    { labels: input.labels, labelType: "NORMAL", plain: false },
    { labels: input.globalLabels, labelType: "GLOBAL", plain: true },
    {
      labels: input.actionSegments,
      labelType: "ACTION_SEGMENT",
      plain: true,
    },
  ];
  for (const group of groups) {
    const offset = result.length;
    group.labels.forEach((label, index) => {
      const path = `$.labels[${offset + index}]`;
      const annotationToolId =
        numericId(label.toolId) ?? (detail ? 0 : undefined);
      // 无工具类型即使草稿残留工具字段也不输出；自定义标签保存仍必须选择工具。
      if (!group.plain)
        check(annotationToolId !== undefined, `${path}.annotationToolId`);
      const labelId = numericId(label.id);
      const mapping = input.mappings.find((item) => item.labelId === label.id);
      const modelLabelId = numericId(mapping?.modelLabelId);
      result.push({
        ...(detail && labelId !== undefined ? { id: labelId } : {}),
        labelName: label.name,
        labelType: group.labelType,
        ...(!group.plain ? { annotationToolId } : {}),
        ...(!group.plain && detail && label.toolName !== undefined
          ? { annotationToolName: label.toolName }
          : {}),
        ...(label.color !== undefined ? { labelColor: label.color } : {}),
        ...(label.description !== undefined
          ? { description: label.description }
          : {}),
        // 开启匹配但未选择时省略模型字段；关闭保存仍按协议清空关系。
        ...(!group.plain &&
        (detail || !input.modelMatched || modelLabelId !== undefined)
          ? {
              modelLabelId:
                detail || input.modelMatched ? (modelLabelId ?? null) : null,
            }
          : {}),
        ...(!group.plain &&
        mapping?.modelLabelName !== undefined &&
        (detail || !input.modelMatched || modelLabelId !== undefined)
          ? {
              modelLabelName:
                detail || input.modelMatched ? mapping.modelLabelName : null,
            }
          : {}),
        attributes: label.properties.map((property, propertyIndex) =>
          toAttribute(
            property,
            detail,
            !group.plain &&
              modelLabelId !== undefined &&
              (detail || input.modelMatched),
            `${path}.attributes[${propertyIndex}].config`,
          ),
        ),
      });
    });
  }
  return result;
}

/** JSON 采用完整详情形状，元数据在页面解析时与当前模板比较。 */
export function toTemplateDetailDto(
  detail: LabelTemplateDetail,
): TemplateDetailDto {
  const templateId = numericId(detail.id);
  const dataTypeId = numericId(detail.typeId);
  check(templateId !== undefined, "$.id");
  check(dataTypeId !== undefined, "$.dataTypeId");
  return {
    id: templateId,
    templateName: detail.name,
    dataTypeId,
    dataTypeName: detail.typeName,
    dataTypeCode: detail.typeCode,
    description:
      detail.descriptionWasNull && detail.description === ""
        ? null
        : detail.description,
    versionId: detail.versionId ?? null,
    modelMatchEnabled: detail.modelMatched ? 1 : 0,
    labels: toLabels(detail, true),
  };
}

/** 保存严格采用 PUT 白名单，不提交模板元数据及服务端分配的节点 ID。 */
export function toTemplateSaveDto(
  input: SaveLabelTemplateInput,
): TemplateSaveDto {
  return {
    templateName: input.name,
    modelMatchEnabled: input.modelMatched ? 1 : 0,
    labels: toLabels(input, false),
  };
}
