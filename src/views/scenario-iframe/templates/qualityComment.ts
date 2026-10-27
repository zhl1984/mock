import { validateQualityCommentContent } from "@/quality-comment/validation";

/** 目标由布局在打开弹窗时固定，模板不从当前选择推导评论对象。 */
export type QualityTarget =
  | { scope: "SAMPLE"; itemId: string }
  | {
      scope: "OBJECT";
      objectId: string | number;
      objectName: string;
      labelId: string | number;
      labelName: string;
      annotationIds: Array<string | number>;
    };

/** 正文和性质是模板可编辑的全部业务字段。 */
export interface QualityFormData {
  content: string;
  severity: "MUST_FIX" | "SUGGESTION";
}

/** 历史只展示布局提供的真实记录，annotationId 专用于已有定位链路。 */
export interface QualityHistoryRecord extends QualityFormData {
  qcId: string;
  createdAt: string;
  reviewerName: string;
  target: QualityTarget;
  annotationId: string;
  objectExists?: boolean;
}

/** 复用旧正文规则，并限制性质枚举；返回文案键供模板和收集器统一翻译。 */
export function validateQualityForm(form: QualityFormData): string {
  const contentError = validateQualityCommentContent(form.content);
  if (contentError) return `scenarioQuality.validation.${contentError.code}`;
  // 不让异常性质被展示成建议修改或进入收集结果。
  if (form.severity !== "MUST_FIX" && form.severity !== "SUGGESTION") {
    return "scenarioQuality.validation.severity";
  }
  return "";
}

/** 表单与历史共用目标快照展示；保留对象 ID，避免同名对象难以区分。 */
export function getQualityTargetDisplay(target: QualityTarget): string {
  if (target.scope === "SAMPLE") return target.itemId;
  return `${target.labelName} / ${target.objectName} (${target.objectId})`;
}
