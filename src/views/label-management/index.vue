<script setup lang="ts">
import { useI18n } from "vue-i18n";

import LabelDetailPanel from "./components/LabelDetailPanel.vue";
import LabelTreePanel from "./components/LabelTreePanel.vue";

const { t } = useI18n();
</script>

<template>
  <section class="label-management">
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
      <LabelTreePanel />
      <LabelDetailPanel />
    </div>
  </section>
</template>

<style scoped lang="less">
.label-management {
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
