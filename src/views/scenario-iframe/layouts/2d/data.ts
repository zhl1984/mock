import dayjs from "dayjs";

import type {
  DynamicFormField,
  DynamicFormFieldType,
} from "@/dynamic-form/types";
import type {
  ScenarioIframeJson,
  ScenarioIframeGlobalLabelAttribute,
  ScenarioIframeLabelAttribute,
  ScenarioIframeLabelConfig,
  ScenarioIframeQualityRecord,
  ScenarioIframeQualityReviewRecords,
} from "@/views/scenario-iframe/api";

import { formatDateTime } from "@/utils/format";
import type {
  QualityHistoryItem,
  QualityHistoryRecord,
} from "../../templates/qualityComment";
import type {
  ScenarioLabelPanelLabel,
  ScenarioLabelPanelObject,
} from "../../type";

/** 全局标签在公共面板中共用一个固定分组，负数避免与后端标签 ID 冲突。 */
export const TWO_D_GLOBAL_LABEL_GROUP_ID = -1;
const CURRENT_REVIEW_GROUP_KEY = "current";

/** 将 JSON 对象收窄为可安全读取的键值结构。 */
function toJsonObject(
  value: ScenarioIframeJson | undefined,
): Record<string, ScenarioIframeJson> | undefined {
  if (!value || Array.isArray(value) || typeof value !== "object") return;
  return value;
}

/** 将后端属性值类型映射为控件类型，枚举多选必须保留数组编辑语义。 */
function toFieldType(
  value: ScenarioIframeJson | undefined,
  multiple: ScenarioIframeJson | undefined,
): DynamicFormFieldType {
  switch (value) {
    case "NUMBER":
      return "NUMBER";
    case "BOOLEAN":
      return "BOOLEAN";
    case "ENUM":
      // 仅显式开启多选时使用复选框，兼容缺省配置的单选行为。
      return multiple === true ? "MULTI_SELECTION" : "DROPDOWN";
    case "DATE":
      return "DATE";
    default:
      return "TEXT";
  }
}

/** 将后端枚举约束转换为动态表单选项，过滤缺少 value 的异常条目。 */
function toFieldOptions(
  value: ScenarioIframeJson | undefined,
): DynamicFormField["options"] {
  if (!Array.isArray(value)) return;
  return value.flatMap((item) => {
    const option = toJsonObject(item);
    if (!option || option.value === undefined) return [];
    const label = option.label;
    return [
      {
        value: option.value,
        label:
          typeof label === "string" || typeof label === "number"
            ? String(label)
            : String(option.value),
      },
    ];
  });
}

/** 将真实标签属性配置转换为公共属性面板使用的 schema。 */
export function toDynamicFormSchema(
  attributes: ScenarioIframeLabelAttribute[],
): DynamicFormField[] {
  const safeAttributes = Array.isArray(attributes) ? attributes : [];
  // 未配置顺序的属性按 0 处理，同序保留接口原始顺序。
  return [...safeAttributes]
    .sort((left, right) => (left.sortOrder ?? 0) - (right.sortOrder ?? 0))
    .map((attribute) => {
      const config = toJsonObject(attribute.config);
      const constraint = toJsonObject(config?.constraint);
      return {
        id: String(attribute.attributeId),
        type: toFieldType(config?.valueType, config?.multiple),
        name: attribute.attributeName,
        label: attribute.attributeName,
        required: config?.required === true,
        readOnly: config?.readOnly === true,
        options: toFieldOptions(constraint?.options),
        minValue:
          typeof constraint?.min === "number" ? constraint.min : undefined,
        maxValue:
          typeof constraint?.max === "number" ? constraint.max : undefined,
        description: attribute.attributeDescription ?? undefined,
        value: config?.defaultValue,
      };
    });
}

/** 将标签配置转换为普通分组与底部固定的全局标签分组。 */
export function toLabelPanelLabels(
  config: ScenarioIframeLabelConfig,
  globalGroupName: string,
): ScenarioLabelPanelLabel[] {
  const regularLabels = Array.isArray(config.labels)
    ? config.labels.filter((label) => label.labelType === "NORMAL")
    : [];
  const globalLabels = Array.isArray(
    config.labels.filter((label) => label.labelType === "GLOBAL"),
  )
    ? config.labels.filter((label) => label.labelType === "GLOBAL")
    : [];
  const labels = regularLabels.map((label) => ({
    id: label.labelId,
    label: label.labelName,
  }));
  // 没有全局标签时不创建空固定分组。
  if (!globalLabels.length) return labels;
  return [
    ...labels,
    { id: TWO_D_GLOBAL_LABEL_GROUP_ID, label: globalGroupName, pinned: true },
  ];
}

/** 将标签属性配置按标签 ID 建立索引，供宿主同步的画布对象补充表单 schema。 */
export function toLabelSchemas(
  config: ScenarioIframeLabelConfig,
): Record<number, DynamicFormField[]> {
  const regularLabels = Array.isArray(config.labels) ? config.labels : [];
  return Object.fromEntries(
    regularLabels.map((label) => [
      label.labelId,
      toDynamicFormSchema(label.attributes),
    ]),
  );
}

