<script setup lang="ts">
import { computed, inject, ref, watch } from "vue";
import { useRoute, useRouter, onBeforeRouteLeave } from "vue-router";
import { message, Modal } from "ant-design-vue";
import {
  ArrowLeftOutlined,
  UndoOutlined,
  RedoOutlined,
  EyeOutlined,
  CheckCircleOutlined,
  SaveOutlined,
  PlayCircleOutlined,
  PlusOutlined,
  MinusOutlined,
  CompressOutlined,
  FullscreenOutlined,
  SearchOutlined,
  DatabaseOutlined,
  RobotOutlined,
  TeamOutlined,
  ExperimentOutlined,
  CloudDownloadOutlined,
  BranchesOutlined,
  RightOutlined,
  CopyOutlined,
  DeleteOutlined,
  LeftOutlined,
} from "@ant-design/icons-vue";
import {
  getWorkflowConfigApi,
  saveWorkflowConfigApi,
} from "@/api/scenario-workbench/workflow-config";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
import { useText } from "../useText";

import {
  nodes,
  palette,
  propertyFields,
  validateConfig,
  initialConfig,
  type FlowNode,
  type Parameter,
} from "../workflow";
import { useWorkflow } from "../useWorkflow";
import NodeProperties from "../components/NodeProperties.vue";
const router = useRouter();
const route = useRoute();
const basePath = computed(() => `/scenario-config/${route.params.id}`);
const loading = ref(true),
  unavailable = ref(false);
/** 直接访问编辑器也需验证场景和流程归属；失败时不展示预置配置。 */
async function loadWorkflow(): Promise<void> {
  loading.value = true;
  unavailable.value = false;
  try {
    const saved = await getWorkflowConfigApi(
      Number(route.params.id),
      "wf-3d-detection",
    );
    if (saved && !validateConfig(saved))
      throw new Error("Invalid saved workflow config");
    hydrate(saved ?? initialConfig());
  } catch {
    unavailable.value = true;
  } finally {
    loading.value = false;
  }
}
/** 失效资源从所属一级列表重新选择，避免错误页陷入返回循环。 */
function handleReturnToScenes(): void {
  void router.push({ name: "scenario-config" });
}
watch(() => route.params.id, loadWorkflow, { immediate: true });
const { tr } = useText();
const breadcrumb = inject(MAIN_LAYOUT_BREADCRUMB);
breadcrumb?.(() => [
  { path: "/scenario-config", title: tr("sceneList") },
  { path: basePath.value, title: tr("title") },
  { path: `${basePath.value}/workflows`, title: tr("workflows") },
  {
    path: `${basePath.value}/workflows/3d-detection-production`,
    title: "3D Detection Production",
  },
]);
const { config, dirty, hydrate, update, restore, canUndo, canRedo } =
  useWorkflow();
const saving = ref(false);
const selected = ref("ai-prelabel"),
  query = ref(""),
  tab = ref("params"),
  groups = ref<string[]>(["data"]);
const zoom = ref(90),
  preview = ref(false);
const node = computed(() => nodes.find((node) => node.key === selected.value)!);
const icons = {
  data: DatabaseOutlined,
  ai: RobotOutlined,
  human: TeamOutlined,
  qualityGroup: ExperimentOutlined,
  outputGroup: CloudDownloadOutlined,
  control: BranchesOutlined,
};
const filteredPalette = computed(() =>
  palette
    .map((group) => ({
      ...group,
      nodes: group.nodes.filter((key) =>
        tr(key)
          .toLocaleLowerCase()
          .includes(query.value.trim().toLocaleLowerCase()),
      ),
    }))
    .filter((group) => group.nodes.length),
);
const openGroups = computed(() =>
  query.value.trim()
    ? filteredPalette.value.map((group) => group.key)
    : groups.value,
);
const fields = computed(
  () => propertyFields[tab.value === "params" ? node.value.kind : tab.value],
);
const parameters = computed(() => config.value[selected.value]);
const left = ref(240),
  right = ref(344),
  leftCollapsed = ref(false),
  rightCollapsed = ref(false);
