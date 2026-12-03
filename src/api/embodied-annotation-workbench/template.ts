import { readMockStorage } from "@/api/mock-storage";
import { getCreatedProjectDesignDetail } from "@/api/project-design";
import { EMBODIED_OPEN_PROJECT_CODE } from "@/api/project-design-seed";
import { i18n } from "@/locales";
import { getAttributeDefaults } from "./template-values";
import type {
  EpisodeSnapshot,
  WorkbenchContext,
  WorkbenchLabel,
  WorkbenchTemplate,
} from "./types";

/** 开放模式下工作台标配「手部 / 末端执行器」矩形工具 ID。 */
export const OPEN_EFFECTOR_LABEL_ID = "std-effector";
/** 开放模式下工作台标配「交互物体」矩形工具 ID。 */
export const OPEN_OBJECT_LABEL_ID = "std-object";

function buildStandardObjectLabel(
  id: string,
  displayName: string,
  exportName: string,
  color: string,
): WorkbenchLabel {
  return {
    id,
    scope: "object",
    displayName,
    exportName,
    color,
    tool: "rectangle",
    attributes: [],
    keypointAttributes: [],
    constraintMode: "standard",
    constraints: {
      length: ["", ""],
      width: ["", ""],
      area: ["", ""],
      points: ["", ""],
    },
  };
}

/** 构造去模板化具身项目使用的内置标配模板（含手/物 2D 框工具，不绑定闭合动作类别）。 */
export function buildOpenVocabularyTemplate(): WorkbenchTemplate {
  return {
    editorKind: "embodied",
    embodiedMode: "open-vocabulary",
    name: "具身开放词表与标配手/物框",
    labels: [
      buildStandardObjectLabel(
        OPEN_EFFECTOR_LABEL_ID,
        "手部 / 末端执行器",
        "effector",
        "#52C41A",
      ),
      buildStandardObjectLabel(
        OPEN_OBJECT_LABEL_ID,
        "交互物体",
        "interactive_object",
        "#1677FF",
      ),
    ],
    globalLabels: [],
    modelMatchingEnabled: false,
    modelLabelMatches: [],
  };
}

export type {
  AttributeValue,
  AttributeValues,
  WorkbenchAttribute,
  WorkbenchLabel,
  WorkbenchTemplate,
} from "./types";

/** 嵌套结构必须可安全读取，损坏模板不能回退到内嵌候选。 */
function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * 检查六种编辑器属性的完整结构，避免属性控件读取损坏的 children。
 * 默认值与范围只接受已有协议类型；必填与只读均保留原配置。
 */
function attribute(value: unknown): boolean {
  if (!record(value)) return false;
  return (
    ["id", "displayName", "exportName", "unit"].every(
      (key) => typeof value[key] === "string",
    ) &&
    ["number", "text", "date", "boolean", "enum", "json"].includes(
      String(value.type),
    ) &&
    ["readonly", "required", "optionsMultiple"].every(
      (key) => typeof value[key] === "boolean",
    ) &&
    (value.defaultValue === undefined ||
      ["string", "boolean"].includes(typeof value.defaultValue) ||
      (typeof value.defaultValue === "number" &&
        Number.isFinite(value.defaultValue))) &&
    ["min", "max"].every(
      (key) =>
        value[key] === undefined ||
        (typeof value[key] === "number" && Number.isFinite(value[key])),
    ) &&
    Array.isArray(value.children) &&
    value.children.every(
      (option) =>
        record(option) &&
        ["id", "displayName", "exportName", "value", "description"].every(
          (key) => typeof option[key] === "string",
        ) &&
        typeof option.isDefault === "boolean",
    )
  );
}

/**
 * 检查完整标签及约束，包括非矩形工具和整段标签。
 * 工作台只消费配置，不能在读取时删掉不提供绘制入口的标签。
 */
