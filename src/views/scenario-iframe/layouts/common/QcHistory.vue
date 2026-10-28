<template>
  <section class="qc-history-layout">
    <main class="qch-panel">
      <header class="qch-header">
        <h1 class="qch-title font-md font-bold">
          {{ $t(props.titleKey) }}
        </h1>
        <div class="qch-header-actions">
          <a-button
            v-if="sampleCommentVisible"
            type="primary"
            class="qch-sample-button"
            :title="$t('scenarioIframeLayout.sampleComment')"
            @click="handleSampleComment"
          >
            {{ $t("scenarioIframeLayout.sampleComment") }}
          </a-button>
          <a-button
            type="text"
            class="qch-icon-button"
            :title="$t('scenarioIframeLayout.close')"
            :aria-label="$t('scenarioIframeLayout.close')"
            @click="handleClose"
          >
            <CloseOutlined />
          </a-button>
        </div>
      </header>

      <div class="qch-toolbar gap-8">
        <a-input
          v-model:value="keyword"
          class="qch-search"
          allow-clear
          :placeholder="$t('scenarioIframeLayout.searchComment')"
        >
          <template #prefix><SearchOutlined /></template>
        </a-input>
        <a-button
          class="qch-filter-button"
          :title="$t('scenarioIframeLayout.filter')"
          :aria-label="$t('scenarioIframeLayout.filter')"
          @click="handleFilter"
        >
          <FilterOutlined />
        </a-button>
      </div>

      <div class="qch-content">
        <ScenarioQcHistory
          :items="props.items"
          :group-by-review="props.groupByReview"
          @select="handleSelect"
        />
      </div>
    </main>

    <aside class="qch-rail">
      <a-button
        type="text"
        class="qch-rail-button"
        :title="$t('scenarioIframeLayout.annotationObjects')"
        :aria-label="$t('scenarioIframeLayout.annotationObjects')"
        @click="handleLabelOpen"
      >
        <ScenarioRailIcon type="objects" />
      </a-button>
      <a-button
        type="text"
        class="qch-rail-button qch-rail-button--active"
        :title="$t(props.titleKey)"
        :aria-label="$t(props.titleKey)"
        @click="handleRefresh"
      >
        <ScenarioRailIcon type="quality" />
      </a-button>
    </aside>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { useRoute } from "vue-router";
import {
  CloseOutlined,
  FilterOutlined,
  SearchOutlined,
} from "@ant-design/icons-vue";

import { SCENARIO_TEMPLATE_COMPONENTS } from "../../templates";
import type {
  QualityHistoryItem,
  QualityHistoryRecord,
} from "../../templates/qualityComment";
import ScenarioRailIcon from "./ScenarioRailIcon.vue";

const props = withDefaults(
  defineProps<{
    /** 展示字段已由接入方预生成，公共外壳只负责面板编排。 */
    items?: QualityHistoryItem[];
    /** 是否合并同一批审核记录；默认逐条展示，由各工作台接入时决定。 */
    groupByReview?: boolean;
    titleKey?: string;
    /** 是否提供样本批注入口；弹窗与保存由接入 SDK 的宿主实现。 */
    showSampleComment?: boolean;
  }>(),
  {
    items: () => [],
    groupByReview: false,
    titleKey: "scenarioIframeLayout.qualityHistory",
    showSampleComment: false,
  },
);

const emit = defineEmits<{
  (event: "close"): void;
  (event: "label-open"): void;
  (event: "refresh"): void;
  (event: "filter", keyword: string): void;
  (event: "select", record: QualityHistoryRecord): void;
  (event: "sample-comment"): void;
}>();

const ScenarioQcHistory = SCENARIO_TEMPLATE_COMPONENTS["qc-history"];
const route = useRoute();
const keyword = ref("");

/** 样本批注入口只在质检模式展示；iframe 内不渲染弹窗，点击仅通知宿主。 */
const sampleCommentVisible = computed(
  () => props.showSampleComment && route.query.mode === "quality",
);

/** 请求宿主关闭当前质检历史 iframe。 */
function handleClose() {
  emit("close");
}

/** 请求宿主切回标注对象面板，历史列表状态由当前 iframe 保持。 */
function handleLabelOpen() {
  emit("label-open");
}

/** 质检历史已显示时再次点击入口，请求业务布局重新读取最新记录。 */
function handleRefresh() {
  emit("refresh");
}

/** 将历史搜索词交给业务布局，公共外壳不直接过滤模板数据。 */
function handleFilter() {
  emit("filter", keyword.value.trim());
}

/** 历史点击行为交给工作台决定，公共布局不直接定位场景标注。 */
function handleSelect(record: QualityHistoryRecord) {
  emit("select", record);
}

/** 请求宿主打开样本批注弹窗，当前 iframe 不持有弹窗表单状态。 */
function handleSampleComment() {
  emit("sample-comment");
}
</script>

<style scoped lang="less">
.qc-history-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 48px;
  width: 100%;
  height: 100%;
  min-width: 358px;
  overflow: hidden;
  color: var(--dm-text);
  background: var(--dm-bg-layout);
}

.qch-panel {
  display: flex;
  min-width: 0;
  min-height: 0;
  flex-direction: column;
  overflow: hidden;
  background: var(--dm-bg-container);
  border-right: 1px solid var(--dm-border-2);
}

.qch-header {
  display: flex;
  flex: 0 0 72px;
  align-items: center;
  padding: 0 16px;
  border-bottom: 1px solid var(--dm-border-2);
}

.qch-title {
  margin: 0;
  color: var(--dm-text);
}

.qch-header-actions {
  display: flex;
  flex: 1;
  align-items: center;
  gap: 8px;
  margin-left: 8px;
}

/* UI 稿使用主题蓝实心按钮，突出样本级批注入口并保持深浅主题一致。 */
.qch-sample-button {
  height: 36px;
  padding: 0 12px;
}

.qch-icon-button,
.qch-rail-button {
  color: var(--dm-text-2);
}

.qch-icon-button {
  display: inline-flex;
  width: 32px;
  height: 32px;
  align-items: center;
  justify-content: center;
  margin-left: auto;
  padding: 0;
  font-size: 0.2rem;
  line-height: 1;
}

.qch-toolbar {
  display: flex;
  flex: 0 0 auto;
  padding: 12px;
  border-bottom: 1px solid var(--dm-border-2);
}

.qch-search {
  width: 242px;
  height: 36px;
  flex: 0 0 242px;
}

.qch-filter-button {
  width: 36px;
  height: 36px;
  flex: 0 0 36px;
  padding: 0;
  font-size: 0.16rem;
}

.qch-content {
  flex: 1;
  min-height: 0;
  overflow: auto;
}

.qch-rail {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  padding-top: 20px;
  background: var(--dm-bg-layout);
}

.qch-rail-button {
  width: 32px;
  height: 32px;
  flex: 0 0 32px;
  padding: 0;
  font-size: 0.22rem;
}

.qch-rail-button svg {
  display: block;
  width: 22px;
  height: 22px;
}

.qch-rail-button--active {
  color: var(--dm-primary);
}
</style>
