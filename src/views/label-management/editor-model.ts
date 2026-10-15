import { getLabelTemplateMock } from "./mock-data";

export type LabelAttributeType =
  | "number"
  | "text"
  | "date"
  | "boolean"
  | "enum"
  | "json";
export type ConstraintMode = "standard" | "range";

export type LabelEditorAttributeOption = {
  id: string;
  displayName: string;
  exportName: string;
  value: string;
  description: string;
  isDefault: boolean;
};

export type LabelEditorAttribute = {
  id: string;
  displayName: string;
  exportName: string;
  type: LabelAttributeType;
  defaultValue?: number | string | boolean;
  min?: number;
  max?: number;
  unit: string;
  readonly: boolean;
  required: boolean;
  optionsMultiple: boolean;
  children: LabelEditorAttributeOption[];
};

export type LabelEditorItem = {
  id: string;
  displayName: string;
  exportName: string;
  color: string;
  tool?: string;
  exampleImageName?: string;
  attributes: LabelEditorAttribute[];
  keypointAttributes: LabelEditorAttribute[];
  constraintMode: ConstraintMode;
  constraints: {
    length: [string, string];
    width: [string, string];
    area: [string, string];
    points: [string, string];
  };
};

export type LabelModelMatch = {
  labelId: string;
  modelLabel: string | undefined;
};

/** 模型输出标签选项适配层；后续可替换为模型服务接口返回值。 */
export const MODEL_OUTPUT_LABEL_OPTIONS = [
  { value: "car", label: "car" },
  { value: "suv", label: "suv" },
  { value: "bus", label: "bus" },
  { value: "truck", label: "truck" },
  { value: "pedestrian", label: "pedestrian" },
  { value: "cyclist", label: "cyclist" },
];

export type LabelTemplateEditorData = {
  name: string;
  labels: LabelEditorItem[];
  globalLabels: LabelEditorItem[];
  modelMatchingEnabled: boolean;
  modelLabelMatches: LabelModelMatch[];
};

const EDITOR_STORAGE_PREFIX = "label-template-editor:";

function emptyConstraints(): LabelEditorItem["constraints"] {
  return {
    length: ["", ""],
    width: ["", ""],
    area: ["", ""],
    points: ["", ""],
  };
}

function label(
  id: string,
  displayName: string,
  exportName: string,
  color: string,
): LabelEditorItem {
  return {
    id,
    displayName,
    exportName,
    color,
    tool: "rectangle",
    attributes: [],
    keypointAttributes: [],
    constraintMode: "range",
    constraints: emptyConstraints(),
  };
}

function vehicleEditor(): LabelTemplateEditorData {
  return {
    name: "机动车标签模版",
    labels: [
      label("car", "小轿车", "car", "#3b82f6"),
      label("suv", "suv", "suv", "#a855f7"),
      label("bus", "公交车", "bus", "#2563eb"),
      label("truck", "卡车", "truck", "#662af5"),
    ],
    globalLabels: [
      {
        ...label("headstock", "车头", "headstock", "#13a987"),
        tool: undefined,
        attributes: [
          {
            id: "is-headstock",
            displayName: "是否是车头",
            exportName: "headstock",
            type: "enum",
            unit: "",
            readonly: false,
            required: false,
            optionsMultiple: false,
            children: [
              {
                id: "headstock-yes",
                displayName: "是",
                exportName: "yes",
                value: "yes",
                description: "",
                isDefault: true,
              },
              {
                id: "headstock-no",
                displayName: "否",
                exportName: "no",
                value: "no",
                description: "",
                isDefault: false,
              },
            ],
          },
        ],
      },
    ],
    modelMatchingEnabled: false,
    modelLabelMatches: [],
  };
}

function blankEditor(templateId: string): LabelTemplateEditorData {
  return {
    name: getLabelTemplateMock(templateId)?.name ?? "标签模版",
    labels: [],
    globalLabels: [],
    modelMatchingEnabled: false,
    modelLabelMatches: [],
  };
}

