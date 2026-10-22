<template>
  <section v-if="isTwoD" class="two-d-qc-layout">
    <main class="tdq-panel">
      <header class="tdq-header">
        <h1 class="tdq-title font-xl font-bold">
          {{ $t("scenarioIframeLayout.qualityComment") }}
        </h1>
        <a-button
          type="text"
          class="tdq-icon-button"
          :title="$t('scenarioIframeLayout.close')"
          :aria-label="$t('scenarioIframeLayout.close')"
          @click="handleClose"
        >
          <CloseOutlined />
        </a-button>
      </header>

      <div class="tdq-toolbar gap-8">
        <a-input
          v-model:value="keyword"
          size="large"
          allow-clear
          :placeholder="$t('scenarioIframeLayout.searchComment')"
        >
          <template #prefix><SearchOutlined /></template>
        </a-input>
        <a-button
          size="large"
          class="tdq-filter-button"
          :title="$t('scenarioIframeLayout.filter')"
          :aria-label="$t('scenarioIframeLayout.filter')"
          @click="handleFilter"
        >
          <FilterOutlined />
        </a-button>
      </div>

      <div class="tdq-content">
        <ScenarioQcForm />
      </div>
    </main>

    <aside class="tdq-rail">
      <a-button
        type="text"
        class="tdq-rail-button"
        :title="$t('scenarioIframeLayout.fullscreen')"
        :aria-label="$t('scenarioIframeLayout.fullscreen')"
        @click="handleFullscreen"
      >
        <FullscreenOutlined />
      </a-button>
      <a-button
        type="text"
        class="tdq-rail-button tdq-rail-button--active"
        :title="$t('scenarioIframeLayout.qualityComment')"
        :aria-label="$t('scenarioIframeLayout.qualityComment')"
      >
        <CommentOutlined />
      </a-button>
    </aside>
  </section>
  <section v-else class="common-qc-layout">
    <ScenarioQcForm />
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { useRoute } from "vue-router";
import {
  CloseOutlined,
  CommentOutlined,
  FilterOutlined,
  FullscreenOutlined,
  SearchOutlined,
} from "@ant-design/icons-vue";

import { SCENARIO_TEMPLATE_COMPONENTS } from "../../templates";

const emit = defineEmits<{
  (event: "close"): void;
  (event: "filter", keyword: string): void;
  (event: "fullscreen"): void;
}>();

const ScenarioQcForm = SCENARIO_TEMPLATE_COMPONENTS.qc;
const route = useRoute();
const keyword = ref("");
// 公共文件只为新增 2D 场景启用视觉外壳，既有工作台保持原展示。
const isTwoD = computed(() => {
  const scenarioType = route.params.scenarioType;
  return Array.isArray(scenarioType)
    ? scenarioType[0] === "2d"
    : scenarioType === "2d";
});

/** 请求宿主关闭当前质检 iframe，具体关闭策略由场景工作台决定。 */
function handleClose() {
  emit("close");
}

/** 将当前搜索词交给业务布局，公共外壳不解释筛选条件。 */
function handleFilter() {
  emit("filter", keyword.value.trim());
}

/** 请求宿主切换当前 iframe 的全屏展示状态。 */
function handleFullscreen() {
  emit("fullscreen");
}
</script>

<style scoped lang="less">
.common-qc-layout {
  width: 100%;
  height: 100%;
}

.two-d-qc-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 64px;
  width: 100%;
  height: 100%;
  min-width: 520px;
  color: var(--dm-text);
  background: var(--dm-bg-layout);
}

.tdq-panel {
  display: flex;
  min-width: 0;
  min-height: 0;
  flex-direction: column;
  overflow: hidden;
  background: var(--dm-bg-container);
  border-right: 1px solid var(--dm-border-2);
}

.tdq-header {
  display: flex;
  flex: 0 0 72px;
  align-items: center;
  justify-content: space-between;
  padding: 0 24px;
  border-bottom: 1px solid var(--dm-border-2);
}

.tdq-title {
  margin: 0;
  color: var(--dm-text);
}

.tdq-icon-button,
.tdq-rail-button {
  color: var(--dm-text-2);
}

.tdq-icon-button {
  font-size: 0.24rem;
}

.tdq-toolbar {
  display: flex;
  flex: 0 0 auto;
  padding: 16px;
  border-bottom: 1px solid var(--dm-border-2);
}

.tdq-filter-button {
  flex: 0 0 48px;
  font-size: 0.18rem;
}

.tdq-content {
  flex: 1;
  min-height: 0;
  overflow: auto;
}

.tdq-rail {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  padding-top: 20px;
  background: var(--dm-bg-layout);
}

.tdq-rail-button {
  font-size: 0.22rem;
}

.tdq-rail-button--active {
  color: var(--dm-primary);
}
</style>
