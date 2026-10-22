<template>
  <section class="two-d-property-layout">
    <header class="tdp-header">
      <h1 class="tdp-title font-xl font-bold">
        {{ $t("scenarioIframeLayout.objectProperty") }}
      </h1>
      <a-button
        type="text"
        class="tdp-icon-button"
        :title="$t('scenarioIframeLayout.close')"
        :aria-label="$t('scenarioIframeLayout.close')"
        @click="handleClose"
      >
        <CloseOutlined />
      </a-button>
    </header>

    <div class="tdp-content">
      <ScenarioPropertyForm />
    </div>

    <footer class="tdp-footer pd-16">
      <a-button type="primary" size="large" block @click="handleQualityOpen">
        {{ $t("scenarioIframeLayout.qualityComment") }}
      </a-button>
    </footer>
  </section>
</template>

<script setup lang="ts">
import { CloseOutlined } from "@ant-design/icons-vue";

import { SCENARIO_TEMPLATE_COMPONENTS } from "../../../templates";

const emit = defineEmits<{
  (event: "close"): void;
  (event: "quality-open"): void;
}>();

const ScenarioPropertyForm = SCENARIO_TEMPLATE_COMPONENTS.property;

/** 请求宿主关闭对象属性 iframe。 */
function handleClose() {
  emit("close");
}

/** 请求宿主打开质检批注 iframe。 */
function handleQualityOpen() {
  emit("quality-open");
}
</script>

<style scoped lang="less">
.two-d-property-layout {
  display: flex;
  width: 100%;
  height: 100%;
  min-width: 360px;
  min-height: 0;
  flex-direction: column;
  overflow: hidden;
  color: var(--dm-text);
  background: var(--dm-bg-container);
}

.tdp-header {
  display: flex;
  flex: 0 0 72px;
  align-items: center;
  justify-content: space-between;
  padding: 0 24px;
  border-bottom: 1px solid var(--dm-border-2);
}

.tdp-title {
  margin: 0;
  color: var(--dm-text);
}

.tdp-icon-button {
  color: var(--dm-text-2);
  font-size: 0.24rem;
}

.tdp-content {
  flex: 1;
  min-height: 0;
  overflow: auto;
}

.tdp-footer {
  flex: 0 0 auto;
  border-top: 1px solid var(--dm-border-2);
}
</style>
