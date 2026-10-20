/** 可复用质检表单模型，不包含路由或通信上下文。 */
export interface QcFormData {
  annotationId: string;
  opinion: string;
}

/** 统一必填规则，供模板提示和布局收集时校验，避免规则不一致。 */
export function validateQcForm(form: QcFormData): string {
  return form.opinion.trim() ? "" : "请输入审核意见";
}

/** 质检历史展示记录，由业务布局负责提供。 */
export interface QcHistoryRecord extends QcFormData {
  qcId: string;
  createdAt: string;
}
