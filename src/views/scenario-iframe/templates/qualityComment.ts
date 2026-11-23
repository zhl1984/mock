import { validateQualityCommentContent } from "@/quality-comment/validation";

/** 目标由布局在打开弹窗时固定，模板不从当前选择推导评论对象。 */
export type QualityTarget =
  | { scope: "SAMPLE"; itemId: string }
  | {
      scope: "OBJECT";
      objectId: string | number;
      objectName: string;
      /** 新建批注目标包含标签；历史扁平响应未返回标签时允许缺省。 */
      labelId?: string | number;
      labelName?: string;
      annotationIds: Array<string | number>;
      /** 2D 对象批注使用宿主提供的已保存标注主键。 */
      annotationObjectId?: string | number;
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

/**
 * 历史列表的展示模型：原始记录加调用方预生成的展示字段。
 * 模板只负责排版和交互，不再从业务记录推导名称、时间格式或等级文案，
 * 各工作台按自身 UI 稿决定展示内容，原始字段继续用于定位和筛选。
 */
export interface QualityHistoryItem {
  record: QualityHistoryRecord;
  /** 记录时间展示值，由调用方按平台习惯格式化。 */
  createdAtDisplay: string;
  /** 目标展示值，例如“标签 / 对象 (ID)”或样本名称。 */
  targetDisplay: string;
  /** 目标范围文案，例如“对象”“样本”；平台不需要时不提供。 */
  targetScopeDisplay?: string;
  /** 意见等级展示文案。 */
  severityDisplay: string;
  /** 意见等级标签颜色，沿用调用方的主题色值。 */
  severityColor: string;
  /** 关联对象已删除时由调用方标记，模板只负责提示。 */
  objectDeleted: boolean;
  /** 同一批审核共享的分组键；仅在开启分组展示时使用。 */
  groupKey?: string;
  /** 审核批次的时间展示值；提供时只在卡头展示时间。 */
  groupTimeDisplay?: string;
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
  const objectDisplay = `${target.objectName} (${target.objectId})`;
  return target.labelName
    ? `${target.labelName} / ${objectDisplay}`
    : objectDisplay;
}
