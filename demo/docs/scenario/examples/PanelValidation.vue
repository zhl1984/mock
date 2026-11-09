<script setup lang="ts">
import {
  computed,
  onBeforeUnmount,
  onMounted,
  ref,
  shallowRef,
  watch,
} from "vue";
import {
  initialAnnotations,
  isRecord,
  loadScenario,
  type Annotation,
  type PanelType,
  type ScenarioClient,
} from "./sdk";
import { platformOptions, readEvent } from "./panelValidation";
import ValidationPanel from "./ValidationPanel.vue";
import ValidationSceneActions from "./ValidationSceneActions.vue";
import { useValidationDraft } from "./useValidationDraft";

const client = shallowRef<ScenarioClient>();
const panels = shallowRef<{ id: number; platform: PanelType }[]>([
  { id: 1, platform: "label" },
]);
const annotations = shallowRef(initialAnnotations());
const selected = ref("");
const theme = ref("light");
const frames = new Set<HTMLIFrameElement>();
// 请求关联实际窗口，不广播回执，也不缓存运行中的请求。
const requests = shallowRef<
  { id: string; type: string; source: string; frame: HTMLIFrameElement }[]
>([]);
const replyId = ref("");
const replyOptions = computed(() => [
  { label: "普通事件（不回复请求）", value: "" },
  ...requests.value.map((request) => ({
    label: `${request.type} · ${request.source} · ${request.id}`,
    value: request.id,
  })),
]);
const logs = shallowRef<string[]>([]);
const eventType = ref("CUSTOM_EVENT");
const customType = ref("CUSTOM_EVENT");
const payload = ref('{"value":1}');
const target = ref("platform");
const busy = ref(false);
const connecting = ref(false);
const error = ref("");
useValidationDraft("scene", {
  panels,
  annotations,
  selected,
  theme,
  eventType,
  customType,
  payload,
  target,
});
let nextId = 2;
let generation = 0;
let disposed = false;
const logText = computed(() => logs.value.join("\n\n"));
const targetOptions = [
  { label: "广播全部面板", value: "platform" },
  ...platformOptions,
];
const eventOptions = [
  "CUSTOM_EVENT",
  "SCENARIO_CONTEXT",
  "ANNOTATIONS_SYNC",
  "COLLECT_DATA",
].map((value) => ({ label: value, value }));
const disabled = computed(
  () => !client.value || busy.value || connecting.value,
);

/** 切换事件恢复合法示例；自定义事件名称仍允许独立编辑。 */
watch(
  eventType,
  (value) => {
    const defaults: Record<string, unknown> = {
      CUSTOM_EVENT: { value: 1 },
      SCENARIO_CONTEXT: { theme: "light", locale: "zh-CN" },
      ANNOTATIONS_SYNC: { action: "sync", annotations: initialAnnotations() },
      COLLECT_DATA: { purpose: "annotation-draft" },
    };
    payload.value = JSON.stringify(defaults[value], null, 2);
  },
  { flush: "sync" },
);

/** 有界保留真实操作与回执，同时供开发者从控制台检查完整对象。 */
function record(title: string, data: unknown) {
  console.log("[Panel Validation] " + title, data);
  logs.value = [
    `${new Date().toLocaleTimeString()} · ${title}\n${JSON.stringify(data, null, 2)}`,
    ...logs.value,
  ].slice(0, 30);
}

/** 只接受已登记且同源的真实平台协议消息，包含 SDK 内部收集回执。 */
function handleWire(event: MessageEvent) {
  if (
    event.origin !== location.origin ||
    ![...frames].some((frame) => frame.contentWindow === event.source) ||
    !isRecord(event.data) ||
    event.data.channel !== "scenario-annotation" ||
    event.data.protocolVersion !== "1.0"
  )
    return;
  record("场景收到 " + String(event.data.type), event.data);
  const message = event.data;
  const frame = [...frames].find(
    (value) => value.contentWindow === event.source,
  );
  // 协议收集与握手继续由 SDK 处理，只保留业务请求供手动回复。
  if (
    frame &&
    message.target === "scenario" &&
    typeof message.receiptId === "string" &&
    typeof message.handshakeId === "string" &&
    typeof message.source === "string" &&
    typeof message.type === "string" &&
    !["COLLECT_DATA", "RECEIPT_HANDSHAKE", "RECEIPT_RESULT"].includes(
      message.type,
    )
  ) {
    requests.value = [
      ...requests.value.filter((value) => value.id !== message.receiptId),
      {
        id: message.receiptId,
        type: message.type,
        source: message.source,
        frame,
      },
    ].slice(-30);
  }
}

/** 子面板维护窗口生命周期，父级只登记观察范围。 */
function handleRegister(frame: HTMLIFrameElement, added: boolean) {
  if (added) frames.add(frame);
  else {
    frames.delete(frame);
    requests.value = requests.value.filter(
      (request) => request.frame !== frame,
    );
    if (!requests.value.some((request) => request.id === replyId.value))
      replyId.value = "";
  }
}

