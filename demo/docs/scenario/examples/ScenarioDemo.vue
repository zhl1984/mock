<script setup lang="ts">
import { generateId } from "@/utils/id";
import {
  computed,
  onBeforeUnmount,
  onMounted,
  ref,
  shallowRef,
  watch,
} from "vue";
import { useData, withBase } from "vitepress";

import {
  initialAnnotations,
  isRecord,
  loadScenario,
  readAnnotations,
  type Annotation,
  type BusinessMessage,
  type ScenarioClient,
  type PanelType,
} from "./sdk";

const props = withDefaults(defineProps<{ variant?: "full" | "scene" }>(), {
  variant: "full",
});
const { isDark } = useData();
const fullscreen = ref(false);
const platformObservation = shallowRef<{ entry: string; payload: unknown }>({
  entry: "等待操作",
  payload: null,
});
const peers = new Set<Window>();
const labelContainer = ref<HTMLElement>();
const propertyContainer = ref<HTMLElement>();
const extraContainer = ref<HTMLElement>();
const client = shallowRef<ScenarioClient>();
const annotations = shallowRef(initialAnnotations());
const selected = ref("");
const taskId = ref("demo-task");
const itemId = ref("demo-item");
const mode = ref("annotation");
const labelTemplate = ref("grouped");
const propertyTemplate = ref("grouped");
const allowMultiple = ref(true);
const busy = ref(false);
const connecting = ref(false);
const logs = shallowRef<string[]>([]);
const readyPanels = shallowRef<string[]>([]);
const extraRole = ref<"qc" | "qc-history">("qc");
const qualityView = ref("");
const qualityViewOpen = ref(false);
const editorOpen = ref(false);
const editId = ref("");
const name = ref("");
const label = ref("车辆");
const note = ref("");
let extraIframe: HTMLIFrameElement | undefined;
let generation = 0;
let disposed = false;
const templateOptions = [
  { label: "分组模板", value: "grouped" },
  { label: "紧凑模板", value: "compact" },
];
const modeOptions = [
  { label: "标注", value: "annotation" },
  { label: "质检", value: "quality" },
  { label: "查看", value: "view" },
];
const labelOptions = [
  { label: "车辆", value: "车辆" },
  { label: "行人", value: "行人" },
];
const connected = computed(() => !!client.value);
const disabled = computed(
  () => !connected.value || busy.value || connecting.value,
);
const canCollect = computed(
  () => !disabled.value && readyPanels.value.includes("label"),
);
const canQuality = computed(
  () => !disabled.value && readyPanels.value.includes("qc"),
);
const resultText = computed(() => logs.value.join("\n\n"));
const observationText = computed(() =>
  JSON.stringify(platformObservation.value.payload, null, 2),
);
const extraOpen = ref(false);
const localTheme = ref(isDark.value ? "dark" : "light");
/** 同步动作统一记录通信参数，场景侧没有面板时也展示预期消费入口。 */
function sync(payload: Parameters<ScenarioClient["syncAnnotations"]>[0]) {
  record("发送 ANNOTATIONS_SYNC", payload);
  platformObservation.value = {
    entry: "registerMessageHandler：source=scenario，type=ANNOTATIONS_SYNC",
    payload,
  };
  client.value?.syncAnnotations(payload);
}
/** 同源且已登记窗口的原始协议回执也写入日志，拒绝其他页面噪声。 */
function handleWire(event: MessageEvent) {
  if (
    event.origin !== location.origin ||
    !peers.has(event.source as Window) ||
    !isRecord(event.data) ||
    event.data.channel !== "scenario-annotation"
  )
    return;
  record("接收 " + String(event.data.type), event.data);
}
/** 场景主题可以独立切换，通过真实消息更新已登记面板。 */
function handleTheme() {
  localTheme.value = localTheme.value === "dark" ? "light" : "dark";
  client.value?.setTheme(localTheme.value);
  record("发送 SCENARIO_CONTEXT", { theme: localTheme.value, locale: "zh-CN" });
  platformObservation.value = {
    entry: "onContextChange / SCENARIO_CONTEXT",
    payload: { theme: localTheme.value, locale: "zh-CN" },
  };
}

