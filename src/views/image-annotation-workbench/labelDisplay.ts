import type { ImageAnnotationResult } from "./types";

export type LabelDisplayField =
  | "label"
  | "labelName"
  | "trackId"
  | "occlusion"
  | "licensePlate"
  | "openDoors"
  | "wearsMask"
  | "wearsHelmet";
export type LabelDisplaySelection = Record<string, LabelDisplayField[]>;
export const DEFAULT_LABEL_DISPLAY_FIELDS: LabelDisplayField[] = [
  "label",
  "labelName",
];
// 可配置的通用字段与默认勾选分开，默认只显示对象名称。
export const DEFAULT_COMMON_LABEL_FIELDS: LabelDisplayField[] = ["labelName"];
export const COMMON_LABEL_FIELDS: LabelDisplayField[] = [
  ...DEFAULT_LABEL_DISPLAY_FIELDS,
  "trackId",
];

/** 与当前对象属性表单的标签条件对应，不展示其他类别的自定义属性。 */
export function getLabelDisplayFields(label: string): LabelDisplayField[] {
  const fields: LabelDisplayField[] = ["label", "labelName", "occlusion"];
  if (label === "小轿车") fields.push("licensePlate", "openDoors");
  if (label === "行人") fields.push("wearsMask");
  if (label === "摩托车") fields.push("wearsHelmet");
  return fields;
}

/** 独立复制所有类别，确保弹窗取消或跨类别修改不会提前污染已确认配置。 */
export function cloneLabelDisplaySelection(
  selection: LabelDisplaySelection = {},
): LabelDisplaySelection {
  return Object.fromEntries(
    Object.entries(selection).map(([label, fields]) => [label, [...fields]]),
  );
}

/** 按字段顺序生成独立标签，保留字段身份，不按文本分隔以免拆开车牌中的连字符。 */
export function getLabelDisplayItems(
  result: ImageAnnotationResult,
  selection: LabelDisplaySelection | undefined,
  fieldName: (field: LabelDisplayField) => string,
  showAttributeNames = true,
  commonFields: LabelDisplayField[] = DEFAULT_LABEL_DISPLAY_FIELDS,
  showTrackId = false,
): Array<{ field: LabelDisplayField; text: string }> {
  const selected = selection?.[result.label] ?? DEFAULT_LABEL_DISPLAY_FIELDS;
  const fields = getLabelDisplayFields(result.label);
  if (showTrackId && !result.isGlobalTag) fields.splice(2, 0, "trackId");
  return (
    fields
      // 通用配置管理对象类型、名称和已有跨帧 ID。
      .filter((field) =>
        COMMON_LABEL_FIELDS.includes(field)
          ? commonFields.includes(field)
          : selected.includes(field),
      )
      .map((field) => {
        // 对象名保留既有回退规则，通用字段和类别属性统一应用名称开关。
        const value =
          field === "labelName"
            ? (result.labelName ?? `${result.label}${result.order}`)
            : field === "trackId"
              ? result.id
              : result[field];
        const text = Array.isArray(value) ? value.join("、") : value;
        const displayValue = text?.trim() || "-";
        // 通用开关仅隐藏属性名和冒号，保留空值及多选内容。
        const textValue = showAttributeNames
          ? `${fieldName(field)}：${displayValue}`
          : displayValue;
        return { field, text: textValue };
      })
  );
}

/** 共享画布及纯文字调用保留原有连字符格式，字段内容统一由同一规则生成。 */
export function formatLabelDisplay(
  ...args: Parameters<typeof getLabelDisplayItems>
): string {
  return getLabelDisplayItems(...args)
    .map((item) => item.text)
    .join("-");
}
