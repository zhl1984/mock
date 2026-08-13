<script setup lang="ts">
import { ref } from "vue";

import { useI18n } from "vue-i18n";

import LabelDetailPanel from "./components/LabelDetailPanel.vue";
import LabelTreePanel from "./components/LabelTreePanel.vue";

const { t } = useI18n();

/**
 * 页面只维护左右面板共享的选择 ID。
 * 节点详情和属性请求分别由 store 与详情组件负责。
 * 初始 null 保证首次进入页面时不自动选择任何节点。
 */
const selectedNodeId = ref<string | number | null>(null);

/** 同步标签树当前选择，供右侧详情面板消费。 */
function handleSelectNode(id: string | number | null): void {
  selectedNodeId.value = id;
}
</script>

<template>
  <section class="label-management">
    <!-- 顶部说明区域与详情选择状态相互独立。 -->
    <a-card :bordered="false" class="label-management__hero">
      <div class="label-management__eyebrow font-xs">
        {{ t("labelManagement.eyebrow") }}
      </div>
      <h1 class="label-management__title font-xxl">
        {{ t("labelManagement.title") }}
      </h1>
      <p class="label-management__description font-base">
        {{ t("labelManagement.description") }}
      </p>
    </a-card>

    <div class="label-management__panels">
      <!-- 左侧只发出 ID，右侧只消费 ID，页面负责最小业务编排。 -->
      <LabelTreePanel @select="handleSelectNode" />
      <LabelDetailPanel :node-id="selectedNodeId" />
    </div>
  </section>
</template>

<style scoped lang="less">
.label-management {
  // 固定最小画布允许小视口裁切，但不生成页面滚动条。
  width: 100%;
  height: 100%;
  min-width: 800px;
  min-height: 600px;
  overflow: hidden;

  &__hero {
    height: 140px;
    border: 1px solid var(--dm-border-2);
    background: var(--dm-bg-container);

    :deep(.ant-card-body) {
      padding: 28px 24px;
    }
  }

  &__eyebrow {
    color: var(--dm-primary);
    font-weight: 600;
  }

  &__title {
    margin: 8px 0 0;
    color: var(--dm-text);
    line-height: 1.4;
  }

  &__description {
    margin: 8px 0 0;
    color: var(--dm-text-2);
  }

  &__panels {
    // 两个业务面板共享剩余高度，并分别约束内部溢出。
    display: grid;
    grid-template-columns: 1.3fr 1fr;
    gap: 16px;
    height: calc(100% - 156px);
    margin-top: 16px;
    overflow: hidden;

    > * {
      min-width: 0;
      min-height: 0;
    }
  }
}
</style>