/** 有界日志保留原回执，让读者区分通信成功、校验失败与业务写入。 */
function record(title: string, value?: unknown) {
  console.log("[Scenario Demo] " + title, value ?? "");
  logs.value = [
    `${new Date().toLocaleTimeString()} · ${title}${value === undefined ? "" : "\n" + JSON.stringify(value, null, 2)}`,
    ...logs.value,
  ].slice(0, 12);
}
/** 全量状态由宿主管理；面板就绪及重连后均读取最新快照。 */
function handleSync() {
  sync({
    action: "sync",
    annotations: annotations.value,
  });
}
/** 限定角色参数，演示 iframe 始终使用同源站点入口。 */
function createPanel(role: PanelType, container: HTMLElement) {
  const url = new URL(withBase("/scenario/panel.html"), location.origin);
  const template =
    role === "property" ? propertyTemplate.value : labelTemplate.value;
  for (const [key, value] of Object.entries({
    type: role,
    taskId: taskId.value,
    itemId: itemId.value,
    mode: mode.value,
    template,
  }))
    url.searchParams.set(key, value);
  record("创建面板", { type: role, url: url.href });
  const frame = client.value!.createIframe(url.href, {
    type: role,
    container,
    title: `演示 ${role} 面板`,
  });
  if (frame?.contentWindow) peers.add(frame.contentWindow);
  return frame;
}
/** 只接收经 SDK 校验的业务消息，再校验演示数据字段。 */
function handleMessage(message: BusinessMessage) {
  if (message.type === "LABEL_PANEL_READY") handleSync();
  if (
    message.type === "DEMO_PANEL_READY" &&
    isRecord(message.payload) &&
    typeof message.payload.role === "string"
  ) {
    readyPanels.value = [
      ...new Set([...readyPanels.value, message.payload.role]),
    ];
    client.value?.setTheme(localTheme.value);
    record("面板业务就绪", message.payload);
  }
  if (message.type === "DEMO_SNAPSHOT" && isRecord(message.payload)) {
    const list = readAnnotations(message.payload.annotations);
    if (list) annotations.value = list;
  }
  if (
    message.type === "OPEN_QUALITY_VIEW" &&
    isRecord(message.payload) &&
    typeof message.payload.description === "string"
  ) {
    qualityView.value = message.payload.description;
    qualityViewOpen.value = true;
    record("查看历史意见", message.payload);
  }
}
/** 断开先注销 SDK 再清空登记状态，重连与离页共用同一清理入口。 */
function handleDisconnect() {
  generation += 1;
  client.value?.destroy();
  client.value = undefined;
  platformObservation.value = {
    entry: "客户端已断开，无面板监听",
    payload: null,
  };
  peers.clear();
  extraIframe = undefined;
  extraOpen.value = false;
  readyPanels.value = [];
  connecting.value = false;
}
/** 异步产物加载使用代次校验，防止离页或连续连接后遗留实例。 */
async function handleConnect() {
  handleDisconnect();
  const current = generation;
  connecting.value = true;
  annotations.value = initialAnnotations();
  selected.value = "";
  try {
    const sdk = await loadScenario();
    if (disposed || current !== generation) return;
    client.value = new sdk.ScenarioMessageClient({
      params: { taskId: taskId.value, itemId: itemId.value, mode: mode.value },
      log: false,
      onMessage: handleMessage,
      onAnnotationActive(id) {
        selected.value = id || "";
      },
    });
    if (!labelContainer.value || !propertyContainer.value)
      throw new Error("演示容器未挂载");
    if (props.variant === "full") {
      createPanel("label", labelContainer.value);
      createPanel("property", propertyContainer.value);
    } else {
      readyPanels.value = ["label", "qc"];
    }
    record(
      props.variant === "full"
        ? "客户端已连接，等待面板就绪"
        : "场景侧已连接，未创建平台面板",
    );
  } catch (cause) {
    handleDisconnect();
    record(
      "连接失败，可重新连接",
      cause instanceof Error ? cause.message : String(cause),
    );
  } finally {
    if (current === generation) connecting.value = false;
  }
}
/** 激活动作携带单条数据和当前快照，便于观察面板高亮。 */
function handleActivate(item: Annotation) {
  selected.value = item.annotationId;
  sync({
    action: "active",
    annotation: item,
    annotations: annotations.value,
  });
}
/** 本地显隐仅改变演示绘制状态，不调用业务接口。 */
function handleVisibility(item: Annotation) {
  const updated = { ...item, visible: !item.visible };
  annotations.value = annotations.value.map((entry) =>
    entry.annotationId === item.annotationId ? updated : entry,
  );
  sync({
    action: "update",
    annotation: updated,
    annotations: annotations.value,
  });
}
/** 确认删除后发送删除前数据，同时携带最新全量快照。 */
function handleRemove(item: Annotation) {
  annotations.value = annotations.value.filter(
    (entry) => entry.annotationId !== item.annotationId,
  );
  sync({
    action: "delete",
    annotation: item,
    annotations: annotations.value,
  });
  if (selected.value === item.annotationId) selected.value = "";
}
/** 新建与编辑复用小表单，草稿与当前列表分离。 */
function handleEdit(item?: Annotation) {
  record(item ? "打开编辑标注" : "打开新建标注", item ?? {});
  platformObservation.value = {
    entry: "表单草稿仅在场景本地，确认后才发送 ANNOTATIONS_SYNC",
    payload: item ?? {},
  };
  editId.value = item?.annotationId || "";
  name.value = item?.name || "新标注";
  label.value = item?.label || "车辆";
  note.value = item?.note || "";
  editorOpen.value = true;
}
/** 不覆盖已有关系；单标注策略仅限制后续相同标签的新建。 */
function handleSaveEdit() {
  if (!name.value.trim()) return;
  if (
    !editId.value &&
    !allowMultiple.value &&
    annotations.value.some((item) => item.label === label.value)
  ) {
    record("当前单标注策略已存在同类对象，请切换策略或编辑已有标注");
    return;
  }
  const item: Annotation = {
    annotationId: editId.value || generateId(),
    name: name.value.trim(),
    label: label.value,
    note: note.value,
    visible:
      annotations.value.find((entry) => entry.annotationId === editId.value)
        ?.visible ?? true,
  };
  annotations.value = editId.value
    ? annotations.value.map((entry) =>
        entry.annotationId === editId.value ? item : entry,
      )
    : [...annotations.value, item];
  sync({
    action: editId.value ? "update" : "add",
    annotation: item,
    annotations: annotations.value,
  });
  editorOpen.value = false;
}
/** 所有写入按钮仅执行真实收集，保留 status/message/data，不伪报保存成功。 */
async function handleCollect(purpose: string) {
  if (!client.value || busy.value) return;
  busy.value = true;
  record("发送 COLLECT_DATA", { purpose });
  platformObservation.value = {
    entry: `registerCollector("${purpose}", handler)；无参与面板时结果为空`,
    payload: { purpose },
  };
  try {
    const results = await client.value.collectData(purpose, {
      handshakeTimeout: 1000,
      receiptTimeout: 10000,
    });
    record(
      results.length
        ? `${purpose} · 仅收集，未写入`
        : "没有参与面板，未执行写入",
      results,
    );
  } catch (cause) {
    record("收集失败", cause instanceof Error ? cause.message : String(cause));
  } finally {
    busy.value = false;
  }
}
/** 切换额外面板先注销旧 iframe，保留原标签与属性面板。 */
function handleOpenExtra(role: "qc" | "qc-history") {
  if (!client.value || !extraContainer.value) return;
  if (props.variant === "scene") {
    record("面板创建参数预览", { type: role, mode: mode.value });
    platformObservation.value = {
      entry: "面板初始化后发送业务 ready；此处未创建平台",
      payload: { type: role },
    };
    return;
  }
  if (extraIframe) {
    if (extraIframe.contentWindow) peers.delete(extraIframe.contentWindow);
    client.value.removeIframe(extraIframe);
  }
  readyPanels.value = readyPanels.value.filter(
    (entry) => entry !== "qc" && entry !== "qc-history",
  );
  extraOpen.value = true;
  extraRole.value = role;
  extraIframe = createPanel(role, extraContainer.value);
}
/** 手动关闭也同步清理 SDK 登记，避免下一次收集等待旧窗口。 */
function handleCloseExtra() {
  extraOpen.value = false;
  if (extraIframe) {
    if (extraIframe.contentWindow) peers.delete(extraIframe.contentWindow);
    client.value?.removeIframe(extraIframe);
  }
  record("关闭额外面板");
  extraIframe = undefined;
  readyPanels.value = readyPanels.value.filter(
    (entry) => entry !== "qc" && entry !== "qc-history",
  );
}
/** 审核只展示约定参数，与质检意见收集分开。 */
function handleReview(result: "APPROVED" | "REJECTED" = "APPROVED") {
  platformObservation.value = {
    entry: "审核是 API 调用，不经过平台消息监听；此处仅输出参数",
    payload: { reviewResult: result },
  };
  record("审核参数预览，未请求接口", {
    taskId: taskId.value,
    itemId: itemId.value,
    reviewResult: result,
    ...(result === "REJECTED"
      ? { reason: "标注需要修改", feedbackType: "MUST_FIX" }
      : {}),
  });
}
/** 主题后续变化通过真实上下文广播；面板初始就绪也会补发。 */
watch(isDark, (value) => client.value?.setTheme(value ? "dark" : "light"));
onMounted(() => {
  window.addEventListener("pagehide", handleDisconnect);
  window.addEventListener("message", handleWire);
});
/** 页面离开清理监听、面板和未完成等待，异步加载结束不会重建。 */
onBeforeUnmount(() => {
  disposed = true;
  window.removeEventListener("pagehide", handleDisconnect);
  window.removeEventListener("message", handleWire);
  handleDisconnect();
});
</script>

