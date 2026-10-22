<template>
  <section class="two-d-label-layout">
    <main class="tdl-panel">
      <header class="tdl-header">
        <h1 class="tdl-title font-xl font-bold">
          {{ $t("scenarioIframeLayout.annotationObjects") }}
        </h1>
        <a-button
          type="text"
          class="tdl-icon-button"
          :title="$t('scenarioIframeLayout.close')"
          :aria-label="$t('scenarioIframeLayout.close')"
          @click="handleClose"
        >
          <CloseOutlined />
        </a-button>
      </header>

      <div class="tdl-toolbar gap-8">
        <a-input
          v-model:value="keyword"
          size="large"
          allow-clear
          :placeholder="$t('scenarioIframeLayout.searchObject')"
        >
          <template #prefix><SearchOutlined /></template>
        </a-input>
        <a-button
          size="large"
          class="tdl-filter-button"
          :title="$t('scenarioIframeLayout.filter')"
          :aria-label="$t('scenarioIframeLayout.filter')"
          @click="handleFilter"
        >
          <FilterOutlined />
        </a-button>
      </div>

      <div class="tdl-content">
        <ScenarioLabelForm>
          <template #default>
            <ScenarioObjectForm />
          </template>
        </ScenarioLabelForm>
      </div>

      <footer class="tdl-global-labels font-lg font-bold">
        <span class="tdl-global-dot" />
        <span>{{ $t("scenarioIframeLayout.globalLabels") }}</span>
        <RightOutlined class="tdl-global-arrow" />
      </footer>
    </main>

    <aside class="tdl-rail">
      <a-button
        type="text"
        class="tdl-rail-button tdl-rail-button--active"
        :title="$t('scenarioIframeLayout.fullscreen')"
        :aria-label="$t('scenarioIframeLayout.fullscreen')"
        @click="handleFullscreen"
      >
        <FullscreenOutlined />
      </a-button>
      <a-button
        type="text"
        class="tdl-rail-button"
        :title="$t('scenarioIframeLayout.qualityComment')"
        :aria-label="$t('scenarioIframeLayout.qualityComment')"
        @click="handleQualityOpen"
      >
        <CommentOutlined />
      </a-button>
    </aside>
  </section>
</template>

<script setup lang="ts">
import { ref } from "vue";
import {
  CloseOutlined,
  CommentOutlined,
  FilterOutlined,
  FullscreenOutlined,
  RightOutlined,
  SearchOutlined,
} from "@ant-design/icons-vue";

import { SCENARIO_TEMPLATE_COMPONENTS } from "../../../templates";

const emit = defineEmits<{
  (event: "close"): void;
  (event: "filter", keyword: string): void;
  (event: "fullscreen"): void;
  (event: "quality-open"): void;
}>();

const ScenarioLabelForm = SCENARIO_TEMPLATE_COMPONENTS.label;
const ScenarioObjectForm = SCENARIO_TEMPLATE_COMPONENTS.object;
const keyword = ref("");

/** 请求宿主关闭标注对象 iframe，layout 不直接操作父窗口。 */
function handleClose() {
  emit("close");
}

/** 将对象搜索词交给具体业务，不在外壳中复制对象状态。 */
function handleFilter() {
  emit("filter", keyword.value.trim());
}

/** 请求宿主切换当前平台 iframe 的全屏状态。 */
function handleFullscreen() {
  emit("fullscreen");
}

/** 请求宿主打开质检批注 iframe。 */
function handleQualityOpen() {
  emit("quality-open");
}
</script>

<style scoped lang="less">
.two-d-label-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 64px;
  width: 100%;
  height: 100%;
  min-width: 480px;
  color: var(--dm-text);
  background: var(--dm-bg-layout);
}

.tdl-panel {
  display: flex;
  min-width: 0;
  min-height: 0;
  flex-direction: column;
  overflow: hidden;
  background: var(--dm-bg-container);
  border-right: 1px solid var(--dm-border-2);
}

.tdl-header {
  display: flex;
  flex: 0 0 72px;
  align-items: center;
  justify-content: space-between;
  padding: 0 24px;
  border-bottom: 1px solid var(--dm-border-2);
}

.tdl-title {
  margin: 0;
  color: var(--dm-text);
}

.tdl-icon-button,
.tdl-rail-button {
  color: var(--dm-text-2);
}

.tdl-icon-button {
  font-size: 0.24rem;
}

.tdl-toolbar {
  display: flex;
  flex: 0 0 auto;
  padding: 16px;
  border-bottom: 1px solid var(--dm-border-2);
}

.tdl-filter-button {
  flex: 0 0 48px;
  font-size: 0.18rem;
}

.tdl-content {
  flex: 1;
  min-height: 0;
  overflow: auto;
}

.tdl-global-labels {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 12px;
  min-height: 68px;
  padding: 0 20px;
  border-top: 1px solid var(--dm-border-2);
}

.tdl-global-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--dm-primary);
}

.tdl-global-arrow {
  margin-left: auto;
}

.tdl-rail {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  padding-top: 20px;
  background: var(--dm-bg-layout);
}

.tdl-rail-button {
  font-size: 0.22rem;
}

.tdl-rail-button--active {
  color: var(--dm-primary);
}
</style>
