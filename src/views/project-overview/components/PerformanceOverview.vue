<script setup lang="ts">
import { computed, onMounted, onScopeDispose, ref } from "vue";
import { useI18n } from "vue-i18n";
import { getProjectPerformanceApi } from "@/api/project-overview";
import { DATE_FORMAT } from "@/constants/date";
import PerformanceTable from "@/views/project-overview/components/PerformanceTable.vue";
import {
  createDefaultPerformanceRange,
  toAnnotationPerformanceRows,
  toQualityPerformanceRows,
} from "@/views/project-overview/performance";
import type {
  AnnotationPerformanceRow,
  PerformanceTab,
  QualityPerformanceRow,
} from "@/views/project-overview/types";

const { t } = useI18n();
const activeTab = ref<PerformanceTab>("annotation");
// 两个页签各自保留行数据和请求序号。切换页签不取消另一侧请求，序号只丢弃同一页签里更早的响应。
const annotationRows = ref<AnnotationPerformanceRow[]>([]);
const qualityRows = ref<QualityPerformanceRow[]>([]);
const annotationLoading = ref(false);
const qualityLoading = ref(false);
const error = ref("");
let annotationSerial = 0;
let qualitySerial = 0;
let active = true;

/** 单位跟随语言包。原始数值在请求结果返回后再拼接。 */
const units = computed(() => ({
  hours: t("projectOverview.performance.units.hours"),
  minutes: t("projectOverview.performance.units.minutes"),
  efficiency: t("projectOverview.performance.units.efficiency"),
  percent: t("projectOverview.performance.units.percent"),
}));

/** 业务错误优先用异常消息，其余情况使用项目总览的通用失败文案。 */
function resolveErrorMessage(reason: unknown): string {
  return reason instanceof Error && reason.message
    ? reason.message
    : t("projectOverview.feedback.loadFailed");
}

/**
 * 按页签和日期读取一页绩效，每页最多 200 人。
 * 后发请求先返回时丢弃，失败保留该页签上一次成功的行。
 */
async function loadPerformance(
  tab: PerformanceTab,
  startDate: string,
  endDate: string,
) {
  const requestId = tab === "annotation" ? ++annotationSerial : ++qualitySerial;
  const loading = tab === "annotation" ? annotationLoading : qualityLoading;
  loading.value = true;
  error.value = "";
  try {
    if (tab === "annotation") {
      const rows = await getProjectPerformanceApi({
        tab,
        startDate,
        endDate,
        pageNo: 1,
        pageSize: 200,
      });
      if (!active || requestId !== annotationSerial) return;
      annotationRows.value = toAnnotationPerformanceRows(rows, units.value);
      return;
    }
    const rows = await getProjectPerformanceApi({
      tab,
      startDate,
      endDate,
      pageNo: 1,
      pageSize: 200,
    });
    if (!active || requestId !== qualitySerial) return;
    qualityRows.value = toQualityPerformanceRows(rows, units.value);
  } catch (reason) {
    const currentId = tab === "annotation" ? annotationSerial : qualitySerial;
    if (!active || requestId !== currentId) return;
    error.value = resolveErrorMessage(reason);
  } finally {
    const currentId = tab === "annotation" ? annotationSerial : qualitySerial;
    if (active && requestId === currentId) loading.value = false;
  }
}

/** 只接受标注和质检。页签组件可能回传其他 key，不能写进当前页签。 */
function handleTabChange(key: string | number) {
  // 没有对应表格的 key 直接忽略，避免切到空白页。
  if (key === "annotation" || key === "quality") {
    activeTab.value = key;
  }
}

/** 日期变化只刷新发出事件的页签，另一页签继续使用自己的区间。 */
function handleRangeChange(tab: PerformanceTab, range: [string, string]) {
  void loadPerformance(tab, range[0], range[1]);
}

/** 首次展示使用以今天为结束的 30 天，两个页签各请求一次。 */
function loadDefaultRange() {
  const [start, end] = createDefaultPerformanceRange();
  const startDate = start.format(DATE_FORMAT);
  const endDate = end.format(DATE_FORMAT);
  void loadPerformance("annotation", startDate, endDate);
  void loadPerformance("quality", startDate, endDate);
}

onMounted(loadDefaultRange);

// 离开页面后丢掉迟到结果，避免写已卸载的表格。
onScopeDispose(() => {
  active = false;
  annotationSerial += 1;
  qualitySerial += 1;
});
</script>

<template>
  <div class="performance-overview">
    <a-alert
      v-if="error"
      class="m-b-12"
      type="error"
      show-icon
      :message="error"
    />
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
        <PerformanceTable
          kind="annotation"
          :rows="annotationRows"
          :loading="annotationLoading"
          @range-change="handleRangeChange"
        />
      </a-tab-pane>
      <a-tab-pane
        key="quality"
        :tab="t('projectOverview.performance.tabs.quality')"
        force-render
      >
        <PerformanceTable
          kind="quality"
          :rows="qualityRows"
          :loading="qualityLoading"
          @range-change="handleRangeChange"
        />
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