<template>
  <section
    class="scenario-demo"
    :class="{ 'sd-demo--fullscreen': fullscreen }"
    @keydown.esc="fullscreen = false"
  >
    <div class="sd-result-heading">
      <strong>{{
        variant === "scene" ? "场景侧业务演示" : "场景与平台联调"
      }}</strong
      ><a-button @click="fullscreen = !fullscreen">{{
        fullscreen ? "退出全屏" : "全屏"
      }}</a-button>
    </div>
    <details class="sd-config" open>
      <summary>连接与模板配置</summary>
      <a-form layout="vertical" size="middle" class="sd-form">
        <a-form-item label="任务 ID"
          ><a-input v-model:value="taskId" :disabled="connected"
        /></a-form-item>
        <a-form-item label="样本 ID"
          ><a-input v-model:value="itemId" :disabled="connected"
        /></a-form-item>
        <a-form-item label="模式"
          ><a-select
            v-model:value="mode"
            :options="modeOptions"
            :disabled="connected"
        /></a-form-item>
        <a-form-item v-if="variant === 'full'" label="标签模板"
          ><a-select
            v-model:value="labelTemplate"
            :options="templateOptions"
            :disabled="connected"
        /></a-form-item>
        <a-form-item v-if="variant === 'full'" label="属性模板"
          ><a-select
            v-model:value="propertyTemplate"
            :options="templateOptions"
            :disabled="connected"
        /></a-form-item>
        <a-form-item label="同类对象新增策略"
          ><a-switch
            v-model:checked="allowMultiple"
            checked-children="允许多个"
            un-checked-children="单个"
        /></a-form-item>
      </a-form>
      <a-space wrap
        ><a-button
          type="primary"
          :loading="connecting"
          :disabled="busy || !taskId.trim() || !itemId.trim()"
          @click="handleConnect"
          >{{
            connected
              ? "重新连接"
              : variant === "scene"
                ? "启动场景"
                : "连接演示面板"
          }}</a-button
        ><a-button :disabled="!connected || busy" @click="handleDisconnect"
          >断开</a-button
        ><a-tag :color="connected ? 'green' : 'default'">{{
          connected ? "已连接" : "未连接"
        }}</a-tag></a-space
      >
    </details>
    <div class="sd-toolbar">
      <a-space wrap>
        <a-button :disabled="disabled" @click="handleTheme">切换主题</a-button>
        <a-button
          :disabled="disabled || mode === 'view'"
          @click="handleReview()"
          >通过质检</a-button
        >
        <a-button
          :disabled="disabled || mode === 'view'"
          @click="handleReview('REJECTED')"
          >驳回质检</a-button
        >
        <a-button :disabled="disabled || mode === 'view'" @click="handleEdit()"
          >新建标注</a-button
        ><a-button :disabled="disabled" @click="handleSync">全量同步</a-button>
        <a-button
          :disabled="!canCollect || mode === 'view'"
          :loading="busy"
          @click="handleCollect('annotation-draft')"
          >暂存收集</a-button
        ><a-button
          :disabled="!canCollect || mode === 'view'"
          @click="handleCollect('annotation-submit')"
          >提交收集</a-button
        >
        <a-button
          :disabled="disabled || mode === 'view'"
          @click="handleOpenExtra('qc')"
          >质检面板</a-button
        ><a-button :disabled="disabled" @click="handleOpenExtra('qc-history')"
          >质检历史</a-button
        >
        <a-button
          v-if="variant === 'scene'"
          :disabled="disabled || mode === 'view'"
          @click="handleCollect('quality-submit')"
          >质检收集</a-button
        >
      </a-space>
    </div>
    <div class="sd-learning-layout">
      <div class="sd-workspace">
        <section class="sd-canvas">
          <strong>场景标注 · {{ annotations.length }}</strong>

          <a-empty v-if="!annotations.length" description="暂无标注" />
          <article
            v-for="item in annotations"
            :key="item.annotationId"
            class="sd-annotation"
            :class="{ 'sd-annotation--active': selected === item.annotationId }"
          >
            <a-button
              type="link"
              :disabled="disabled"
              @click="handleActivate(item)"
              >{{ item.name }}</a-button
            ><a-tag>{{ item.label }}</a-tag>
            <a-space wrap size="small"
              ><a-button
                size="small"
                :disabled="disabled"
                @click="handleVisibility(item)"
                >{{ item.visible ? "隐藏" : "显示" }}</a-button
              ><a-button
                size="small"
                :disabled="disabled || mode === 'view'"
                @click="handleEdit(item)"
                >编辑</a-button
              ><a-popconfirm
                title="确认删除该演示标注？"
                ok-text="确认"
                cancel-text="取消"
                :ok-button-props="{ danger: true }"
                @confirm="handleRemove(item)"
                ><a-button
                  size="small"
                  danger
                  :disabled="disabled || mode === 'view'"
                  >删除</a-button
                ></a-popconfirm
              ></a-space
            >
          </article>
        </section>
        <div
          v-show="variant === 'full'"
          ref="propertyContainer"
          class="sd-panel-host"
          aria-label="属性面板容器"
        ></div>
        <div
          v-show="variant === 'full'"
          ref="labelContainer"
          class="sd-panel-host"
          aria-label="标签面板容器"
        ></div>
      </div>
    </div>
    <a-modal
      v-model:open="extraOpen"
      :z-index="1200"
      :title="extraRole === 'qc' ? '质检意见' : '质检历史'"
      :width="800"
      :footer="null"
      :destroy-on-close="false"
      :force-render="true"
      centered
      @cancel="handleCloseExtra"
    >
      <section class="sd-extra">
        <div class="sd-extra-toolbar">
          <strong>{{ extraRole === "qc" ? "质检意见" : "历史记录" }}</strong
          ><a-space wrap
            ><a-button
              :disabled="!canQuality || mode === 'view'"
              @click="handleCollect('quality-submit')"
              >质检收集</a-button
            ><a-button
              :disabled="disabled || mode === 'view'"
              @click="handleReview()"
              >审核参数</a-button
            ><a-button :disabled="disabled" @click="handleCloseExtra"
              >关闭面板</a-button
            ></a-space
          >
        </div>
        <div ref="extraContainer" class="sd-extra-host"></div>
        <p v-if="qualityView" class="sd-caption">历史意见：{{ qualityView }}</p>
      </section>
    </a-modal>
    <section v-if="variant === 'scene'" class="sd-observation">
      <strong>平台侧预期监听（非真实回执）</strong>
      <p>{{ platformObservation.entry }}</p>
      <pre>{{ observationText }}</pre>
    </section>
    <div class="sd-result-heading">
      <strong>调用与回执</strong
      ><a-button size="small" @click="logs = []">清空</a-button>
    </div>
    <pre class="sd-results" aria-live="polite">{{
      resultText || "连接面板后开始操作，结果保留最近 12 条。"
    }}</pre>
    <a-modal
      v-model:open="qualityViewOpen"
      title="历史质检意见 · 只读"
      :footer="null"
      centered
      ><p>{{ qualityView }}</p></a-modal
    >
    <a-modal
      v-model:open="editorOpen"
      :title="editId ? '编辑演示标注' : '新建演示标注'"
      centered
      ok-text="确认"
      cancel-text="取消"
      :ok-button-props="{ disabled: !name.trim() }"
      @ok="handleSaveEdit"
      ><a-form layout="vertical" size="middle"
        ><a-form-item label="名称" required
          ><a-input v-model:value="name" /></a-form-item
        ><a-form-item label="标签"
          ><a-select
            v-model:value="label"
            :options="labelOptions" /></a-form-item
        ><a-form-item label="备注"
          ><a-textarea
            v-model:value="note"
            :auto-size="{ minRows: 1, maxRows: 3 }" /></a-form-item></a-form
    ></a-modal>
  </section>
