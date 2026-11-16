<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, useTemplateRef } from "vue";
import { useI18n } from "vue-i18n";
import type { PanelConfig } from "../types";
import type { WorkbenchSession } from "../session";
import {
  SCENARIO_MESSAGE_CHANNEL,
  SCENARIO_PROTOCOL_VERSION,
} from "@/views/scenario-iframe/config";

const props = defineProps<{ panel: PanelConfig; session: WorkbenchSession }>();
const emit = defineEmits<{
  ready: [layoutId: string];
  waiting: [];
  close: [];
}>();
const { t } = useI18n();
const container = useTemplateRef<HTMLElement>("container");
const status = ref<"waiting" | "ready" | "failedPanel">("waiting");
let frame: HTMLIFrameElement | undefined;
let timeout: ReturnType<typeof setTimeout> | undefined;

/** 仅观察已创建同源窗口的 READY，不扩展或替代 SDK 消息路由。 */
function handleReady(event: MessageEvent<unknown>) {
  if (event.origin !== location.origin || event.source !== frame?.contentWindow)
    return;
  const data = event.data;
  if (
    !data ||
    typeof data !== "object" ||
    !("channel" in data) ||
    !("protocolVersion" in data) ||
    !("type" in data) ||
    !("source" in data)
  )
    return;
  if (
    data.channel !== SCENARIO_MESSAGE_CHANNEL ||
    data.protocolVersion !== SCENARIO_PROTOCOL_VERSION ||
    data.source !== props.panel.platformType ||
    data.type !== "PLATFORM_READY"
  )
    return;
  clearTimeout(timeout);
  status.value = "ready";
  emit("ready", props.panel.layoutId);
}
/** 创建仍走正式 SDK，load 不等价于业务就绪。 */
function create() {
  if (!container.value) return;
  clearTimeout(timeout);
  frame?.removeEventListener("error", handleError);
  emit("waiting");
  props.session.close(props.panel.id);
  status.value = "waiting";
  try {
    frame = props.session.open(props.panel, container.value);
    frame.addEventListener("error", handleError);
    timeout = setTimeout(handleError, 30000);
  } catch {
    status.value = "failedPanel";
  }
}
/** 失败保留面板供核对，不自动重复创建真实业务请求。 */
function handleError() {
  status.value = "failedPanel";
}
onMounted(() => {
  window.addEventListener("message", handleReady);
  create();
});
onBeforeUnmount(() => {
  clearTimeout(timeout);
  frame?.removeEventListener("error", handleError);
  window.removeEventListener("message", handleReady);
  props.session.close(props.panel.id);
});
</script>

<template>
  <section
    class="common-iframe flex-column"
    :style="{ width: `${panel.width}px` }"
  >
    <header class="cif-header flex-between pd-8 gap-8">
      <span>{{ t(`scenarioWorkbench.${panel.id}`) }}</span>
      <a-space>
        <span class="font-sm">{{ t(`scenarioWorkbench.${status}`) }}</span>
        <a-button
          v-if="status === 'failedPanel'"
          size="small"
          @click="create"
          >{{ t("scenarioWorkbench.retry") }}</a-button
        >
        <a-button
          v-if="panel.createBy !== 'init'"
          size="small"
          @click="emit('close')"
          >{{ t("scenarioWorkbench.close") }}</a-button
        >
      </a-space>
    </header>
    <div ref="container" class="cif-container flex-1" />
  </section>
</template>

<style scoped>
.common-iframe {
  flex-shrink: 0;
  height: 100%;
  background: var(--dm-bg-container);
  border: 1px solid var(--dm-border);
  border-radius: 8px;
  overflow: hidden;
}
.cif-header {
  border-bottom: 1px solid var(--dm-border);
}
.cif-container {
  position: relative;
}
.cif-container :deep(iframe) {
  display: block;
  width: 100%;
  height: 100%;
  border: 0;
}
</style>
