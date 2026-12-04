import type { ImageAnnotationResult } from "./types";

/** 目前只开放对象名称必填校验，不展示尚未实现的规则或模拟错误。 */
export const IMAGE_VALIDATION_TYPES = ["required"] as const;
export type ImageValidationType = (typeof IMAGE_VALIDATION_TYPES)[number];
export interface ImageValidationIssue {
  id: string;
  resultId: string;
  objectName: string;
  type: ImageValidationType;
  fieldName?: string;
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
