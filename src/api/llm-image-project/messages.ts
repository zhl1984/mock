import { i18n } from "@/locales";

/** 公共业务错误使用语言包，避免页面直接显示内部代码或散落硬编码文案。 */
export function llmError(code: string): Error {
  return new Error(i18n.global.t("llmImageProject.errors." + code));
}

/** 任务名称和业务进度复用同一语言入口。 */
export function llmText(
  key: string,
  params: Record<string, string | number> = {},
): string {
  return i18n.global.t("llmImageProject." + key, params);
}
