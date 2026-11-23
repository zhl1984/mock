import type { ScenarioIframeLabel } from "@/views/scenario-iframe/api";
import type { ScenarioCollectError } from "@/views/scenario-iframe/type";
import { validateSchemaValues } from "@/views/scenario-iframe/templates/propertyForm";
import { toDynamicFormSchema } from "@/views/scenario-iframe/layouts/2d/data";
import { trackKey } from "./relations";
import { i18n } from "@/locales";
import type { ObjectRecord } from "./types";

/**
 * 所有表单共用无默认值 schema，切换标签后必须真正清空属性。
 * _meta 是系统保留字段，不允许动态配置将其变成用户可写属性。
 */
export function objectSchema(label: ScenarioIframeLabel | undefined) {
  return toDynamicFormSchema(label?.attributes ?? [])
    .filter((field) => field.id !== "_meta")
    .map((field) => ({ ...field, value: undefined }));
}
/** 场景负责生成名称；校验范围覆盖当前样本全部对象。 */
export function nameIssue(
  items: ObjectRecord[],
  key: string,
  name: string,
): "required" | "duplicate" | null {
  const value = name.trim();
  if (!value) return "required";
  return items.some((item) => item.key !== key && item.name.trim() === value)
    ? "duplicate"
    : null;
}
/** 时间读取 frontObject.time，帧号由对象或初始化分组显式提供。 */
export function validMeta(item: ObjectRecord) {
  return (
    typeof item.meta.time === "number" &&
    Number.isFinite(item.meta.time) &&
    item.meta.time >= 0 &&
    typeof item.meta.frameId === "number" &&
    Number.isSafeInteger(item.meta.frameId) &&
    item.meta.frameId >= 0
  );
}
/**
 * 完整提交覆盖不可见对象，避免只验证当前片段而遗漏其他帧的草稿。
 * 错误保留对象与字段身份，由收集器返回给场景，不只弹出笼统提示。
 */
export function validateObjects(
  items: ObjectRecord[],
  labels: ScenarioIframeLabel[],
  text: (key: string) => string,
): ScenarioCollectError[] {
  const errors: ScenarioCollectError[] = [];
  for (const item of items) {
    const issue = nameIssue(items, item.key, item.name);
    if (issue)
      errors.push({ field: `${item.key}.name`, message: text(`${issue}Name`) });
    const label = labels.find((entry) => entry.labelId === item.labelId);
    if (!label)
      errors.push({
        field: `${item.key}.labelId`,
        message: text("requiredLabel"),
      });
    if (!validMeta(item))
      errors.push({
        field: `${item.key}.frameId`,
        message: text("invalidMeta"),
      });
    if (
      item.trackId !== null &&
      items.some(
        (other) =>
          other.key !== item.key &&
          other.meta.frameIndex === item.meta.frameIndex &&
          trackKey(other) === trackKey(item),
      )
    )
      errors.push({
        field: `${item.key}.trackId`,
        message: text("trackConflict"),
      });
    // 只有有效标签才能解释动态属性，非法标签由上方单独给出错误。
    if (label)
      errors.push(
        ...validateSchemaValues(objectSchema(label), item.values).map(
          (error) => ({ ...error, field: `${item.key}.${error.field}` }),
        ),
      );
  }
  // 收集结果可能包含隐藏对象，提示附带名称或稳定身份，方便定位。
  return errors.map((error) => {
    const item = items.find((entry) =>
      error.field?.startsWith(`${entry.key}.`),
    );
    return {
      ...error,
      message: i18n.global.t("annotationObjects.validationContext", {
        name: item?.name || item?.key || "",
        message: error.message,
      }),
    };
  });
}