/** 增加空草稿不会自动加载任意业务页面。 */
function handleAdd(platform: PanelType = "label") {
  // 恢复缓存后，新卡片不能复用已有卡片 ID 和对应草稿。
  nextId = Math.max(nextId, ...panels.value.map((panel) => panel.id + 1));
  panels.value = [...panels.value, { id: nextId++, platform }];
}

/** 移除卡片由其卸载钩子注销 SDK 中的对应窗口。 */
function handleRemove(id: number) {
  panels.value = panels.value.filter((value) => value.id !== id);
  try {
    // 移除卡片同时清除其草稿，避免刷新后复用 ID 恢复已删除地址。
    sessionStorage.removeItem(`scenario-panel-validation:v1:panel-${id}`);
  } catch (cause) {
    console.warn("验证面板草稿清理失败", cause);
  }
}

/** 加载真实 SDK；代次校验阻止离页或重试后的过期初始化。 */
async function handleConnect() {
  if (connecting.value || client.value) return;
  const current = ++generation;
  connecting.value = true;
  error.value = "";
  try {
    const sdk = await loadScenario();
    if (disposed || current !== generation) return;
    client.value = new sdk.ScenarioMessageClient({
      params: { taskId: "demo-task", itemId: "demo-item", mode: "annotation" },
      log: false,
      // 原始消息统一由已登记窗口监听记录，避免业务回调重复记日志。
      onMessage() {},
      onAnnotationActive(id) {
        selected.value = id || "";
      },
      onAnnotationsRemove(ids) {
        if (!Array.isArray(ids)) return;
        // 平台删除由 SDK 校验来源后送达，只更新本地快照，避免循环广播。
        annotations.value = annotations.value.filter(
          (item) => !ids.includes(item.annotationId),
        );
        if (ids.includes(selected.value)) selected.value = "";
      },
    });
    // 会话恢复的主题同步至新 SDK，保证随后手动加载的面板上下文一致。
    client.value.setTheme(theme.value);
    record("场景客户端已连接", { taskId: "demo-task", itemId: "demo-item" });
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : String(cause);
    record("连接失败，可重试", error.value);
  } finally {
    if (current === generation) connecting.value = false;
  }
}

/** 内置标注操作使用 SDK 专用入口，保留最新快照及具体动作。 */
function handleSync(data: {
  action: string;
  annotation?: Annotation;
  annotations: Annotation[];
}) {
  if (disabled.value) return;
  client.value?.syncAnnotations(data);
  record("发送 ANNOTATIONS_SYNC", data);
}

/** 主题通过 SDK 更新上下文，后续创建的面板也获得最新主题。 */
function handleTheme() {
  if (disabled.value) return;
  theme.value = theme.value === "light" ? "dark" : "light";
  client.value?.setTheme(theme.value);
  record("发送 SCENARIO_CONTEXT", { theme: theme.value, locale: "zh-CN" });
}

/** 审核沿用场景 Demo 的参数预览，不伪造通信或执行真实业务写入。 */
function handleReview(reviewResult: "APPROVED" | "REJECTED") {
  record("审核参数预览，未请求接口", {
    taskId: "demo-task",
    itemId: "demo-item",
    reviewResult,
    ...(reviewResult === "REJECTED"
      ? { reason: "标注需要修改", feedbackType: "MUST_FIX" }
      : {}),
  });
}

/** 三种内置用途和自定义用途共用真实握手，收集期间锁定冲突操作。 */
async function handleCollect(purpose: string) {
  if (disabled.value || !client.value) return;
  busy.value = true;
  error.value = "";
  record("发起收集（广播全部面板）", { purpose });
  try {
    const results = await client.value.collectData(purpose, {
      handshakeTimeout: 1000,
      receiptTimeout: 10000,
    });
    if (!disposed)
      record(
        results.length ? "收集结果（未执行保存）" : "无参与者（未执行保存）",
        results,
      );
  } catch (cause) {
    if (!disposed) {
      error.value = cause instanceof Error ? cause.message : String(cause);
      record("收集失败", error.value);
    }
  } finally {
    busy.value = false;
  }
}

/** 普通事件按 target 投递；收集必须调用 SDK 握手，保持真实参与者结果。 */
async function handleSend() {
  if (disabled.value || !client.value) return;
  error.value = "";
  try {
    const reply = requests.value.find(
      (request) => request.id === replyId.value,
    );
    if (replyId.value && !reply) throw new Error("请求已失效，请重新选择");
    const event = readEvent(
      reply
        ? reply.type
        : eventType.value === "CUSTOM_EVENT"
          ? customType.value
          : eventType.value,
      payload.value,
    );
    if (!frames.size) throw new Error("请先加载至少一个验证面板");
    if (reply) {
      if (!frames.has(reply.frame) || !reply.frame.contentWindow)
        throw new Error("请求面板已移除");
      // 回复复用 receiptId，不携带 handshakeId，避免再次启动请求握手。
      const message = {
        channel: "scenario-annotation",
        protocolVersion: "1.0",
        source: "scenario",
        target: reply.source,
        type: reply.type,
        payload: event.payload,
        receiptId: reply.id,
      };
      reply.frame.contentWindow.postMessage(message, location.origin);
      record("场景回复（不代表业务成功）", message);
      requests.value = requests.value.filter((request) => request !== reply);
      replyId.value = "";
    } else if (event.type === "COLLECT_DATA" && isRecord(event.payload)) {
      await handleCollect(String(event.payload.purpose).trim());
    } else {
      client.value.post(event.type, event.payload, { target: target.value });
      record("场景发出（不代表业务成功）", {
        channel: "scenario-annotation",
        protocolVersion: "1.0",
        source: "scenario",
        ...event,
        target: target.value,
      });
    }
  } catch (cause) {
    if (disposed) return;
    error.value = cause instanceof Error ? cause.message : String(cause);
    record("发送 / 收集失败", error.value);
  } finally {
    busy.value = false;
  }
}

