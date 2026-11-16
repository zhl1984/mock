// 使用已有 UUID 实现兼容 HTTP 域名，临时标识不要求安全上下文。
import { v4 as uuidv4 } from "uuid";
import type {
  SaveLabelTemplateInput,
  TemplateEnumOption,
  TemplateLabel,
  TemplateProperty,
  TemplatePropertyType,
  TemplateTool,
} from "@/types/label-template";
import utils from "@/utils";
import { LABEL_COLOR_PRESETS } from "./label-colors";

/** 草稿里的三类标签；操作片段与全局标签都不配置工具。 */
export const DRAFT_LABEL_GROUPS = [
  "labels",
  "globalLabels",
  "actionSegments",
] as const;

export type DraftLabelGroup = (typeof DRAFT_LABEL_GROUPS)[number];

export interface EditorIssue {
  labelId?: string;
  group?: DraftLabelGroup;
  propertyId?: string;
  field: string;
  messageKey: string;
}

/**
 * 新属性默认不设置默认值，避免把空值误转成 0 或 false。
 * ID 仅用于草稿选择和错误定位，不解释为后端主键。
 */
export function createProperty(): TemplateProperty {
  return {
    id: uuidv4(),
    name: "",
    type: "text",
    required: false,
    readonly: false,
    defaultValue: null,
  };
}

/**
 * 构造一条空枚举选项；临时 ID 仅用于草稿页面关联，不提交后端。
 */
export function createEnumOption(): TemplateEnumOption {
  return { id: uuidv4(), name: "", value: "", description: "" };
}

/**
 * 更换类型时只保留通用字段，防止数值范围或枚举项残留到其他类型。
 * 返回新对象以便父级整体更新；不原地修改子组件传入的数据。
 * 切到枚举时默认提供一条空选项，便于用户直接填写；不填写可删除该行。
 */
export function changePropertyType(
  property: TemplateProperty,
  type: TemplatePropertyType,
): TemplateProperty {
  return {
    id: property.id,
    name: property.name,
    required: property.required,
    readonly: property.readonly,
    type,
    defaultValue: null,
    ...(type === "number" ? { min: null, max: null, unit: "" } : {}),
    // 枚举默认给一条空选项行，避免切换后还要先点新增才能填写。
    ...(type === "enum"
      ? { options: [createEnumOption()], multiple: false }
      : {}),
  };
}

/** 自定义标签优先随机使用本组未占用的预设色；全局标签没有默认颜色。 */
export function createLabel(
  global: boolean,
  groupLabels: readonly TemplateLabel[] = [],
): TemplateLabel {
  const label: TemplateLabel = {
    id: uuidv4(),
    name: "",
    properties: [],
  };
  if (global) return label;
  const usedColors = new Set(
    groupLabels.map((item) => item.color?.toLowerCase()),
  );
  const unused = LABEL_COLOR_PRESETS.filter(
    (item) => !usedColors.has(item.color),
  );
  // 预设色用尽后允许重复，颜色仅用于区分标签。
  const candidates = unused.length ? unused : LABEL_COLOR_PRESETS;
  return {
    ...label,
    toolId: "",
    color: candidates[Math.floor(Math.random() * candidates.length)]!.color,
  };
}

/** 按选项排列返回有效默认 ID，单选与多选共用，避免关闭多选时选择不确定。 */
export function enumDefaultIds(property: TemplateProperty): string[] {
  const selected = Array.isArray(property.defaultValue)
    ? property.defaultValue
    : [property.defaultValue];
  return (property.options ?? [])
    .filter((option) => selected.includes(option.id))
    .map((option) => option.id);
}

/** 开启保留原默认项，关闭只保留排列最前的一项；无选择始终用 null 表示。 */
export function changeEnumMultiple(
  property: TemplateProperty,
  multiple: boolean,
): TemplateProperty {
  const selected = enumDefaultIds(property);
  return {
    ...property,
    multiple,
    defaultValue:
      multiple && selected.length ? selected : (selected[0] ?? null),
  };
}

/**
 * 深复制标签并重新分配全部编辑 ID，枚举默认项随新 ID 同步迁移。
 * 不使用 structuredClone，以兼容页面传入的 Vue 响应式代理。
 * 名称后缀由调用方按界面语言添加，本函数只处理数据独立性。
 */
export function copyLabel(label: TemplateLabel): TemplateLabel {
  // 动态配置可带未知嵌套扩展，先深拷贝，防止副本修改污染原标签。
  const copied = utils.cloneDeep(label);
  return {
    ...copied,
    id: uuidv4(),
    properties: copied.properties.map((property) => {
      const options = property.options?.map((option) => ({
        ...option,
        id: uuidv4(),
      }));
      const selected = enumDefaultIds(property);
      const copiedDefaults =
        options
          ?.filter((_option, index) =>
            selected.includes(property.options![index]!.id),
          )
          .map((option) => option.id) ?? [];
      return {
        ...property,
        id: uuidv4(),
        ...(options ? { options } : {}),
        defaultValue:
          property.type === "enum"
            ? property.multiple && copiedDefaults.length
              ? copiedDefaults
              : (copiedDefaults[0] ?? null)
            : property.defaultValue,
      };
    }),
  };
}

