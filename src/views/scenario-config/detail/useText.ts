import { useI18n } from "vue-i18n";
/** 各子页面使用相同文案命名空间，便于后续补充语言。 */
export function useText() {
  const { t } = useI18n();
  /** 仅翻译业务界面，数据集/模型等用户内容保持原值。 */
  function tr(
    key: string,
    values: Record<string, string | number> = {},
  ): string {
    return t(`scenarioWorkbench.${key}`, values);
  }
  return { tr };
}
