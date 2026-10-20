<template>
  <section class="scenario-qc-history pd-16">
    <a-list :data-source="items">
      <template #renderItem="{ item }"
        ><a-list-item>
          <a-list-item-meta
            :title="item.annotationId || '样本级质检消息'"
            :description="item.opinion + ' · ' + item.createdAt"
          />
          <a-button type="link" @click="handleSelect(item)">查看</a-button>
        </a-list-item></template
      >
    </a-list>
  </section>
</template>

<script setup lang="ts">
import type { QcHistoryRecord } from "./qcForm";
defineProps<{ items: QcHistoryRecord[] }>();
const emit = defineEmits<{
  (event: "select", record: QcHistoryRecord): void;
}>();
/** 布局负责通信编排，模板只通知选择。 */
function handleSelect(record: QcHistoryRecord) {
  emit("select", record);
}
</script>

<style scoped>
.scenario-qc-history {
  width: 100%;
  height: 100%;
}
</style>
