import { useI18n } from "vue-i18n";
/** 检索、候选、生成和配置共用业务文案，避免各页重复翻译键。 */
export function useSearchText() {
  const { t } = useI18n();
  /** 值只负责展示，业务身份不使用翻译文本作为键。 */
  function tr(key: string, values: Record<string, string | number> = {}) {
    return t(`semanticSearch.${key}`, values);
  }
  return { tr };
}