export function cloneEditorData(
  data: LabelTemplateEditorData,
): LabelTemplateEditorData {
  return JSON.parse(JSON.stringify(data)) as LabelTemplateEditorData;
}

function isEditorData(value: unknown): value is LabelTemplateEditorData {
  if (!value || typeof value !== "object") return false;
  const data = value as Partial<LabelTemplateEditorData>;
  return (
    typeof data.name === "string" &&
    Array.isArray(data.labels) &&
    Array.isArray(data.globalLabels)
  );
}

/** 创建默认文本属性，供空列表补齐和编辑器新增共用。 */
export function createDefaultLabelAttribute(id: string): LabelEditorAttribute {
  return {
    id,
    displayName: "",
    exportName: "",
    type: "text",
    unit: "",
    readonly: false,
    required: false,
    optionsMultiple: false,
    children: [],
  };
}

/** 补齐空属性列表与旧草稿字段，保留已有属性内容。 */
function normalizeEditorData(
  data: LabelTemplateEditorData,
): LabelTemplateEditorData {
  const cloned = cloneEditorData(data);
  [...cloned.labels, ...cloned.globalLabels].forEach((item) => {
    item.constraints.points ??= ["", ""];
    // 编辑工作区至少保留一条属性；隐藏的关键点配置不受影响。
    if (!item.attributes.length) {
      item.attributes.push(
        createDefaultLabelAttribute(`${item.id}-default-attribute`),
      );
    }
    [...item.attributes, ...item.keypointAttributes].forEach((attribute) => {
      const legacyType = String(attribute.type);
      attribute.type =
        legacyType === "single" || legacyType === "multiple"
          ? "enum"
          : legacyType === "input"
            ? "text"
            : (legacyType as LabelAttributeType);
      attribute.unit ??= "";
      attribute.readonly = attribute.readonly === true;
      attribute.required = attribute.required === true;
      attribute.optionsMultiple =
        legacyType === "multiple" || attribute.optionsMultiple === true;
      attribute.children = Array.isArray(attribute.children)
        ? attribute.children.map((option) => ({
            ...option,
            value: option.value ?? option.exportName ?? option.displayName,
            description: option.description ?? "",
          }))
        : [];
    });
  });
  cloned.modelMatchingEnabled = cloned.modelMatchingEnabled === true;
  cloned.modelLabelMatches = Array.isArray(cloned.modelLabelMatches)
    ? cloned.modelLabelMatches
        .filter(
          (match) =>
            typeof match?.labelId === "string" &&
            (typeof match?.modelLabel === "string" ||
              typeof match?.modelLabel === "undefined"),
        )
        .map((match) => ({
          labelId: match.labelId,
          modelLabel: match.modelLabel || undefined,
        }))
    : [];
  return cloned;
}

export function getLabelTemplateEditorData(
  templateId: string,
): LabelTemplateEditorData {
  try {
    const saved = JSON.parse(
      sessionStorage.getItem(`${EDITOR_STORAGE_PREFIX}${templateId}`) ?? "null",
    ) as unknown;
    if (isEditorData(saved)) return normalizeEditorData(saved);
  } catch {
    // 本地草稿损坏时恢复默认编辑数据。
  }
  return normalizeEditorData(
    templateId === "0001" ? vehicleEditor() : blankEditor(templateId),
  );
}

export function saveLabelTemplateEditorData(
  templateId: string,
  data: LabelTemplateEditorData,
): void {
  sessionStorage.setItem(
    `${EDITOR_STORAGE_PREFIX}${templateId}`,
    JSON.stringify(data),
  );
}

export function parseLabelTemplateEditorJson(
  text: string,
): LabelTemplateEditorData | null {
  try {
    const data = JSON.parse(text) as unknown;
    return isEditorData(data) ? normalizeEditorData(data) : null;
  } catch {
    return null;
  }
}
