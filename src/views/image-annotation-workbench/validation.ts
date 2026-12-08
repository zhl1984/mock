import type { AnnotationChoiceFields, ImageAnnotationResult } from "./types";

/** 名称与项目配置的必填属性共用异常类型。 */
export const IMAGE_VALIDATION_TYPES = ["required"] as const;
export type ImageValidationType = (typeof IMAGE_VALIDATION_TYPES)[number];
export interface ImageValidationIssue {
  id: string;
  resultId: string;
  objectName: string;
  type: ImageValidationType;
  fieldName?: string;
}

/** 标签类型和系统生成的对象 ID 在所有帧中均不能为空。 */
export function validateAnnotationIdentity(
  results: readonly Pick<
    ImageAnnotationResult,
    "id" | "label" | "labelName" | "order" | "isGlobalTag"
  >[],
): ImageValidationIssue[] {
  const issues = new Map<string, ImageValidationIssue>();
  for (const result of results) {
    const fields = [
      ...(!result.isGlobalTag && !result.label?.trim() ? ["标签类型"] : []),
      ...(!result.isGlobalTag && !result.id?.trim() ? ["追踪ID"] : []),
    ];
    for (const fieldName of fields) {
      const id = `required-identity:${result.id}:${result.order}:${fieldName}`;
      issues.set(id, {
        id,
        resultId: result.id,
        objectName:
          result.labelName?.trim() ||
          `${result.label || "对象"}${result.order}`,
        type: "required",
        fieldName,
      });
    }
  }
  return [...issues.values()];
}

/** 每个对象的每个缺失字段只展示一条异常。 */
export function validateAnnotationChoiceFields(
  results: ImageAnnotationResult[],
  fields: AnnotationChoiceFields,
): ImageValidationIssue[] {
  const issues = new Map<string, ImageValidationIssue>();
  for (const result of results) {
    const definitions = fields[result.label] ?? [];
    const sections = [
      {
        fields: result.subLines
          ? definitions.filter((field) => field.scope !== "subLine")
          : definitions,
        values: result.choiceAttributes,
        prefix: "",
      },
      ...(result.subLines?.map((segment, index) => ({
        fields: definitions.filter((field) => field.scope === "subLine"),
        values: segment.choiceAttributes,
        prefix: `子线${index + 1} `,
      })) ?? []),
    ];
    for (const { fields, values, prefix } of sections) {
      for (const field of fields) {
        const value = values?.[field.key];
        const valid = field.multiple
          ? Array.isArray(value) &&
            value.length > 0 &&
            value.every((option) => field.options.includes(option))
          : typeof value === "string" && field.options.includes(value);
        if (valid) continue;
        const id = `required-choice:${result.id}:${prefix}${field.key}`;
        issues.set(id, {
          id,
          resultId: result.id,
          objectName:
            annotationObjectName(result) || defaultAnnotationObjectName(result),
          type: "required",
          fieldName: prefix + field.label,
        });
      }
    }
  }
  return [...issues.values()];
}

/** 旧对象未写名称时保留既有默认名；显式空字符串不得回退，才能保存待修复草稿。 */
export function annotationObjectName(result: ImageAnnotationResult): string {
  return result.labelName ?? defaultAnnotationObjectName(result);
}

/** 空名称的异常卡片仍以标签及序号定位对象，全局标签不附加序号。 */
export function defaultAnnotationObjectName(
  result: ImageAnnotationResult,
): string {
  return result.isGlobalTag ? result.label : `${result.label}${result.order}`;
}

/** 表单红框和提交拦截共享空白判断，不修改用户的输入。 */
export function isAnnotationObjectNameMissing(
  result: ImageAnnotationResult,
): boolean {
  return !annotationObjectName(result).trim();
}

/** 校验全样本对象，隐藏对象同样检查，同一对象跨帧只产生一条异常。 */
export function validateAnnotationObjectNames(
  results: ImageAnnotationResult[],
): ImageValidationIssue[] {
  const issues = new Map<string, ImageValidationIssue>();
  for (const result of results) {
    if (!isAnnotationObjectNameMissing(result)) continue;
    issues.set(result.id, {
      id: `required-object-name:${result.id}`,
      resultId: result.id,
      objectName: defaultAnnotationObjectName(result),
      type: "required",
    });
  }
  return [...issues.values()];
}
