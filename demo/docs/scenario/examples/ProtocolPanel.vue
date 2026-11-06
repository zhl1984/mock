<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from "vue";
import { loadPlatform, isRecord, type PlatformClient } from "./sdk";
import catalog from "./panelCatalog.json";
const panelId = ref("demo/label-panel");
const panel = computed(
  () => catalog.find((p) => p.id === panelId.value) || catalog[0]!,
);
const selectedEvent = ref("");
const payload = ref("{}");
const collection = ref(
  '{"status":true,"message":"演练回执，未保存","data":{}}',
);
const status = ref("加载中");
const messages = shallowRef<string[]>([]);
let client: PlatformClient | undefined;
let disposed = false;
const eventOptions = computed(() =>
  panel.value.outgoing.map((e) => ({ label: e.type, value: e.type })),
);
/** 记录面板实际收到的业务消息；日志用于协议演练，不解释为业务处理成功。 */
function receive(message: { type: string; payload?: unknown }) {
  messages.value = [JSON.stringify(message, null, 2), ...messages.value].slice(
    0,
    8,
  );
}
/** 收集回执由开发者显式输入，校验结构后交给真实 SDK 发送。 */
function collect() {
  const result: unknown = JSON.parse(collection.value);
  if (
    !isRecord(result) ||
    typeof result.status !== "boolean" ||
    typeof result.message !== "string"
  )
    throw new Error("回执必须包含 status:boolean、message:string");
  return { status: result.status, message: result.message, data: result.data };
}
/** 仅发送选定契约的消息，payload 必须是可解析 JSON。 */
function send() {
  try {
    const event = panel.value.outgoing.find(
      (e) => e.type === selectedEvent.value,
    );
    if (!event) return;
    const data: unknown = JSON.parse(payload.value);
    client?.post(event.type, data, { target: event.target });
    status.value = "已发送 " + event.type;
  } catch (error) {
    status.value = error instanceof Error ? error.message : String(error);
  }
}
onMounted(async () => {
  panelId.value =
    new URLSearchParams(location.search).get("panel") || panelId.value;
  selectedEvent.value = panel.value.outgoing[0]?.type || "";
  try {
    const sdk = await loadPlatform();
    if (disposed) return;
    const collectHandlers: Record<string, typeof collect> = {};
    for (const purpose of panel.value.purposes)
      collectHandlers[purpose.split("（")[0]!] = collect;
    client = new sdk.PlatformMessageClient({
      type: panel.value.role,
      log: false,
      collectHandlers,
      onMessage: receive,
      onContextChange(context) {
        document.documentElement.classList.toggle(
          "dark",
          context.theme === "dark",
        );
      },
    });
    client.post("DEMO_PANEL_READY", {
      role: panel.value.role,
      panel: panel.value.id,
    });
    status.value = "协议演练面板已就绪";
  } catch (error) {
    status.value = error instanceof Error ? error.message : String(error);
  }
});
/** 切换面板或离开页面，销毁监听与未完成等待。 */
onBeforeUnmount(() => {
  disposed = true;
  client?.destroy();
});
</script>
<template>
  <section class="protocol-panel">
    <strong>{{ panel.id }} · {{ panel.role }}</strong>
    <p role="status">{{ status }}</p>
    <a-form layout="vertical" size="middle"
      ><a-form-item label="平台发送的业务消息"
        ><a-select
          v-model:value="selectedEvent"
          :options="eventOptions" /></a-form-item
      ><a-form-item label="发送载荷（JSON）"
        ><a-textarea
          v-model:value="payload"
          :auto-size="{ minRows: 1, maxRows: 3 }" /></a-form-item
      ><a-button :disabled="!selectedEvent" type="primary" @click="send"
        >发送消息</a-button
      ><a-form-item
        v-if="panel.purposes.length"
        label="收集回执（显式演练数据）"
        ><a-textarea
          v-model:value="collection"
          :auto-size="{ minRows: 1, maxRows: 3 }" /></a-form-item></a-form
    ><strong>平台收到的业务内容</strong>
    <pre v-for="(entry, index) in messages" :key="index" class="pp-message">{{
      entry
    }}</pre>
  </section>
</template>
<style scoped>
.protocol-panel {
  padding: 16px;
  background: var(--vp-c-bg);
  color: var(--vp-c-text-1);
  min-height: 100vh;
  box-sizing: border-box;
}
.pp-message {
  overflow: auto;
  max-height: 160px;
  padding: 12px;
  background: var(--vp-code-block-bg);
  font-size: 0.75rem;
}
</style>
