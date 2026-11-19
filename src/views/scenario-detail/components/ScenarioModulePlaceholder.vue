<script setup lang="ts">
import { Empty } from "ant-design-vue";
import { useI18n } from "vue-i18n";

// 三个尚未展开的模块共用占位，具体业务组件后续按标签替换。
defineProps<{ title: string }>();
const { t } = useI18n();
</script>

<template>
  <a-card class="scenario-module-placeholder" :title="title" :bordered="false">
    <a-empty
      class="m-y-32"
      :image="Empty.PRESENTED_IMAGE_SIMPLE"
      :description="t('scenarioDetail.placeholder')"
    />
  </a-card>
</template>

<style scoped lang="less">
.scenario-module-placeholder {
  background: var(--dm-bg-container);
}
</style>