const workspace = ref<HTMLElement>();
let drag: { side: "left" | "right"; start: number; width: number } | undefined;
const gridStyle = computed(() => ({
  gridTemplateColumns: `${leftCollapsed.value ? 48 : left.value}px 8px minmax(440px,1fr) 8px ${rightCollapsed.value ? 48 : right.value}px`,
}));
const canvasStyle = computed(() => ({
  width: `${(1900 * zoom.value) / 100}px`,
  minHeight: "100%",
}));
const flowStyle = computed(() => ({ transform: `scale(${zoom.value / 100})` }));
/** 保留手动展开状态，搜索时临时展开匹配组。 */
function changeGroups(value: string | number | (string | number)[]): void {
  groups.value = (Array.isArray(value) ? value : [value]).map(String);
}
/** 切换节点时参数来自独立配置，不复用前一个节点的表单值。 */
function selectNode(item: FlowNode): void {
  selected.value = item.key;
  tab.value = "params";
}
/** 预览模式禁止编辑，避免隐藏修改进入历史。 */
function change(key: string, value: Parameter): void {
  if (!preview.value) update(selected.value, key, value);
}
/** 模板节点库保留源设计的只选能力，明确不支持新增拓扑。 */
function paletteClick(): void {
  message.info(tr("templateOnly"));
}
/** 受限缩放使用统一边界，输入空值时恢复默认比例。 */
function setZoom(value: unknown): void {
  const next = Number(value);
  zoom.value =
    Number.isFinite(next) && next > 0 ? Math.max(60, Math.min(130, next)) : 90;
}
/** 左右面板采用原生指针捕获；无需引入另一个布局组件库。 */
function startResize(event: PointerEvent, side: "left" | "right"): void {
  if (event.button !== 0) return;
  drag = {
    side,
    start: event.clientX,
    width: side === "left" ? left.value : right.value,
  };
  (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
}
/** 连续拖动限制面板范围，避免挤掉中心工作区。 */
function resize(event: PointerEvent): void {
  if (!drag) return;
  setPanel(
    drag.side,
    drag.width + (event.clientX - drag.start) * (drag.side === "left" ? 1 : -1),
  );
}
/** 调整面板共用边界，键盘和鼠标遵循同一规则。 */
function setPanel(side: "left" | "right", value: number): void {
  if (side === "left") left.value = Math.max(192, Math.min(360, value));
  else right.value = Math.max(288, Math.min(460, value));
}
/** 停止捕获后不再响应位置变化。 */
function stopResize(): void {
  drag = undefined;
}
/** 分隔条提供键盘替代，支持辅助技术调整尺寸。 */
function resizeKey(event: KeyboardEvent, side: "left" | "right"): void {
  if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
  event.preventDefault();
  setPanel(
    side,
    (side === "left" ? left.value : right.value) +
      (event.key === "ArrowRight" ? 16 : -16) * (side === "left" ? 1 : -1),
  );
}
/** 全屏仅作用于画布工作区，浏览器拒绝时提示原因。 */
async function fullscreen(): Promise<void> {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await workspace.value?.requestFullscreen();
  } catch {
    message.warning(tr("fullscreenFailed"));
  }
}
/** 对当前配置做真实校验，不把未填参数报告为成功。 */
function validate(): boolean {
  const valid = validateConfig(config.value);
  message[valid ? "success" : "warning"](tr(valid ? "valid" : "invalid"));
  return valid;
}
/** 先持久化配置再保留 JSON 导出；失败时保留草稿并允许重试。 */
async function save(): Promise<void> {
  if (saving.value) return;
  if (!validateConfig(config.value)) {
    message.warning(tr("invalid"));
    return;
  }
  saving.value = true;
  try {
    await saveWorkflowConfigApi(
      Number(route.params.id),
      "wf-3d-detection",
      config.value,
    );
  } catch {
    message.error(tr("operationFailed"));
    return;
  } finally {
    saving.value = false;
  }
  const blob = new Blob(
    [
      JSON.stringify(
        {
          schemaVersion: 1,
          name: "3D Detection Production",
          nodes,
          config: config.value,
        },
        null,
        2,
      ),
    ],
    { type: "application/json" },
  );
  const url = URL.createObjectURL(blob),
    link = document.createElement("a");
  link.href = url;
  link.download = "3d-detection-production.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  dirty.value = false;
  message.success(tr("configSaved"));
}
/** 真正复制当前节点参数，剪贴板失败不会报告成功。 */
async function copy(): Promise<void> {
  try {
    await navigator.clipboard.writeText(
      JSON.stringify(parameters.value, null, 2),
    );
    message.success(tr("copied"));
  } catch {
    message.error(tr("copyFailed"));
  }
}
/** 运行只演示当前已校验配置，不触发外部任务。 */
function run(): void {
  if (!validateConfig(config.value)) {
    message.warning(tr("invalid"));
    return;
  }
  Modal.confirm({
    title: tr("runConfirm"),
    content: tr("localHint"),
    okText: tr("confirm"),
    cancelText: tr("cancel"),
    onOk: () => {
      message.success(tr("simulate"));
    },
  });
}
/** 返回列表前保留离开保护，避免用户误以为配置已持久化。 */
function back(): void {
  void router.push(`${basePath.value}/workflows`);
}
onBeforeRouteLeave(
  () =>
    !dirty.value ||
    new Promise<boolean>((resolve) =>
      Modal.confirm({
        title: tr("leave"),
        okText: tr("confirm"),
        cancelText: tr("stay"),
        onOk: () => resolve(true),
        onCancel: () => resolve(false),
      }),
    ),
);
</script>
<template>
  <a-spin v-if="loading" class="pd-32" />
  <a-result
    v-else-if="unavailable"
    status="error"
    :title="tr('workflowUnavailable')"
  >
    <template #extra
      ><a-button type="primary" @click="handleReturnToScenes">{{
        tr("sceneList")
      }}</a-button></template
    >
  </a-result>
  <main v-else class="scenario-workflow-builder font-base">
    <header class="builder-header">
      <div class="builder-title">
        <a-button type="text" :aria-label="tr('back')" @click="back"
          ><template #icon><ArrowLeftOutlined /></template
        ></a-button>
        <h1 class="font-lg">3D Detection Production</h1>
        <a-tag color="blue">{{ tr(dirty ? "draft" : "published") }}</a-tag>
      </div>
      <a-space :size="8" wrap>
        <a-tooltip :title="tr('undo')"
          ><a-button
            :disabled="!canUndo || preview"
            :aria-label="tr('undo')"
            @click="restore()"
            ><template #icon><UndoOutlined /></template></a-button
        ></a-tooltip>
        <a-tooltip :title="tr('redo')"
          ><a-button
            :disabled="!canRedo || preview"
            :aria-label="tr('redo')"
            @click="restore(true)"
            ><template #icon><RedoOutlined /></template></a-button
        ></a-tooltip>
        <a-tooltip :title="tr(preview ? 'edit' : 'preview')"
          ><a-button
            :aria-pressed="preview"
            :aria-label="tr(preview ? 'edit' : 'preview')"
            @click="preview = !preview"
            ><template #icon><EyeOutlined /></template></a-button
        ></a-tooltip>
        <a-tooltip :title="tr('validate')"
          ><a-button :aria-label="tr('validate')" @click="validate"
            ><template #icon><CheckCircleOutlined /></template></a-button
        ></a-tooltip>
        <a-tooltip :title="tr('save')"
          ><a-button :aria-label="tr('save')" @click="save"
            ><template #icon><SaveOutlined /></template></a-button
        ></a-tooltip>
        <a-tooltip :title="tr('run')">
          <a-button type="primary" :aria-label="tr('run')" @click="run">
            <template #icon><PlayCircleOutlined /></template>
          </a-button>
        </a-tooltip>
      </a-space>
    </header>
    <div ref="workspace" class="builder-workspace" :style="gridStyle">
      <aside
        class="wb-panel wb-palette"
        :class="{ 'wb-panel--collapsed': leftCollapsed }"
      >
        <header class="wb-panel-heading">
          <strong v-if="!leftCollapsed" class="font-md">{{
            tr("nodePanel")
          }}</strong
          ><a-button
            type="text"
            :aria-label="tr(leftCollapsed ? 'expand' : 'collapse')"
            @click="leftCollapsed = !leftCollapsed"
            ><template #icon
              ><RightOutlined v-if="leftCollapsed" /><LeftOutlined
                v-else /></template
          ></a-button>
        </header>
        <template v-if="!leftCollapsed"
          ><a-input
            v-model:value="query"
            :placeholder="tr('nodeSearch')"
            :aria-label="tr('nodeSearch')"
            allow-clear
            ><template #prefix><SearchOutlined /></template
          ></a-input>
          <a-collapse :active-key="openGroups" ghost @change="changeGroups"
            ><a-collapse-panel v-for="group in filteredPalette" :key="group.key"
              ><template #header
                ><component :is="icons[group.key]" /> {{ tr(group.key) }}
                <span class="font-xs">{{ group.nodes.length }}</span></template
              ><a-button
                v-for="key in group.nodes"
                :key="key"
                type="text"
                block
                :disabled="preview"
                @click="paletteClick"
                ><template #icon><PlusOutlined /></template
                >{{ tr(key) }}</a-button
              ></a-collapse-panel
            ></a-collapse
          >
          <a-empty v-if="!filteredPalette.length" :description="tr('empty')" />
        </template>
      </aside>
      <div
        class="wb-resize"
        role="separator"
        tabindex="0"
        aria-orientation="vertical"
        :aria-label="tr('resize')"
        :aria-valuenow="left"
        @pointerdown="startResize($event, 'left')"
        @pointermove="resize"
        @pointerup="stopResize"
        @lostpointercapture="stopResize"
        @keydown="resizeKey($event, 'left')"
      />
      <section class="wb-canvas">
        <div class="wb-canvas-scroll">
          <div class="wb-canvas-size" :style="canvasStyle">
            <div class="wb-flow" :style="flowStyle">
              <div
                v-for="(item, index) in nodes"
                :key="item.key"
                class="wb-node-slot"
              >
                <a-button
                  class="wb-flow-node"
                  :class="{ 'wb-selected': selected === item.key }"
                  @click="selectNode(item)"
                  ><span class="wb-node-icon font-xl"
                    ><component :is="icons[item.kind]"
                  /></span>
                  <div>
                    <strong class="font-base">{{ tr(item.title) }}</strong
                    ><small class="font-xs">{{ item.subtitle }}</small>
                  </div>
                  <a-tag
                    :color="
                      item.status === 'running'
                        ? 'processing'
                        : item.status === 'configured'
                          ? 'success'
                          : 'default'
                    "
                    >{{ tr(item.status) }}</a-tag
                  ></a-button
                >
                <div v-if="index < nodes.length - 1" class="wb-connector">
                  <RightOutlined />
                </div>
              </div>
            </div>
          </div>
        </div>
        <div class="wb-canvas-tools">
          <a-space :size="4"
            ><a-button :aria-label="tr('zoomOut')" @click="setZoom(zoom - 10)"
              ><template #icon><MinusOutlined /></template></a-button
            ><a-input-number
              :value="zoom"
              :min="60"
              :max="130"
              :step="10"
              :controls="false"
              :aria-label="tr('zoom')"
              style="width: 64px"
              @update:value="setZoom" /><span>%</span
            ><a-button :aria-label="tr('zoomIn')" @click="setZoom(zoom + 10)"
              ><template #icon><PlusOutlined /></template></a-button
            ><a-button :aria-label="tr('fit')" @click="setZoom(90)"
              ><template #icon><CompressOutlined /></template></a-button
            ><a-button :aria-label="tr('fullscreen')" @click="fullscreen"
              ><template #icon><FullscreenOutlined /></template></a-button
          ></a-space>
        </div>
        <div class="wb-legend font-xs">
          <a-badge status="success" :text="tr('configured')" /><a-badge
            status="processing"
            :text="tr('running')"
          /><a-badge status="default" :text="tr('waiting')" />
        </div>
        <div class="wb-minimap">
          <span class="font-xs">MINIMAP</span>
          <div>
            <a-button
              v-for="item in nodes"
              :key="item.key"
              :type="selected === item.key ? 'primary' : 'default'"
              :aria-label="tr(item.title)"
              @click="selectNode(item)"
            />
          </div>
        </div>
      </section>
      <div
        class="wb-resize"
        role="separator"
        tabindex="0"
        aria-orientation="vertical"
        :aria-label="tr('resize')"
        :aria-valuenow="right"
        @pointerdown="startResize($event, 'right')"
        @pointermove="resize"
        @pointerup="stopResize"
        @lostpointercapture="stopResize"
        @keydown="resizeKey($event, 'right')"
      />
      <aside
        class="wb-panel wb-properties"
        :class="{ 'wb-panel--collapsed': rightCollapsed }"
      >
        <header class="wb-panel-heading">
          <strong v-if="!rightCollapsed" class="font-md">{{
            tr(node.title)
          }}</strong
          ><a-button
            type="text"
            :aria-label="tr(rightCollapsed ? 'expand' : 'collapse')"
            @click="rightCollapsed = !rightCollapsed"
            ><template #icon
              ><LeftOutlined v-if="rightCollapsed" /><RightOutlined
                v-else /></template
          ></a-button>
        </header>
        <template v-if="!rightCollapsed"
          ><div class="wb-property-summary">
            <span class="font-xs">{{ node.key }}</span
            ><a-space :size="8" wrap
              ><a-tooltip :title="tr('copy')"
                ><a-button :aria-label="tr('copy')" @click="copy"
                  ><template #icon
                    ><CopyOutlined /></template></a-button></a-tooltip
              ><a-tooltip :title="tr('templateOnly')"
                ><a-button danger disabled :aria-label="tr('deleteNode')"
                  ><template #icon
                    ><DeleteOutlined /></template></a-button></a-tooltip
            ></a-space>
          </div>
          <a-tabs v-model:active-key="tab"
            ><a-tab-pane key="params" :tab="tr('params')" /><a-tab-pane
              key="execution"
              :tab="tr('execution')" /><a-tab-pane
              key="output"
              :tab="tr('output')"
          /></a-tabs>
          <div class="wb-property-body">
            <NodeProperties
              :fields="fields"
              :config="parameters"
              :disabled="preview"
              @change="change"
            /></div
        ></template>
      </aside>
    </div>
  </main>
