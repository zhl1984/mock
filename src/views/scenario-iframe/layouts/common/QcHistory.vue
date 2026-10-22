<template>
  <section v-if="isTwoD" class="two-d-qc-history-layout">
    <main class="tdh-panel">
      <header class="tdh-header">
        <h1 class="tdh-title font-xl font-bold">
          {{ $t("scenarioIframeLayout.qualityHistory") }}
        </h1>
        <a-button
          type="text"
          class="tdh-icon-button"
          :title="$t('scenarioIframeLayout.close')"
          :aria-label="$t('scenarioIframeLayout.close')"
          @click="handleClose"
        >
          <CloseOutlined />
        </a-button>
      </header>

      <div class="tdh-toolbar gap-8">
        <a-input
          v-model:value="keyword"
          size="large"
          allow-clear
          :placeholder="$t('scenarioIframeLayout.searchHistory')"
        >
          <template #prefix><SearchOutlined /></template>
        </a-input>
        <a-button
          size="large"
          class="tdh-filter-button"
          :title="$t('scenarioIframeLayout.filter')"
          :aria-label="$t('scenarioIframeLayout.filter')"
          @click="handleFilter"
        >
          <FilterOutlined />
        </a-button>
      </div>

      <div class="tdh-content">
        <ScenarioQcHistory />
      </div>
    </main>

    <aside class="tdh-rail">
      <a-button
        type="text"
        class="tdh-rail-button"
        :title="$t('scenarioIframeLayout.fullscreen')"
        :aria-label="$t('scenarioIframeLayout.fullscreen')"
        @click="handleFullscreen"
      >
        <FullscreenOutlined />
      </a-button>
      <a-button
        type="text"
        class="tdh-rail-button tdh-rail-button--active"
        :title="$t('scenarioIframeLayout.qualityHistory')"
        :aria-label="$t('scenarioIframeLayout.qualityHistory')"
      >
        <HistoryOutlined />
      </a-button>
    </aside>
  </section>
  <section v-else class="common-qc-history-layout">
    <ScenarioQcHistory />
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { useRoute } from "vue-router";
import {
  CloseOutlined,
  FilterOutlined,
  FullscreenOutlined,
  HistoryOutlined,
  SearchOutlined,
} from "@ant-design/icons-vue";

import { SCENARIO_TEMPLATE_COMPONENTS } from "../../templates";

const emit = defineEmits<{
  (event: "close"): void;
  (event: "filter", keyword: string): void;
  (event: "fullscreen"): void;
}>();

const ScenarioQcHistory = SCENARIO_TEMPLATE_COMPONENTS["qc-history"];
const route = useRoute();
const keyword = ref("");
// 公共文件只为新增 2D 场景启用视觉外壳，既有工作台保持原展示。
const isTwoD = computed(() => {
  const scenarioType = route.params.scenarioType;
  return Array.isArray(scenarioType)
    ? scenarioType[0] === "2d"
    : scenarioType === "2d";
});

/** 请求宿主关闭当前质检历史 iframe。 */
function handleClose() {
  emit("close");
}

/** 将历史搜索词交给业务布局，公共外壳不直接过滤模板数据。 */
function handleFilter() {
  emit("filter", keyword.value.trim());
}

/** 请求宿主切换当前 iframe 的全屏展示状态。 */
function handleFullscreen() {
  emit("fullscreen");
}
</script>

<style scoped lang="less">
.common-qc-history-layout {
  width: 100%;
  height: 100%;
}

.two-d-qc-history-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 64px;
  width: 100%;
  height: 100%;
  min-width: 520px;
  color: var(--dm-text);
  background: var(--dm-bg-layout);
}

.tdh-panel {
  display: flex;
  min-width: 0;
  min-height: 0;
  flex-direction: column;
  overflow: hidden;
  background: var(--dm-bg-container);
  border-right: 1px solid var(--dm-border-2);
}

.tdh-header {
  display: flex;
  flex: 0 0 72px;
  align-items: center;
  justify-content: space-between;
  padding: 0 24px;
  border-bottom: 1px solid var(--dm-border-2);
}

.tdh-title {
  margin: 0;
  color: var(--dm-text);
}

.tdh-icon-button,
.tdh-rail-button {
  color: var(--dm-text-2);
}

.tdh-icon-button {
  font-size: 0.24rem;
}

.tdh-toolbar {
  display: flex;
  flex: 0 0 auto;
  padding: 16px;
  border-bottom: 1px solid var(--dm-border-2);
}

.tdh-filter-button {
  flex: 0 0 48px;
  font-size: 0.18rem;
}

.tdh-content {
  flex: 1;
  min-height: 0;
  overflow: auto;
}

.tdh-rail {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  padding-top: 20px;
  background: var(--dm-bg-layout);
}

.tdh-rail-button {
  font-size: 0.22rem;
}

.tdh-rail-button--active {
  color: var(--dm-primary);
}
</style>
