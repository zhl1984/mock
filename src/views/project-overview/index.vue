<script setup lang="ts">
import { computed, onScopeDispose, ref, shallowRef, watch } from "vue";
import { useI18n } from "vue-i18n";
import { ReloadOutlined } from "@ant-design/icons-vue";
import {
  getProjectOverviewApi,
  type ProjectOverviewBucket,
  type ProjectOverviewPeriod,
  type ProjectOverviewSnapshot,
} from "@/api/project-overview";
import AnnotationSampleChart from "@/views/project-overview/components/AnnotationSampleChart.vue";
import ProductionDurationChart from "@/views/project-overview/components/ProductionDurationChart.vue";
import ProductionEfficiencyChart from "@/views/project-overview/components/ProductionEfficiencyChart.vue";
import ProjectProgressChart from "@/views/project-overview/components/ProjectProgressChart.vue";
import ProjectStatusChart from "@/views/project-overview/components/ProjectStatusChart.vue";
import QualitySampleChart from "@/views/project-overview/components/QualitySampleChart.vue";
import PerformanceOverview from "@/views/project-overview/components/PerformanceOverview.vue";
import StaffActivityChart from "@/views/project-overview/components/StaffActivityChart.vue";
import type { ProjectOverviewChartItem } from "@/views/project-overview/types";

const PERIODS: ProjectOverviewPeriod[] = ["today", "7d", "30d"];

const { t } = useI18n();
const statisticPeriod = ref<ProjectOverviewPeriod>("7d");
const snapshot = shallowRef<ProjectOverviewSnapshot | null>(null);
const loading = ref(false);
const refreshing = ref(false);
const error = ref("");
let requestSerial = 0;
let active = true;

/** 周期文案随语言变化，取值与静态查询参数保持同一套枚举。 */
const periodOptions = computed(() =>
  PERIODS.map((value) => ({
    label: t(`projectOverview.filters.periods.${value}`),
    value,
  })),
);

/**
 * 给图表补上展示名称。
 * 静态数据和后续接口都只提供 key，未知 key 回退为编码本身，避免空白图例。
 */
function toChartItems(
  items: ProjectOverviewBucket[],
  group: "status" | "progress",
): ProjectOverviewChartItem[] {
  return items.map((item) => {
    const labelKey = `projectOverview.${group}.${item.key}`;
    const translated = t(labelKey);
    // 未配置文案时 t 会原样返回路径，改为显示状态编码，避免图例出现整段 key。
    return {
      key: item.key,
      count: item.count,
      percentage: item.percentage,
      label: translated === labelKey ? item.key : translated,
    };
  });
}

/** 状态分布交给环形图；没有成功结果时不渲染，避免空图闪一下。 */
const statusItems = computed(() =>
  snapshot.value ? toChartItems(snapshot.value.statuses, "status") : [],
);
/** 进度分布交给柱状图，类目顺序保持接口返回顺序。 */
const progressItems = computed(() =>
  snapshot.value ? toChartItems(snapshot.value.progress, "progress") : [],
);

/** 业务错误优先用异常消息，其余情况使用本页通用失败文案。 */
function resolveErrorMessage(reason: unknown): string {
  return reason instanceof Error && reason.message
    ? reason.message
    : t("projectOverview.feedback.loadFailed");
}

/**
 * 按当前周期读取项目总览。
 * 首次进入没有结果时显示整页 loading；已有结果时保留图表，手动刷新同时让内容区和按钮进入 loading。
 * 序号更小的响应直接丢弃，避免快速切换周期时旧数据覆盖新筛选。
 */
async function loadOverview(manual = false) {
  const requestId = ++requestSerial;
  error.value = "";
  // 已有结果时保留图表，失败也能回到上一次成功数据；只有首次进入才留空。
  if (snapshot.value) {
    if (manual) refreshing.value = true;
    else loading.value = true;
  } else {
    loading.value = true;
  }
  try {
    const result = await getProjectOverviewApi({
      period: statisticPeriod.value,
    });
    if (!active || requestId !== requestSerial) return;
    snapshot.value = result;
  } catch (reason) {
    if (!active || requestId !== requestSerial) return;
    error.value = resolveErrorMessage(reason);
  } finally {
    if (active && requestId === requestSerial) {
      loading.value = false;
      refreshing.value = false;
    }
  }
}

/** 用当前周期重新读取，加载未结束时不再叠一次请求。 */
function handleRefresh() {
  if (loading.value || refreshing.value) return;
  void loadOverview(true);
}

// 周期变化自动查询；immediate 覆盖首次进入，卸载时 watch 会自行停止。
watch(
  statisticPeriod,
  () => {
    void loadOverview();
  },
  { immediate: true },
);

// 页面离开后丢弃迟到结果，避免写已卸载的状态。
onScopeDispose(() => {
  active = false;
  requestSerial += 1;
});
</script>