function label(value: unknown): boolean {
  if (!record(value) || !record(value.constraints)) return false;
  const constraints = value.constraints;
  return (
    ["id", "displayName", "exportName", "color"].every(
      (key) => typeof value[key] === "string",
    ) &&
    (value.scope === undefined ||
      value.scope === "segment" ||
      value.scope === "object") &&
    (value.tool === undefined || typeof value.tool === "string") &&
    (value.exampleImageName === undefined ||
      typeof value.exampleImageName === "string") &&
    ["standard", "range"].includes(String(value.constraintMode)) &&
    ["length", "width", "area", "points"].every(
      (key) =>
        Array.isArray(constraints[key]) &&
        constraints[key].length === 2 &&
        constraints[key].every((part) => typeof part === "string"),
    ) &&
    Array.isArray(value.attributes) &&
    value.attributes.every(attribute) &&
    Array.isArray(value.keypointAttributes) &&
    value.keypointAttributes.every(attribute)
  );
}

/**
 * 校验保存模板及模型映射，防止部分损坏配置被当成空模板。
 * 空标签和空属性均是用户有效保存结果，不能恢复成示例候选。
 */
function isTemplate(value: unknown): value is WorkbenchTemplate {
  return (
    record(value) &&
    (value.editorKind === undefined || value.editorKind === "embodied") &&
    typeof value.name === "string" &&
    Array.isArray(value.labels) &&
    value.labels.every(label) &&
    Array.isArray(value.globalLabels) &&
    value.globalLabels.every(label) &&
    typeof value.modelMatchingEnabled === "boolean" &&
    Array.isArray(value.modelLabelMatches) &&
    value.modelLabelMatches.every(
      (match) =>
        record(match) &&
        typeof match.labelId === "string" &&
        (match.modelLabel === undefined ||
          typeof match.modelLabel === "string"),
    )
  );
}

/**
 * 根据工作台项目归属读取绑定模板，返回现有编辑器的完整保存结构。
 * 仅通过 API 和 mock-storage 读取；缺失绑定、缺失文件或损坏数据直接报错，不写回用户数据。
 */
export async function loadEmbodiedTemplate(
  context: WorkbenchContext,
): Promise<WorkbenchTemplate> {
  const project = await getCreatedProjectDesignDetail(context.projectId);
  if (
    project?.embodiedMode === "open-vocabulary" ||
    context.projectId === EMBODIED_OPEN_PROJECT_CODE
  ) {
    return buildOpenVocabularyTemplate();
  }
  const templateId = project?.labelTemplate?.id;
  if (!templateId)
    throw new Error(
      i18n.global.t("embodiedWorkbench.nextUi.template.notBound"),
    );
  // 名称可随时修改；按已绑定ID读取完整配置，不扫描或猜测同名模板。
  const template = await readMockStorage(
    `label-template-editor:${templateId}`,
    record,
  );
  if (!template)
    throw new Error(i18n.global.t("embodiedWorkbench.nextUi.template.missing"));
  if (!isTemplate(template))
    throw new Error(i18n.global.t("embodiedWorkbench.nextUi.template.invalid"));
  return structuredClone(template);
}

/** 模板动作由稳定作用域筛选，不能把画面对象作为动作候选。 */
export function getSegmentLabels(template: WorkbenchTemplate) {
  return template.labels.filter((item) => item.scope === "segment");
}
/** 明确的0008旧样例字段迁移，仅迁移确切属性ID及合法选项，不用于常规字段映射。 */
function migrateActionAnswers(
  action: EpisodeSnapshot["episode"]["actions"][number],
  label: WorkbenchTemplate["labels"][number],
) {
  const values = getAttributeDefaults(label);
  const actors: Record<string, string> = {
    左手: "left",
    右手: "right",
    双手: "both",
    机械臂: "arm",
    未知: "unknown",
  };
  const results: Record<string, Record<string, string>> = {
    "action-locate": {
      成功: "located",
      失败: "not-located",
      无法判断: "unknown",
    },
    "action-grasp": { 成功: "success", 失败: "failure", 无法判断: "unknown" },
    "action-lift": { 成功: "lifted", 失败: "not-lifted", 无法判断: "unknown" },
    "action-move": {
      成功: "arrived",
      进行中: "moving",
      中断: "interrupted",
      无法判断: "unknown",
    },
    "action-align": {
      成功: "aligned",
      失败: "not-aligned",
      无法判断: "unknown",
    },
    "action-hang": { 成功: "hung", 失败: "incomplete", 无法判断: "unknown" },
  };
  for (const attribute of label.attributes) {
    const candidate =
      attribute.id === `${label.id}-actor`
        ? actors[action.actor]
        : attribute.id === `${label.id}-result`
          ? results[label.id]?.[action.result]
          : attribute.id === `${label.id}-description`
            ? action.description
            : undefined;
    if (
      candidate !== undefined &&
      (attribute.type === "text" ||
        attribute.children.some((item) => item.value === candidate))
    )
      values[attribute.id] = candidate;
  }
  return values;
}

