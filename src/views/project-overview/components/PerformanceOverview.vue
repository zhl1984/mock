<script setup lang="ts">
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import PerformanceTable from "@/views/project-overview/components/PerformanceTable.vue";
import {
  ANNOTATION_PERFORMANCE_ROWS,
  QUALITY_PERFORMANCE_ROWS,
  toAnnotationPerformanceRows,
  toQualityPerformanceRows,
} from "@/views/project-overview/performance";
import type { PerformanceTab } from "@/views/project-overview/types";

const { t } = useI18n();
const activeTab = ref<PerformanceTab>("annotation");

/** 单位跟随语言包，数值仍来自静态原始行。 */
const units = computed(() => ({
  hours: t("projectOverview.performance.units.hours"),
  minutes: t("projectOverview.performance.units.minutes"),
  efficiency: t("projectOverview.performance.units.efficiency"),
  percent: t("projectOverview.performance.units.percent"),
}));

const annotationRows = computed(() =>
  toAnnotationPerformanceRows(ANNOTATION_PERFORMANCE_ROWS, units.value),
);
const qualityRows = computed(() =>
  toQualityPerformanceRows(QUALITY_PERFORMANCE_ROWS, units.value),
);

/** 只接受标注和质检。页签组件可能回传其他 key，不能写进当前页签。 */
function handleTabChange(key: string | number) {
  // 没有对应表格的 key 直接忽略，避免切到空白页。
  if (key === "annotation" || key === "quality") {
    activeTab.value = key;
  }
}
</script>

<template>
  <div class="performance-overview">
    <a-tabs
      :active-key="activeTab"
      class="po-perf-tabs"
      @change="handleTabChange"
    >
      <!-- 两个面板都先渲染，日期和列显隐才不会等到第一次点开才创建。 -->
      <a-tab-pane
        key="annotation"
        :tab="t('projectOverview.performance.tabs.annotation')"
        force-render
      >
        <PerformanceTable kind="annotation" :rows="annotationRows" />
      </a-tab-pane>
      <a-tab-pane
        key="quality"
        :tab="t('projectOverview.performance.tabs.quality')"
        force-render
      >
        <PerformanceTable kind="quality" :rows="qualityRows" />
      </a-tab-pane>
    </a-tabs>
  </div>
</template>

<style scoped lang="less">
.performance-overview {
  padding: 12px 24px 12px 24px;
  border-radius: 8px;
  background: var(--dm-bg-container);
}

.po-perf-tabs :deep(.ant-tabs-nav) {
  margin-bottom: 0;
  position: absolute;
  z-index: 2;
}

/* 只去掉页签栏通栏底线，选中项指示条仍保留。 */
.po-perf-tabs :deep(.ant-tabs-nav::before) {
  border-bottom: 0;
}
</style>