/** 将全局标签配置转换为底部固定条目，不伪造画布标注关联或历史属性值。 */
export function toGlobalLabelPanelObjects(
  config: ScenarioIframeLabelConfig,
  savedAttributes: ScenarioIframeGlobalLabelAttribute[] = [],
): ScenarioLabelPanelObject[] {
  const globalLabels = Array.isArray(
    config.labels.filter((label) => label.labelType === "GLOBAL"),
  )
    ? config.labels.filter((label) => label.labelType === "GLOBAL")
    : [];
  const attributesByLabelId = new Map(
    savedAttributes.map((item) => [item.labelId, item]),
  );
  return globalLabels.map((label) => {
    const saved = attributesByLabelId.get(label.labelId);
    return {
      id: `global-${label.labelId}`,
      ...(saved?.id != null ? { backendId: saved.id } : {}),
      businessLabelId: label.labelId,
      label: label.labelName,
      annotations: [],
      form: toJsonObject(saved?.labelAttributes) ?? {},
      labelKey: TWO_D_GLOBAL_LABEL_GROUP_ID,
      schema: toDynamicFormSchema(label.attributes),
      visible: true,
    };
  });
}

/**
 * 将后端扁平质检问题转换为公共历史模板使用的展示数据。
 * 展示字段按 2D 审核批注 UI 稿生成为对象名称或“样本”，模板不再推导这些文案。
 */
export function toQualityHistoryItems(
  records: ScenarioIframeQualityRecord[],
  translate: (key: string) => string,
): QualityHistoryItem[] {
  return records.map((record) => {
    const objectId = record.trackId ?? record.annotationObjectId;
    const hasObjectTarget =
      objectId !== null || Boolean(record.annotationObjectName);
    const target: QualityHistoryRecord["target"] = hasObjectTarget
      ? {
          scope: "OBJECT",
          objectId: objectId ?? record.id,
          objectName:
            record.annotationObjectName || String(objectId ?? record.id),
          annotationIds:
            record.annotationObjectId === null
              ? []
              : [record.annotationObjectId],
        }
      : {
          scope: "SAMPLE",
          itemId: record.itemName || String(record.itemId),
        };
    const historyRecord: QualityHistoryRecord = {
      qcId: String(record.id),
      createdAt: record.createdAt,
      reviewerName: record.createdByName ?? "",
      target,
      annotationId: String(record.annotationObjectId ?? record.trackId ?? ""),
      content: record.description,
      severity: record.issueLevel,
    };
    return {
      record: historyRecord,
      createdAtDisplay: formatDateTime(record.createdAt),
      targetDisplay:
        target.scope === "OBJECT"
          ? target.objectName
          : translate("scenarioQuality.sampleTarget"),
      severityDisplay: translate(
        record.issueLevel === "MUST_FIX"
          ? "scenarioQuality.mustFix"
          : record.issueLevel === "SUGGESTION"
            ? "scenarioQuality.suggestion"
            : "scenarioQuality.validation.severity",
      ),
      severityColor: record.issueLevel === "MUST_FIX" ? "red" : "gold",
      // 扁平质检记录未返回对象存续状态，2D 暂不标记对象已删除。
      objectDeleted: false,
      // 扁平列表仅有审核人，缺失时用问题 ID 避免误合并。
      groupKey: record.createdByName?.trim() || `unknown-${record.id}`,
    };
  });
}

/** 为正在审核及归档卡片生成批次时间和审核人，保留原问题 ID 用于定位。 */
export function toQualityReviewHistoryItems(
  records: ScenarioIframeQualityReviewRecords,
  translate: (key: string) => string,
): QualityHistoryItem[] {
  const currentReview = records.current;
  const currentIssues = currentReview?.issues ?? [];
  let latestIssueTime = -Infinity;
  for (const issue of currentIssues) {
    // 正在审核没有归档时间，使用同批最新创建时间；无效日期不参与比较。
    const createdAt = dayjs(issue.createdAt ?? null).valueOf();
    if (createdAt > latestIssueTime) latestIssueTime = createdAt;
  }
  const currentTimeDisplay = formatDateTime(
    Number.isFinite(latestIssueTime) ? latestIssueTime : null,
  );
  const current = toQualityHistoryItems(currentIssues, translate).map(
    (item) => ({
      ...item,
      record: {
        ...item.record,
        reviewerName: currentReview?.reviewerName || item.record.reviewerName,
      },
      groupKey: CURRENT_REVIEW_GROUP_KEY,
      groupTimeDisplay: currentTimeDisplay,
    }),
  );
  const history = records.history.list.flatMap((group) => {
    // 归档时间属于批次，搜索只留下部分意见时仍显示原时间。
    const groupTimeDisplay = formatDateTime(group.recordTime);
    return toQualityHistoryItems(group.issues, translate).map((item) => ({
      ...item,
      record: { ...item.record, reviewerName: group.reviewerName },
      // 同一审核人的不同审核批次保持独立，问题 ID 仍用于对象定位。
      groupKey: String(group.id),
      groupTimeDisplay,
    }));
  });
  return [...current, ...history];
}
