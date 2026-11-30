<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { getScenarioOverviewApi, type ScenarioOverview } from "@/api/scenario";
import { useI18n } from "vue-i18n";
import { theme } from "ant-design-vue";
import {
  AppstoreFilled,
  DatabaseFilled,
  ThunderboltFilled,
  RobotFilled,
} from "@ant-design/icons-vue";

const route = useRoute();
const overview = ref<ScenarioOverview | null>(null);
const loading = ref(false);
const failed = ref(false);

/** Reload the active scene and discard responses from a previous route. */
watch(
  () => route.params.id,
  async (value, _old, onCleanup) => {
    let stale = false;
    onCleanup(() => {
      stale = true;
    });
    overview.value = null;
    failed.value = false;
    const id = Number(value);
    if (!Number.isSafeInteger(id) || id <= 0) {
      failed.value = true;
      return;
    }
    loading.value = true;
    try {
      const data = await getScenarioOverviewApi(id);
      if (!stale) overview.value = data;
    } catch {
      if (!stale) failed.value = true;
    } finally {
      if (!stale) loading.value = false;
    }
  },
  { immediate: true },
);

const { t } = useI18n();
const { token } = theme.useToken();
// 容量按 1 TB = 1024**4 字节换算并保留两位小数；其余指标保留整数。
const metrics = computed(() => [
  {
    key: "storage",
    label: t("scenarioDetail.metrics.storage"),
    value: ((overview.value?.storageBytes ?? 0) / 1024 ** 4).toFixed(2),
    unit: t("scenarioDetail.storageUnit"),
    icon: DatabaseFilled,
  },
  {
    key: "projects",
    label: t("scenarioDetail.metrics.projects"),
    value: overview.value?.projectCount ?? 0,
    icon: AppstoreFilled,
  },
  {
    key: "tasks",
    label: t("scenarioDetail.metrics.tasks"),
    value: overview.value?.taskCount ?? 0,
    icon: ThunderboltFilled,
  },
  {
    key: "models",
    label: t("scenarioDetail.metrics.models"),
    value: overview.value?.iterationModelCount ?? 0,
    icon: RobotFilled,
  },
]);
</script>

<template>
  <a-spin :spinning="loading">
    <a-card
      class="scenario-overview"
      :bordered="false"
      :style="{ boxShadow: token.boxShadowTertiary }"
    >
      <h2 class="font-xl font-bold m-0">
        {{ t("scenarioDetail.overviewTitle") }}
      </h2>
      <a-result
        v-if="failed"
        status="error"
        :title="t('scenarioConfig.feedback.loadFailed')"
      />
      <div v-else class="so-metrics">
        <template v-if="overview">
          <div
            v-for="metric in metrics"
            :key="metric.key"
            class="so-metric flex-center gap-16"
          >
            <span class="so-icon flex-center font-xl" aria-hidden="true">
              <component :is="metric.icon" />
            </span>
            <div>
              <div class="so-label font-xs m-b-4">{{ metric.label }}</div>
              <div class="items-end gap-4">
                <span class="so-value font-xxl">{{ metric.value }}</span>
                <span v-if="metric.unit" class="so-unit font-xs">{{
                  metric.unit
                }}</span>
              </div>
            </div>
          </div>
        </template>
      </div>
    </a-card>
  </a-spin>
</template>

<style scoped lang="less">
.scenario-overview {
  background: var(--dm-bg-container);
}
.scenario-overview :deep(.ant-card-body) {
  padding: 20px;
}
.so-metrics {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  align-items: center;
  min-height: 132px;
}
.so-metric {
  min-height: 56px;
  min-width: 0;
}
.so-metric + .so-metric {
  border-left: 1px solid var(--dm-border-2);
}
.so-icon {
  flex-shrink: 0;
  width: 44px;
  height: 44px;
  border: 7px solid var(--dm-bg-layout);
  border-radius: 50%;
  color: var(--dm-primary);
  background: var(--dm-primary-bg);
}
.so-label {
  color: rgba(0, 0, 0, 0.88);
}
.so-unit {
  color: var(--dm-text-3);
  line-height: 1;
  font-weight: 600;
  padding-bottom: 1px;
}
.so-value {
  /* 沿用默认界面字体和常规字重，字号由通用字体类统一设置。 */
  font-weight: 400;
  line-height: 1;
}
/* 中小屏按两列、单列折行，避免指标被侧栏或长文案挤压。 */
@media (max-width: 1000px) {
  .so-metrics {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    row-gap: 24px;
    padding: 24px 0;
  }
  .so-metric:nth-child(3) {
    border-left: none;
  }
}
@media (max-width: 600px) {
  .so-metrics {
    grid-template-columns: minmax(0, 1fr);
  }
  .so-metric + .so-metric {
    border-left: none;
  }
}
</style>
