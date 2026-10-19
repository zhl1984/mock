import {
  computed,
  inject,
  onBeforeUnmount,
  provide,
  ref,
  type InjectionKey,
  type Ref,
} from "vue";
import { message } from "ant-design-vue";
import { useI18n } from "vue-i18n";
import {
  actionLabelOptions,
  targetClassOptions,
  frequentActionLabels,
} from "@/mock/embodiedWorkspace";
import {
  parseAnnotationConfig,
  type AnnotationConfig,
} from "../annotationConfig";
const configKey: InjectionKey<Ref<AnnotationConfig>> =
  Symbol("annotation-config");
/** 保留原型的初始枚举，业务组件不再直接依赖 mock 选项。 */
function useDefaultConfig(): AnnotationConfig {
  const { t } = useI18n();
  return {
    actionNames: actionLabelOptions.map((value) => ({
      value,
      label: t(`embodiedWorkspace.labels.${value}`),
    })),
    targetClasses: targetClassOptions.map((value) => ({ value, label: value })),
    frequentActions: [...frequentActionLabels],
  };
}
/** 后代面板共享当前配置，历史标注值始终可读。 */
export function useAnnotationConfig() {
  const defaults = useDefaultConfig();
  const config = inject(configKey, ref(defaults));
  const labels = computed(() => config.value.actionNames);
  const classes = computed(() => config.value.targetClasses);
  const frequent = computed(() =>
    config.value.frequentActions.flatMap((value) =>
      labels.value.filter((item) => item.value === value),
    ),
  );
  /** 不把未知枚举送入 i18n，避免显示翻译键。 */
  function actionName(value: string): string {
    return (
      labels.value.find((item) => item.value === value)?.label ??
      defaults.actionNames.find((item) => item.value === value)?.label ??
      value
    );
  }
  return { labels, classes, frequent, actionName };
}
/** 文件读取仅属于 POC 入口，未来可通过 applyConfig 接入 API 返回值。 */
export function provideAnnotationConfig() {
  const { t } = useI18n();
  const config = ref(useDefaultConfig());
  const input = ref<HTMLInputElement | null>(null);
  const loading = ref(false);
  let disposed = false;
  provide(configKey, config);
  onBeforeUnmount(() => {
    disposed = true;
  });
  /** 原子替换配置，解析失败不会修改已应用的数据。 */
  function applyConfig(value: unknown): void {
    config.value = parseAnnotationConfig(value);
  }
  /** 打开原生 JSON 文件选择器。 */
  function openSettings(): void {
    input.value?.click();
  }
  /** 重选同一文件也可触发导入，且异步读取完成前禁止重复操作。 */
  async function handleConfigFile(event: Event): Promise<void> {
    const target = event.target as HTMLInputElement;
    const file = target.files?.[0];
    target.value = "";
    if (!file || loading.value) return;
    loading.value = true;
    try {
      const content = await file.text();
      if (disposed) return;
      applyConfig(JSON.parse(content));
      message.success(t("embodiedWorkspace.configLoaded"));
    } catch (error) {
      if (!disposed)
        message.error(
          t("embodiedWorkspace.configError", {
            detail:
              error instanceof SyntaxError
                ? t("embodiedWorkspace.invalidJson")
                : error instanceof Error
                  ? error.message
                  : t("embodiedWorkspace.configReadError"),
          }),
        );
    } finally {
      loading.value = false;
    }
  }
  return {
    config,
    input,
    loading,
    applyConfig,
    openSettings,
    handleConfigFile,
  };
}