</template>

<style scoped>
.scenario-demo {
  --sd-border: var(--vp-c-divider);
  border: 1px solid var(--sd-border);
  border-radius: 8px;
  padding: 16px;
}
.sd-config {
  margin: 16px 0;
}
.sd-config summary {
  cursor: pointer;
  font-weight: 600;
  margin-bottom: 16px;
}
.sd-form {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0 12px;
}
.sd-toolbar {
  padding: 16px 0;
  border-top: 1px solid var(--sd-border);
}
.sd-learning-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 16px;
  align-items: start;
}
.sd-demo--fullscreen {
  position: fixed;
  inset: 16px;
  z-index: 1050;
  overflow: auto;
  background: var(--vp-c-bg);
}
.sd-observation {
  margin-top: 16px;
  padding: 12px;
  border: 1px solid var(--sd-border);
  border-radius: 8px;
}
.sd-observation pre {
  max-height: 240px;
  overflow: auto;
  font-size: 0.75rem;
}
.sd-workspace {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}
.sd-canvas,
.sd-panel-host,
.sd-extra {
  border: 1px solid var(--sd-border);
  border-radius: 8px;
  min-width: 0;
  overflow: hidden;
}
.sd-canvas {
  grid-column: 1 / -1;
  padding: 12px;
}
.sd-panel-host {
  min-height: 360px;
  background: var(--vp-c-bg);
}
.sd-panel-host:deep(iframe) {
  border: 0;
  width: 100%;
  height: 360px;
  display: block;
}
.sd-annotation {
  border: 1px solid var(--sd-border);
  border-radius: 8px;
  padding: 8px;
  margin: 10px 0;
}
.sd-annotation--active {
  border-color: var(--vp-c-brand-1);
  background: var(--vp-c-brand-soft);
}
.sd-caption {
  color: var(--vp-c-text-2);
  font-size: 0.75rem;
}
.sd-extra {
  margin-top: 16px;
}
.sd-extra-toolbar {
  padding: 12px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
.sd-extra-host:deep(iframe) {
  border: 0;
  width: 100%;
  height: 200px;
  display: block;
}
.sd-result-heading {
  display: flex;
  justify-content: space-between;
  margin: 16px 0 8px;
}
.sd-results {
  max-height: 320px;
  overflow: auto;
  font-size: 0.75rem;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  padding: 12px;
  background: var(--vp-code-block-bg);
  border-radius: 8px;
}
@media (max-width: 1100px) {
  .sd-learning-layout {
    grid-template-columns: 1fr;
  }
  .sd-workspace {
    grid-template-columns: 1fr 1fr;
  }
  .sd-canvas {
    grid-column: 1 / -1;
  }
}
@media (max-width: 640px) {
  .sd-form,
  .sd-workspace {
    grid-template-columns: 1fr;
  }
}
</style>
