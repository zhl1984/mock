<script setup lang="ts">
import {
  computed,
  onMounted,
  onBeforeUnmount,
  ref,
  shallowRef,
  watch,
} from "vue";
import { theme } from "ant-design-vue";
import {
  isRecord,
  loadPlatform,
  readAnnotations,
  type Annotation,
  type PlatformClient,
} from "./sdk";

const annotations = shallowRef<Annotation[]>([]);
const selected = ref("");
const note = ref("");
const opinion = ref("");
const error = ref("");
const dark = ref(false);
const ready = ref(false);
const role = ref("label");
const compact = ref(false);
const readOnly = ref(false);
let client: PlatformClient | undefined;
let disposed = false;
const panelTheme = computed(() => ({
  algorithm: dark.value ? theme.darkAlgorithm : theme.defaultAlgorithm,
}));
const title = computed(
  () =>
    ({
      label: "标签与对象",
      property: "对象属性",
      qc: "质检意见",
      "qc-history": "质检历史",
    })[role.value] || "演示面板",
);
const groups = computed(() =>
  [...new Set(annotations.value.map((item) => item.label))].map((label) => ({
    label,
    items: annotations.value.filter((item) => item.label === label),
  })),
);
const history = [
  { id: "demo-qc-1", annotationId: "1-1", description: "车辆边界需核对" },
  { id: "demo-qc-2", annotationId: "2-1", description: "行人存在遮挡" },
];

/** 以演示模型参与收集，不将简化字段冒充正式后端快照。 */
function collectDraft() {
  return {
    status: true,
    message: "仅收集，未保存",
    data: { demoObjects: annotations.value },
  };
}
/** 提交时校验对象备注，展示 status=false 的真实通信回执。 */
function collectSubmit() {
  const invalid = annotations.value.find((item) => !item.note.trim());
  if (invalid) {
    selected.value = invalid.annotationId;
    client?.postToPlatform("property", "DEMO_PROPERTY", invalid);
  }
  return {
    status: !invalid,
    message: invalid ? `${invalid.name} 的备注未填写` : "校验通过，未提交",
    data: { demoObjects: annotations.value },
  };
}
/** 质检意见独立收集；查看模式不注册处理器。 */
function collectQuality() {
  return {
    status: !!opinion.value.trim(),
    message: opinion.value.trim() ? "仅收集，未保存" : "请填写质检意见",
    data: { opinion: opinion.value },
  };
}
/** 选择后经场景中继更新属性面板，同时通知宿主定位。 */
function handleSelect(item: Annotation) {
  selected.value = item.annotationId;
  client?.activateAnnotation(item.annotationId);
  client?.postToPlatform("property", "DEMO_PROPERTY", item);
}
/** 属性输入通过真实平台间中继回传，再由标签通知场景更新快照。 */
function handleNote() {
  client?.postToPlatform("label", "DEMO_NOTE", {
    annotationId: selected.value,
    note: note.value,
  });
}
/** 查看历史通过约定消息交给宿主打开只读意见。 */
function handleHistory(record: (typeof history)[number]) {
  client?.activateAnnotation(record.annotationId);
  client?.post("OPEN_QUALITY_VIEW", record);
}
/** SDK 已验证窗口与来源；这里继续验证业务载荷再更新演示状态。 */
function handleMessage(message: { type: string; payload?: unknown }) {
  const payload = message.payload;
  if (!isRecord(payload)) return;
  if (message.type === "ANNOTATIONS_SYNC") {
    const list = readAnnotations(payload.annotations);
    if (list) annotations.value = list;
    const item = isRecord(payload.annotation) ? payload.annotation : undefined;
    if (payload.action === "active" && typeof item?.annotationId === "string")
      selected.value = item.annotationId;
    const current =
      annotations.value.find(
        (entry) => entry.annotationId === selected.value,
      ) || annotations.value[0];
    selected.value = current?.annotationId || "";
    client?.postToPlatform("property", "DEMO_PROPERTY", current || {});
  }
  if (message.type === "DEMO_PROPERTY") {
    selected.value =
      typeof payload.annotationId === "string" ? payload.annotationId : "";
    note.value = typeof payload.note === "string" ? payload.note : "";
  }
  if (
    message.type === "DEMO_NOTE" &&
    typeof payload.annotationId === "string" &&
    typeof payload.note === "string"
  ) {
    annotations.value = annotations.value.map((item) =>
      item.annotationId === payload.annotationId
        ? { ...item, note: String(payload.note) }
        : item,
    );
    client?.post("DEMO_SNAPSHOT", { annotations: annotations.value });
  }
  if (message.type === "PROPERTY_PANEL_READY") {
    client?.postToPlatform(
      "property",
      "DEMO_PROPERTY",
      annotations.value.find((item) => item.annotationId === selected.value) ||
        annotations.value[0] ||
        {},
    );
  }
}
/** 加载完成后才宣告业务就绪；卸载期间结束加载则不再创建实例。 */
onMounted(async () => {
  const params = new URLSearchParams(location.search);
  role.value = params.get("type") || "label";
  compact.value = params.get("template") === "compact";
  readOnly.value = params.get("mode") === "view";
  dark.value = params.get("theme") === "dark";
  try {
    const sdk = await loadPlatform();
    if (disposed) return;
    const collectHandlers: Record<
      string,
      () => { status: boolean; message: string; data: unknown }
    > = {};
    if (role.value === "label" && params.get("mode") !== "view") {
      collectHandlers["annotation-draft"] = collectDraft;
      collectHandlers["annotation-submit"] = collectSubmit;
    }
    if (role.value === "qc" && params.get("mode") !== "view")
      collectHandlers["quality-submit"] = collectQuality;
    client = new sdk.PlatformMessageClient({
      type: role.value,
      log: false,
      collectHandlers,
      onMessage: handleMessage,
      onContextChange(context) {
        dark.value = context.theme === "dark";
      },
    });
    ready.value = true;
    client.post("DEMO_PANEL_READY", { role: role.value });
    if (role.value === "label") client.post("LABEL_PANEL_READY", {});
    if (role.value === "property")
      client.postToPlatform("label", "PROPERTY_PANEL_READY", {});
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : String(cause);
  }
});
/** 页面导航和 iframe 移除均清理真实客户端监听。 */
onBeforeUnmount(() => {
  disposed = true;
  client?.destroy();
});
// iframe 有自己的文档根节点，同步主题变量而不影响宿主。
watch(dark, (value) =>
  document.documentElement.classList.toggle("dark", value),
);
</script>