<template>
  <div class="project-overview">
    <header class="po-header flex-wrap">
      <div class="po-title-group">
        <h1 class="po-title">{{ $t("projectOverview.title") }}</h1>
      </div>
      <div
        class="po-filters flex-wrap"
        :aria-label="$t('projectOverview.filters.ariaLabel')"
      >
        <label class="po-filter">
          <span>{{ $t("projectOverview.filters.period") }}</span>
          <a-select v-model:value="statisticPeriod" :options="periodOptions" />
        </label>
        <a-button type="primary" :loading="refreshing" @click="handleRefresh">
          <template #icon><ReloadOutlined /></template>
          {{ $t("projectOverview.filters.refresh") }}
        </a-button>
      </div>
    </header>
    <a-alert
      v-if="error"
      class="m-x-24 m-b-16"
      type="error"
      show-icon
      :message="error"
    />
    <a-spin :spinning="loading || refreshing">
      <!-- 首次加载尚无快照时留出高度，避免转圈被压成 0。 -->
      <div v-if="!snapshot" class="po-placeholder" />
      <template v-else>
        <section class="po-section">
          <div class="po-heading">
            <h2>{{ $t("projectOverview.title") }}</h2>
            <span>{{ $t("projectOverview.subtitle") }}</span>
          </div>
          <div class="po-grid">
            <ProjectStatusChart class="po-card" :items="statusItems" />
            <ProjectProgressChart class="po-card" :items="progressItems" />
          </div>
        </section>
        <section class="po-section">
          <div class="po-heading">
            <h2>{{ $t("projectOverview.work.title") }}</h2>
            <span>{{ $t("projectOverview.work.subtitle") }}</span>
          </div>
          <div class="po-grid">
            <AnnotationSampleChart
              class="po-card"
              :points="snapshot.annotationSamples"
            />
            <QualitySampleChart
              class="po-card"
              :points="snapshot.qualitySamples"
            />
          </div>
        </section>
        <section class="po-section">
          <div class="po-heading">
            <h2>{{ $t("projectOverview.efficiency.title") }}</h2>
            <span>{{ $t("projectOverview.efficiency.subtitle") }}</span>
          </div>
          <div class="po-grid">
            <ProductionEfficiencyChart
              class="po-card"
              :points="snapshot.productionEfficiency"
            />
            <ProductionDurationChart
              class="po-card"
              :points="snapshot.productionDuration"
            />
          </div>
        </section>
        <section class="po-section">
          <div class="po-heading">
            <h2>{{ $t("projectOverview.staff.title") }}</h2>
            <span>{{ $t("projectOverview.staff.subtitle") }}</span>
          </div>
          <div class="po-grid">
            <StaffActivityChart
              class="po-card"
              kind="annotation"
              :points="snapshot.staffActivity"
            />
            <StaffActivityChart
              class="po-card"
              kind="quality"
              :points="snapshot.staffActivity"
            />
          </div>
        </section>
        <section class="po-section">
          <div class="po-heading">
            <h2>{{ $t("projectOverview.performance.title") }}</h2>
            <span>{{ $t("projectOverview.performance.subtitle") }}</span>
          </div>
          <PerformanceOverview />
        </section>
      </template>
    </a-spin>
  </div>
</template>

<style scoped lang="less">
.project-overview {
  width: 100%;
  max-width: 1520px;
  margin: 0 auto;
  min-height: 100%;
}

.project-overview :deep(.ant-select) {
  width: 120px;
}

.po-header {
  display: flex;
  min-height: 72px;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  margin-top: 40px;
  padding: 0 24px;
}

.po-title-group,
.po-filters,
.po-filter {
  display: flex;
  align-items: center;
}

.po-title-group {
  gap: 12px;
}

.po-title {
  margin: 0;
  color: var(--dm-text);
  font-size: 24px;
  line-height: 32px;
}

.po-filters {
  gap: 16px;
}

.po-filter {
  gap: 8px;
  color: var(--dm-text-2);
  font-size: 12px;
  white-space: nowrap;
}

.po-section {
  padding: 22px 24px 24px;
}

.po-placeholder {
  min-height: 360px;
}

.po-heading {
  display: flex;
  gap: 14px;
  align-items: baseline;
  margin-bottom: 18px;
}

.po-heading h2 {
  margin: 0;
  color: var(--dm-text);
  font-size: 20px;
}

.po-heading span {
  color: var(--dm-text-3);
  font-size: 12px;
}

.po-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 24px;
}

.po-card {
  padding: 22px 24px;
  border-radius: 8px;
  background: var(--dm-bg-container);
}

@media (max-width: 900px) {
  .po-header {
    align-items: flex-start;
    flex-direction: column;
    padding: 16px;
  }

  .po-grid {
    grid-template-columns: 1fr;
  }
}
</style>