/** 离页销毁 iframe、等待请求与所有宿主监听，异步加载不再创建客户端。 */
function dispose() {
  disposed = true;
  generation++;
  client.value?.destroy();
  client.value = undefined;
  frames.clear();
  requests.value = [];
  replyId.value = "";
  window.removeEventListener("message", handleWire);
  window.removeEventListener("pagehide", dispose);
}
onMounted(() => {
  window.addEventListener("message", handleWire);
  window.addEventListener("pagehide", dispose);
  void handleConnect();
});
onBeforeUnmount(dispose);
</script>

<template>
  <section class="panel-validation">
    <a-card class="pv-events" title="场景通信事件" size="small">
      <ValidationSceneActions
        v-model:annotations="annotations"
        v-model:selected="selected"
        :disabled="disabled"
        @sync="handleSync"
        @theme="handleTheme"
        @collect="handleCollect"
        @panel="handleAdd"
        @review="handleReview"
      />
      <a-divider>原始事件 / 自定义事件</a-divider>
      <a-form layout="vertical" size="middle">
        <a-form-item label="回复请求">
          <a-select
            v-model:value="replyId"
            :options="replyOptions"
            :disabled="busy"
          />
        </a-form-item>
        <a-form-item label="事件"
          ><a-select
            v-model:value="eventType"
            :options="eventOptions"
            :disabled="busy"
        /></a-form-item>
        <a-form-item
          v-if="eventType === 'CUSTOM_EVENT'"
          label="自定义事件名称"
          required
          ><a-input v-model:value="customType" :disabled="busy"
        /></a-form-item>
        <a-form-item v-if="eventType !== 'COLLECT_DATA'" label="target"
          ><a-select
            v-model:value="target"
            :options="targetOptions"
            :disabled="busy"
        /></a-form-item>
        <a-form-item
          label="payload JSON"
          :validate-status="error ? 'error' : undefined"
          :help="error"
        >
          <a-textarea
            v-model:value="payload"
            :disabled="busy"
            :auto-size="{ minRows: 1, maxRows: 3 }"
          />
        </a-form-item>
        <a-space wrap>
          <a-button
            type="primary"
            :disabled="disabled"
            :loading="busy"
            @click="handleSend"
            >发送 / 收集</a-button
          >
          <a-button v-if="!client" :loading="connecting" @click="handleConnect"
            >重试连接</a-button
          >
          <a-button :disabled="busy || connecting" @click="handleAdd()"
            >增加面板</a-button
          >
        </a-space>
      </a-form>
      <p class="pv-note">
        COLLECT_DATA 使用真实握手并广播所有面板，不调用保存接口。同一 platform
        的多个面板会同时接收该身份的事件。
      </p>
    </a-card>
    <div class="pv-panels">
      <ValidationPanel
        v-for="panel in panels"
        :id="panel.id"
        :key="panel.id"
        :initial-platform="panel.platform"
        :client="client"
        :busy="busy || connecting"
        @remove="handleRemove(panel.id)"
        @record="record"
        @register="handleRegister"
      />
    </div>
    <a-card
      class="pv-records"
      title="真实收发与操作记录（最近 30 条）"
      size="small"
    >
      <template #extra><a-button @click="logs = []">清空</a-button></template>
      <pre class="pv-log" aria-live="polite">{{ logText || "等待通信" }}</pre>
    </a-card>
  </section>
</template>

<style scoped>
.panel-validation {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 16px;
}
/* 操作表单保持紧凑，不随宽屏或 iframe 高度被拉伸。 */
.pv-events {
  flex: 0 1 420px;
  min-width: 0;
  max-width: 100%;
}
/* 卡片共用父级换行流，额外面板可以自然排到下一行。 */
.pv-panels {
  display: contents;
}
.pv-panels > :deep(.validation-panel) {
  flex: 1 1 400px;
  max-width: min(100%, 720px);
}
.pv-records {
  flex: 0 0 100%;
  min-width: 0;
}
.pv-note {
  color: var(--vp-c-text-2);
}
.pv-log {
  max-height: 360px;
  overflow: auto;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  font-size: 0.75rem;
}
</style>