</template>
<style scoped>
.scenario-workflow-builder {
  height: 100%;
  min-height: 0;
  display: flex;
  flex-direction: column;
  background: var(--dm-bg-layout);
  overflow: auto;
}
.builder-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  min-height: 48px;
  margin-bottom: 24px;
}
.builder-title {
  display: flex;
  align-items: center;
  gap: 12px;
}
.builder-title h1 {
  margin: 0;
}
.builder-workspace {
  display: grid;
  flex: 1;
  min-height: 540px;
  min-width: 1040px;
  background: var(--dm-bg-layout);
}
.builder-workspace:fullscreen {
  padding: 16px;
}
.wb-panel {
  min-height: 0;
  background: var(--dm-bg-container);
  border-radius: 8px;
  overflow: hidden;
}
.wb-palette {
  padding: 20px;
  overflow: auto;
}
.wb-panel-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 40px;
  margin-bottom: 8px;
}
.wb-palette :deep(.ant-collapse-content-box .ant-btn) {
  text-align: left;
}
.wb-panel-heading > strong {
  font-weight: 600;
}
.wb-resize {
  cursor: col-resize;
  touch-action: none;
}
.wb-resize:hover,
.wb-resize:focus-visible {
  background: var(--dm-primary-bg);
  outline: none;
}
.wb-canvas {
  position: relative;
  display: flex;
  min-width: 0;
  min-height: 0;
  background: var(--dm-bg-container);
  border-radius: 8px;
  overflow: hidden;
}
.wb-canvas-scroll {
  flex: 1;
  overflow: auto;
  background-image: radial-gradient(var(--dm-border-2) 1px, transparent 1px);
  background-size: 16px 16px;
}
.wb-canvas-size {
  position: relative;
  height: 100%;
}
.wb-flow {
  position: absolute;
  left: 40px;
  top: 38%;
  display: flex;
  align-items: center;
  transform-origin: left center;
}
.wb-node-slot {
  display: flex;
  align-items: center;
}
.wb-flow-node {
  width: 260px;
  height: 106px;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 16px;
  position: relative;
  text-align: left;
}
.wb-flow-node > div {
  min-width: 0;
}
.wb-flow-node strong,
.wb-flow-node small {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.wb-flow-node small {
  color: var(--dm-text-3);
  margin-top: 6px;
}
.wb-flow-node :deep(.ant-tag) {
  position: absolute;
  bottom: -24px;
  left: 16px;
}
.wb-node-icon {
  color: var(--dm-primary);
}
.wb-flow-node.wb-selected {
  border-color: var(--dm-primary);
  box-shadow: 0 0 0 2px var(--dm-primary-bg);
}
.wb-connector {
  width: 52px;
  height: 2px;
  background: var(--dm-primary-border);
  position: relative;
  color: var(--dm-primary);
}
.wb-connector .anticon {
  position: absolute;
  right: -2px;
  top: -6px;
}
.wb-canvas-tools {
  position: absolute;
  bottom: 24px;
  left: 24px;
  padding: 6px;
  border: 1px solid var(--dm-border-2);
  border-radius: 6px;
  background: var(--dm-bg-container);
}
.wb-legend {
  position: absolute;
  top: 16px;
  left: 16px;
  display: flex;
  gap: 12px;
}
.wb-minimap {
  position: absolute;
  right: 16px;
  bottom: 80px;
  padding: 12px;
  background: var(--dm-bg-container);
  border: 1px solid var(--dm-border-2);
  border-radius: 6px;
  color: var(--dm-text-3);
}
.wb-minimap > div {
  display: flex;
  gap: 3px;
  margin-top: 8px;
}
.wb-minimap :deep(.ant-btn) {
  width: 16px;
  min-width: 16px;
  height: 10px;
  padding: 0;
}
.wb-properties {
  display: flex;
  flex-direction: column;
  padding: 20px;
}
.wb-panel--collapsed {
  padding: 12px 8px;
}
.wb-panel--collapsed .wb-panel-heading {
  justify-content: center;
}
.wb-property-summary {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  justify-content: space-between;
  align-items: center;
  color: var(--dm-text-3);
}
.wb-property-body {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 4px 0 16px;
}
</style>
