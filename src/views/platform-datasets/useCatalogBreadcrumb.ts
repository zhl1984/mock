import { inject, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute } from "vue-router";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";

/** 二级页面直接声明完整层级，硬刷新或详情间跳转时不会重复追加。 */
export function useCatalogBreadcrumb(titleKey: string): void {
  const route = useRoute();
  const { t } = useI18n();
  const setBreadcrumb = inject(MAIN_LAYOUT_BREADCRUMB);
  watch(
    () => route.fullPath,
    (path) => {
      if (!path.startsWith("/platform-datasets/")) return;
      setBreadcrumb?.(() => [
        { path: "/platform-datasets", title: t("platformDatasets.title") },
        { path, title: t(titleKey) },
      ]);
    },
    { immediate: true },
  );
}
