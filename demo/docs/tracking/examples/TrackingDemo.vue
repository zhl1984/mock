<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, shallowRef } from "vue";
import { loadTrackingSDK } from "./sdk";
import type { TrackingSDK } from "./sdk";
import { text } from "./content";
import RecordDemo from "./RecordDemo.vue";
import TimerDemo from "./TimerDemo.vue";
import HeartbeatDemo from "./HeartbeatDemo.vue";
import ActivityDemo from "./ActivityDemo.vue";

const sdk = shallowRef<TrackingSDK>();
const loading = ref(false);
const error = ref("");
const tab = ref("record");
let disposed = false;

/** 只在浏览器挂载后加载，失败可重试；离页后的异步结果不再更新组件。 */
async function handleLoad() {
  loading.value = true;
  error.value = "";
  try {
    const loaded = await loadTrackingSDK();
    if (!disposed) sdk.value = loaded;
  } catch (cause) {
    // 部署路径或产物错误留在加载区，不污染其他文档页面。
    if (!disposed)
      error.value = cause instanceof Error ? cause.message : text.loadError;
  } finally {
    if (!disposed) loading.value = false;
  }
}
onMounted(handleLoad);
onBeforeUnmount(() => {
  disposed = true;
});
</script>

<template>
  <div class="tracking-demo vp-raw">
    <div class="td-header">
      <a-badge
        :status="sdk ? 'success' : 'default'"
        :text="sdk ? text.ready : text.loading"
      />
      <a-button
        v-if="!sdk"
        size="small"
        :loading="loading"
        @click="handleLoad"
        >{{ text.reload }}</a-button
      >
    </div>
    <p v-if="error" class="td-result td-result--error" role="alert">
      {{ error }}
    </p>
    <p class="td-description td-notice">{{ text.hint }}</p>
    <a-tabs
      v-if="sdk"
      v-model:active-key="tab"
      :destroy-inactive-tab-pane="false"
    >
      <a-tab-pane key="record" :tab="text.record"
        ><RecordDemo :sdk="sdk"
      /></a-tab-pane>
      <a-tab-pane key="timer" :tab="text.timer"
        ><TimerDemo :sdk="sdk"
      /></a-tab-pane>
      <a-tab-pane key="heartbeat" :tab="text.heartbeat"
        ><HeartbeatDemo :sdk="sdk"
      /></a-tab-pane>
      <a-tab-pane key="activity" :tab="text.activity"
        ><ActivityDemo :sdk="sdk"
      /></a-tab-pane>
    </a-tabs>
  </div>
</template>

<style scoped>
.tracking-demo {
  padding: 24px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 12px;
  background: var(--vp-c-bg);
}
.td-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.tracking-demo :deep(.td-description) {
  color: var(--vp-c-text-2);
  line-height: 1.7;
  margin: 0 0 24px;
}
.tracking-demo .td-notice {
  margin: 12px 0 8px;
  font-size: 0.8125rem;
}
.tracking-demo :deep(.td-fields) {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}
.tracking-demo :deep(.ant-input-number) {
  width: 100%;
}
.tracking-demo :deep(.td-readings) {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 32px;
  margin-bottom: 24px;
}
.tracking-demo :deep(.td-options) {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-bottom: 24px;
}
.tracking-demo :deep(.td-result) {
  margin-top: 20px;
  padding: 12px 16px;
  border-radius: 8px;
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-text-2);
  line-height: 1.7;
  overflow-wrap: anywhere;
}
.tracking-demo :deep(.td-result--error) {
  color: var(--vp-c-danger-1);
}
@media (max-width: 640px) {
  .tracking-demo {
    padding: 16px;
  }
  .tracking-demo :deep(.td-fields) {
    grid-template-columns: minmax(0, 1fr);
    gap: 0;
  }
}
</style>