/** 统一构造定位信息，页面据此切换标签并展开出错属性。 */
function issue(field: string, error: string): EditorIssue {
  return { field, messageKey: `labelTemplate.editor.errors.${error}` };
}

/**
 * 仅校验已确认的属性规则；空默认值合法，0 和 false 均保留其业务含义。
 * 枚举名称只在当前属性内查重，枚举值不要求唯一。
 * 只读与必填属于配置开关，不要求在模板设计时填写默认值。
 */
function validateProperty(property: TemplateProperty): EditorIssue | undefined {
  if (!property.name.trim()) return issue("name", "propertyName");
  if (property.type === "enum") {
    const names = new Set<string>();
    for (const option of property.options ?? []) {
      const name = option.name.trim();
      // 只做已确认的重名校验，不额外引入枚举名称必填规则。
      if (names.has(name)) return issue("options", "enumNameDuplicate");
      names.add(name);
    }
    // 接口按 value 存默认项，重复值被选为默认时无法唯一回显到枚举项。
    const options = property.options ?? [];
    for (const id of enumDefaultIds(property)) {
      const selected = options.find((option) => option.id === id)!;
      if (
        options.filter((option) => option.value === selected.value).length > 1
      )
        return issue("defaultValue", "enumDefaultAmbiguous");
    }
  }
  if (property.type === "number") {
    for (const field of ["min", "max", "defaultValue"] as const) {
      const value = property[field];
      if (
        value != null &&
        (typeof value !== "number" || !Number.isFinite(value))
      ) {
        return issue(field, "number");
      }
    }
    const { min, max, defaultValue } = property;
    if (min != null && max != null && min > max) return issue("min", "range");
    if (
      typeof defaultValue === "number" &&
      ((min != null && defaultValue < min) ||
        (max != null && defaultValue > max))
    ) {
      return issue("defaultValue", "defaultRange");
    }
  }
  // JSON 默认值为空表示不设置；只有非空输入才需解析语法。
  if (
    property.type === "json" &&
    property.defaultValue != null &&
    property.defaultValue !== ""
  ) {
    try {
      JSON.parse(String(property.defaultValue));
    } catch {
      return issue("defaultValue", "json");
    }
  }
  return undefined;
}

/**
 * 按自定义、全局、操作片段的顺序校验全部草稿，返回首个可定位错误。
 * 不仅检查当前标签，避免切换页签后留下无法保存的隐藏错误。
 * 名称在三类标签间唯一；只有自定义标签需要工具。模型关系可选，不做完整匹配校验。
 */
export function validateTemplate(
  input: SaveLabelTemplateInput,
  tools: TemplateTool[],
): EditorIssue | undefined {
  if (!input.name.trim()) return issue("name", "name");
  if (input.name.trim().length > 50) return issue("name", "nameTooLong");
  const groups: { key: DraftLabelGroup; plain: boolean }[] = [
    { key: "labels", plain: false },
    { key: "globalLabels", plain: true },
    { key: "actionSegments", plain: true },
  ];
  // 三类都为空才拦截；操作片段单独存在时也允许保存。
  if (groups.every((group) => !input[group.key].length))
    return issue("labels", "labelsRequired");
  const labelNames = new Set<string>();
  for (const group of groups) {
    for (const label of input[group.key]) {
      let error: EditorIssue | undefined;
      if (!label.name.trim()) error = issue("labelName", "labelName");
      else if (labelNames.has(label.name.trim())) {
        error = issue("labelName", "labelNameDuplicate");
      } else if (
        !group.plain &&
        label.color &&
        !/^#(?:[\da-f]{3}|[\da-f]{4}|[\da-f]{6}|[\da-f]{8})$/i.test(
          label.color ?? "",
        )
      ) {
        error = issue("color", "color");
      } else if (
        !group.plain &&
        !tools.some((tool) => tool.id === label.toolId)
      ) {
        error = issue("tool", "tool");
      }
      if (error) return { ...error, labelId: label.id, group: group.key };
      labelNames.add(label.name.trim());
      const propertyNames = new Set<string>();
      for (const property of label.properties) {
        const propertyError = propertyNames.has(property.name.trim())
          ? issue("name", "propertyNameDuplicate")
          : validateProperty(property);
        if (propertyError) {
          return {
            ...propertyError,
            labelId: label.id,
            group: group.key,
            propertyId: property.id,
          };
        }
        propertyNames.add(property.name.trim());
      }
    }
  }
  return undefined;
}
