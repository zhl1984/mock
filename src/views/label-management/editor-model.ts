import {
  isEditorData,
  readSavedLabelEditor,
  writeSavedLabelEditor,
} from "./editor-storage";
import { getLabelTemplateMock } from "./mock-data";
import { MODEL_OUTPUT_LABELS_MOCK } from "@/api/label-template-editor";
import {
  normalizeAttributeMatches,
  reconcileModelMatches,
  type LabelAttributeMatch,
} from "./model-mappings";

import type {
  LabelEditorAttribute,
  LabelAttributeType,
} from "@/components/AttributeEditor/types";
export type {
  LabelAttributeType,
  LabelEditorAttributeOption,
  LabelEditorAttribute,
} from "@/components/AttributeEditor/types";
export type ConstraintMode = "standard" | "range";

export type LabelEditorItem = {
  /** 具身模板显式区分片段动作与画面对象，不借用绘图工具表达作用域。 */
  scope?: "segment" | "object";
  id: string;
  displayName: string;
  exportName: string;
  color: string;
  tool?: string;
  keypointsEnabled?: boolean;
  derivation?: {
    sourceLabelIds: string[];
    singleSideDistance: number;
  };
  /** 骨骼点模板配置；旧标签缺失时保持兼容，不自动写入空配置。 */
  skeleton?: import("./skeleton-model").SkeletonConfig;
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
  /** 可选以兼容仅配置标签关系的历史模板。 */
  attributeMatches?: LabelAttributeMatch[];
};

/** 模型输出标签选项适配层；后续可替换为模型服务接口返回值。 */
export const MODEL_OUTPUT_LABEL_OPTIONS = MODEL_OUTPUT_LABELS_MOCK.map(
  ({ value, label }) => ({ value, label }),
);

export type LabelTemplateEditorData = {
  /** 自定义标签的规则绑定，旧快照缺失时全部关闭。 */
  labelRuleBindings?: import("./rule-bindings").LabelRuleBinding[];
  /** 仅具身配置使用专属内容，旧版2D快照保持兼容。 */
  editorKind?: "embodied";
  name: string;
  labels: LabelEditorItem[];
  derivedLabels?: LabelEditorItem[];
  globalLabels: LabelEditorItem[];
  modelMatchingEnabled: boolean;
  modelLabelMatches: LabelModelMatch[];
};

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
    // 仅新建样例提供默认属性；持久化的空列表不再自动补齐。
    attributes: [createDefaultLabelAttribute(`${id}-default-attribute`)],
    keypointAttributes: [],
    constraintMode: "range",
    constraints: emptyConstraints(),
  };
}

function vehicleEditor(): LabelTemplateEditorData {
  return {
    name: "机动车标签模板",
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

/** 首次编辑按选中类型初始化布局，具身模板保持三个独立标注作用域。 */
async function blankEditor(
  templateId: string,
): Promise<LabelTemplateEditorData> {
  const template = await getLabelTemplateMock(templateId);
  return {
    ...(template?.dataType === "embodied-ai"
      ? { editorKind: "embodied" as const }
      : {}),
    name: template?.name ?? "标签模板",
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

/** 创建默认文本属性，供初始样例与编辑器新增共用。 */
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

/** 迁移旧草稿字段，保留用户主动清空的属性列表及已有属性内容。 */
function normalizeEditorData(
  data: LabelTemplateEditorData,
): LabelTemplateEditorData {
  const cloned = cloneEditorData(data);
  [
    ...cloned.labels,
    ...cloned.globalLabels,
    ...(cloned.derivedLabels ?? []),
  ].forEach((item) => {
    item.constraints.points ??= ["", ""];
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
          ...(match.attributeMatches === undefined
            ? {}
            : {
                attributeMatches: normalizeAttributeMatches(
                  match.attributeMatches,
                ),
              }),
        }))
    : [];
  cloned.modelLabelMatches = reconcileModelMatches(
    cloned.labels,
    cloned.modelLabelMatches,
  );
  return cloned;
}

/** 读取已保存的完整编辑数据；只在无记录时建立默认草稿。 */
export async function getLabelTemplateEditorData(
  templateId: string,
): Promise<LabelTemplateEditorData> {
  const saved = await readSavedLabelEditor(templateId);
  return normalizeEditorData(
    saved ??
      (templateId === "0001" ? vehicleEditor() : await blankEditor(templateId)),
  );
}

/** 显式保存完整编辑数据，写入失败时由调用方保留草稿并提示。 */
export async function saveLabelTemplateEditorData(
  templateId: string,
  data: LabelTemplateEditorData,
): Promise<void> {
  // 保存边界转为JSON快照，发布态同样可被structuredClone读取。
  await writeSavedLabelEditor(templateId, cloneEditorData(data));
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