/** 唯一明确的历史类别别名，只有当前模板确实配置对应显示名时才生效。 */
const legacyCategoryNames: Record<string, string> = { 包装商品: "商品" };

/**
 * 在加载副本上解析标签并补充已配置默认值，不触发存储写入。
 * 用户答案优先，未知标签身份保留供校验提示，不重新猜测类别。
 * 对象框、历史字段、提交状态和保存时间均随原快照保留。
 */
export function normalizeEpisodeTemplate(
  snapshot: EpisodeSnapshot,
  template: WorkbenchTemplate,
): EpisodeSnapshot {
  const normalized = structuredClone(snapshot);
  if (template.embodiedMode === "open-vocabulary") {
    normalized.episode.embodiedMode = "open-vocabulary";
    // 开放模式沿用标配手/物框类别，不再依赖闭合段级动作标签迁移。
    normalized.episode.targets = normalized.episode.targets.map((target) => {
      const labelId =
        target.labelId === OPEN_EFFECTOR_LABEL_ID ||
        target.labelId === OPEN_OBJECT_LABEL_ID
          ? target.labelId
          : target.roleKind === "effector"
            ? OPEN_EFFECTOR_LABEL_ID
            : OPEN_OBJECT_LABEL_ID;
      const roleKind =
        labelId === OPEN_EFFECTOR_LABEL_ID ? "effector" : "object";
      return {
        ...target,
        labelId,
        roleKind,
        category: roleKind === "effector" ? "手部 / 末端执行器" : "交互物体",
      };
    });
    return normalized;
  }
  if (template.editorKind === "embodied") {
    const labels = getSegmentLabels(template);
    normalized.episode.actions = normalized.episode.actions.map((action) => {
      const matches =
        action.labelId === undefined
          ? labels.filter((item) => item.displayName === action.label)
          : labels.filter((item) => item.id === action.labelId);
      if (matches.length !== 1) return action;
      const label = matches[0]!;
      const initial =
        action.labelId === undefined
          ? migrateActionAnswers(action, label)
          : getAttributeDefaults(label);
      return {
        ...action,
        labelId: label.id,
        label: label.displayName,
        attributes: { ...initial, ...action.attributes },
      };
    });
  }

  normalized.episode.targets = normalized.episode.targets.map((target) => {
    const category = legacyCategoryNames[target.category] ?? target.category;
    const label =
      target.labelId === undefined
        ? template.labels.find((item) => item.displayName === category)
        : template.labels.find((item) => item.id === target.labelId);
    if (!label) return target;
    const defaults = getAttributeDefaults(label);
    const attributes = { ...defaults, ...target.attributes };
    return {
      ...target,
      labelId: label.id,
      category: label.displayName,
      ...(target.attributes !== undefined || Object.keys(defaults).length
        ? { attributes }
        : {}),
    };
  });
  // 全局默认答案仅放入整段作用域；没有配置默认值的标签不凭空创建属性。
  for (const label of template.globalLabels) {
    const defaults = getAttributeDefaults(label);
    if (!Object.keys(defaults).length) continue;
    normalized.episode.globalAttributes = {
      ...normalized.episode.globalAttributes,
      [label.id]: {
        ...defaults,
        ...normalized.episode.globalAttributes?.[label.id],
      },
    };
  }
  return normalized;
}
