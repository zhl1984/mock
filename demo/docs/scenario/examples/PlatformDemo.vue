<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  ref,
  shallowRef,
  watch,
} from "vue";
import { withBase } from "vitepress";
import { initialAnnotations } from "./sdk";
import catalog from "./panelCatalog.json";
import { loadScenario, isRecord, type ScenarioClient } from "./sdk";
const id = ref("demo/label-panel");
const container = ref<HTMLElement>();
const client = shallowRef<ScenarioClient>();
const frames = shallowRef<HTMLIFrameElement[]>([]);
const propertyContainer = ref<HTMLElement>();

const messages = shallowRef<string[]>([]);
// 收发各保留最新一条，新消息直接覆盖旧内容。
const receivedText = ref("");
const sentText = ref("");
const type = ref("SCENARIO_CONTEXT");
const payload = ref('{"theme":"light","locale":"zh-CN"}');
const ready = ref(false);
const busy = ref(false);
const error = ref("");
let generation = 0;
let disposed = false;
const panel = computed(() => catalog.find((p) => p.id === id.value)!);
// 只列场景发给平台的内置事件，不混入自定义消息或 SDK 内部回执。
const inputOptions = [
  { label: "SCENARIO_CONTEXT", value: "SCENARIO_CONTEXT" },
  { label: "ANNOTATIONS_SYNC", value: "ANNOTATIONS_SYNC" },
  { label: "COLLECT_DATA", value: "COLLECT_DATA" },
];
/** 切换事件时恢复对应的合法演示载荷，避免沿用上一种消息的字段。 */
function resetPayload(eventType: string) {
  const defaults: Record<string, unknown> = {
    SCENARIO_CONTEXT: { theme: "light", locale: "zh-CN" },
    ANNOTATIONS_SYNC: { action: "sync", annotations: initialAnnotations() },
    COLLECT_DATA: { purpose: "annotation-draft" },
  };
  payload.value = JSON.stringify(defaults[eventType], null, 2);
}
watch(type, resetPayload, { immediate: true });
/** 有界日志同时写入 console；只显示实际消息或明确的本地错误。 */
function record(label: string, data: unknown) {
  console.log("[Platform Demo] " + label, data);
  messages.value = [
    label + "\n" + JSON.stringify(data, null, 2),
    ...messages.value,
  ].slice(0, 12);
}
/** 原始回执被 SDK 消费前也记录，但限定当前同源演练 iframe。 */
function wire(event: MessageEvent) {
  if (
    event.origin !== location.origin ||
    !frames.value.some((frame) => event.source === frame.contentWindow) ||
    !isRecord(event.data) ||
    event.data.channel !== "scenario-annotation"
  )
    return;
  receivedText.value = JSON.stringify(event.data, null, 2);
  record("场景收到 " + String(event.data.type), event.data);
  if (event.data.type === "LABEL_PANEL_READY") {
    client.value?.syncAnnotations({
      action: "sync",
      annotations: initialAnnotations(),
    });
  }
  if (event.data.type === "DEMO_PANEL_READY") ready.value = true;
}
/** 每次切换先销毁旧客户端，过期加载不能创建新面板。 */
function disconnect() {
  generation++;
  client.value?.destroy();
  client.value = undefined;
  frames.value = [];
  ready.value = false;
  window.removeEventListener("message", wire);
}
/** 以隐藏的宿主适配器承接真实通信，页面不展示场景业务列表。 */
async function connect() {
  disconnect();
  const current = generation;
  error.value = "";
  try {
    const sdk = await loadScenario();
    await nextTick();
    if (disposed || current !== generation || !container.value) return;
    client.value = new sdk.ScenarioMessageClient({
      params: { taskId: "demo-task", itemId: "demo-item", mode: "annotation" },
      log: false,
      onMessage() {},
      onAnnotationActive() {},
    });
    window.addEventListener("message", wire);
    for (const [role, mount] of [
      ["label", container.value],
      ["property", propertyContainer.value],
    ] as const) {
      if (!mount) continue;
      const url = new URL(withBase("/scenario/panel.html"), location.origin);
      url.searchParams.set("type", role);
      const frame = client.value.createIframe(url.href, {
        type: role,
        container: mount,
        title: role === "label" ? "Demo 标签面板" : "Demo 属性面板",
      });
      // 观察 SDK 实际投递，包含内置收集协议和自动中继，保持原投递行为。
      const peer = frame.contentWindow;
      if (peer) {
        const originalPost = peer.postMessage.bind(peer);
        peer.postMessage = ((message: unknown, targetOrigin: string) => {
          sentText.value = JSON.stringify(message, null, 2);
          originalPost(message, targetOrigin);
        }) as typeof peer.postMessage;
      }
      frames.value = [...frames.value, frame];
    }
    record("切换平台面板", { panel: id.value, role: panel.value.role });
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : String(cause);
    record("加载失败", error.value);
  }
}
/** 发送输入载荷前校验 JSON，失败不投递。 */
function send() {
  try {
    const data: unknown = JSON.parse(payload.value);
    // 收集必须走 SDK 的完整握手流程，不能仅 post 一个业务载荷。
    if (type.value === "COLLECT_DATA") {
      if (
        !isRecord(data) ||
        typeof data.purpose !== "string" ||
        !data.purpose.trim()
      ) {
        throw new Error("purpose 必须是非空字符串");
      }
      void collect(data.purpose);
      return;
    }
    client.value?.post(type.value, data, { target: panel.value.role });
    record("宿主发往平台 " + type.value, data);
  } catch (cause) {
    record(
      "载荷解析失败",
      cause instanceof Error ? cause.message : String(cause),
    );
  }
}
/** 收集使用真实握手与回执，仅注册本面板声明的用途。 */
async function collect(purpose: string) {
  if (!client.value || busy.value) return;
  busy.value = true;
  try {
    const key = purpose.split("（")[0]!;
    record("发送 COLLECT_DATA", { purpose: key });
    const result = await client.value.collectData(key, {
      handshakeTimeout: 1000,
      receiptTimeout: 10000,
    });
    record(result.length ? "真实演练回执（未写入）" : "无参与者", result);
  } catch (cause) {
    record("收集失败", cause instanceof Error ? cause.message : String(cause));
  } finally {
    busy.value = false;
  }
}
onBeforeUnmount(() => {
  disposed = true;
  disconnect();
});
</script>
<template>
  <section class="platform-demo">
    <a-space wrap
      ><a-button :disabled="busy" @click="connect">{{
        client ? "重新加载面板" : "加载演练面板"
      }}</a-button
      ><a-tag :color="ready ? 'green' : 'default'">{{
        ready ? "已就绪" : "未就绪"
      }}</a-tag
      ><a-button
        v-for="purpose in panel.purposes"
        :key="purpose"
        :disabled="!ready || busy"
        @click="collect(purpose)"
        >{{ purpose }}</a-button
      ></a-space
    ><a-alert v-if="error" :message="error" type="error" />
    <div class="pd-panels">
      <section>
        <h3>Demo 标签面板</h3>
        <div ref="container" class="pd-frame"></div>
      </section>
      <section>
        <h3>Demo 属性面板</h3>
        <div ref="propertyContainer" class="pd-frame"></div>
      </section>
    </div>
    <div class="pd-panels">
      <a-form layout="vertical"
        ><a-form-item label="场景收到的消息"
          ><a-textarea
            :value="receivedText"
            readonly
            :auto-size="{ minRows: 8, maxRows: 16 }" /></a-form-item></a-form
      ><a-form layout="vertical"
        ><a-form-item label="场景发送的消息"
          ><a-textarea
            :value="sentText"
            readonly
            :auto-size="{ minRows: 8, maxRows: 16 }" /></a-form-item
      ></a-form>
    </div>
    <a-form layout="vertical" size="middle"
      ><a-form-item label="发送给平台的消息"
        ><a-select v-model:value="type" :options="inputOptions" /></a-form-item
      ><a-form-item label="参数（JSON，按当前面板契约填写）"
        ><a-textarea
          v-model:value="payload"
          :auto-size="{ minRows: 1, maxRows: 3 }" /></a-form-item
      ><a-button :disabled="!ready || busy" @click="send"
        >发送到平台</a-button
      ></a-form
    >
    <h3>调用与回执</h3>
    <pre v-for="(entry, index) in messages" :key="index" class="pd-log">{{
      entry
    }}</pre>
  </section>
</template>
<style scoped>
.platform-demo {
  min-width: 0;
}
.pd-panels {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 16px;
}
@media (max-width: 640px) {
  .pd-panels {
    grid-template-columns: minmax(0, 1fr);
  }
}
.pd-frame {
  margin: 16px 0;
  border: 1px solid var(--vp-c-divider);
  border-radius: 8px;
  overflow: hidden;
}
.pd-frame:deep(iframe) {
  display: block;
  border: 0;
  width: 100%;
  height: 460px;
}
.pd-log {
  max-height: 240px;
  overflow: auto;
  padding: 12px;
  background: var(--vp-code-block-bg);
  font-size: 0.75rem;
}
</style>