<template>
  <a-config-provider :theme="panelTheme">
    <section class="scenario-panel" :class="{ 'sp-panel--dark': dark }">
      <div class="sp-heading">
        <strong>{{ title }}</strong
        ><a-tag :color="ready ? 'green' : 'default'">{{
          ready ? "已就绪" : "初始化"
        }}</a-tag>
      </div>
      <p class="sp-caption">
        本站演示数据 · {{ compact ? "紧凑模板" : "分组模板" }}
      </p>
      <a-alert v-if="error" type="error" :message="error" />
      <template v-if="role === 'label'">
        <a-empty v-if="!annotations.length" description="等待宿主同步标注" />
        <div v-for="group in groups" :key="group.label" class="sp-group">
          <a-tag color="blue">{{ group.label }}</a-tag>
          <a-button
            v-for="item in group.items"
            :key="item.annotationId"
            block
            :size="compact ? 'small' : 'middle'"
            :type="selected === item.annotationId ? 'primary' : 'default'"
            class="sp-object"
            @click="handleSelect(item)"
            >{{ item.name }} · {{ item.visible ? "可见" : "隐藏" }}</a-button
          >
        </div>
      </template>
      <a-form v-else-if="role === 'property'" layout="vertical" size="middle">
        <a-form-item label="当前标注"
          ><a-input :value="selected" disabled placeholder="从标签面板选择对象"
        /></a-form-item>
        <a-form-item label="备注（提交时必填）"
          ><a-textarea
            v-model:value="note"
            :disabled="!selected || readOnly"
            :auto-size="{ minRows: 1, maxRows: 3 }"
            @change="handleNote"
        /></a-form-item>
      </a-form>
      <a-form v-else-if="role === 'qc'" layout="vertical" size="middle"
        ><a-form-item label="质检意见（必填）"
          ><a-textarea
            v-model:value="opinion"
            :auto-size="{ minRows: 1, maxRows: 3 }" /></a-form-item
      ></a-form>
      <template v-else-if="role === 'qc-history'"
        ><a-button
          v-for="record in history"
          :key="record.id"
          block
          class="sp-object"
          @click="handleHistory(record)"
          >{{ record.description }}</a-button
        ></template
      >
    </section>
  </a-config-provider>
</template>

<style scoped>
.scenario-panel {
  min-height: 100vh;
  padding: 16px;
  background: var(--vp-c-bg);
  color: var(--vp-c-text-1);
  box-sizing: border-box;
}
.sp-panel--dark {
  background: #1b1b1f;
  color: #dfdfd6;
}
.sp-heading {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}
.sp-caption {
  color: var(--vp-c-text-2);
  font-size: 0.75rem;
  margin: 8px 0 16px;
}
.sp-group {
  margin-top: 16px;
}
.sp-object {
  margin-top: 8px;
  overflow: hidden;
  text-overflow: ellipsis;
}
</style>
