<template>
  <section
    class="road-pc-panel flex flex-column font-base"
    :class="panelClasses"
  >
    <header v-if="mockEnabled" class="rpc-preview pd-12">
      <div class="flex items-center gap-12">
        <strong>{{ $t("scenarioRoad.preview") }}</strong>
        <a-tag v-if="readOnly">{{ $t("scenarioRoad.readOnly") }}</a-tag>
        <a-tag v-else :color="state?.dirty ? 'orange' : 'green'">
          {{ $t(state?.dirty ? "scenarioRoad.dirty" : "scenarioRoad.clean") }}
        </a-tag>
      </div>
      <p class="rpc-hint">{{ $t("scenarioRoad.previewHint") }}</p>
      <div class="rpc-controls flex items-center gap-12">
        <label class="flex items-center gap-12">
          {{ $t("scenarioRoad.frame") }}
          <a-select
            class="rpc-frame"
            :value="state?.context.frameId"
            :options="frameOptions"
            :disabled="busy"
            :aria-label="$t('scenarioRoad.frame')"
            @change="handleFrameChange"
          />
        </label>
        <a-button :disabled="disabled" :loading="busy" @click="handleSave">
          {{ $t("scenarioRoad.save") }}
        </a-button>
        <a-button
          type="primary"
          :disabled="disabled"
          :loading="busy"
          @click="handleSubmit"
        >
          {{ $t("scenarioRoad.submit") }}
        </a-button>
        <a-popconfirm
          :title="$t('scenarioRoad.reloadConfirm')"
          :ok-text="$t('scenarioRoad.confirmReload')"
          :cancel-text="$t('scenarioTemplates.cancel')"
          :disabled="busy || !state"
          @confirm="reload"
        >
          <a-button :disabled="busy || !state">{{
            $t("scenarioRoad.reload")
          }}</a-button>
        </a-popconfirm>
        <a-checkbox v-model:checked="failNextSave" :disabled="disabled">
          {{ $t("scenarioRoad.failNext") }}
        </a-checkbox>
      </div>
    </header>
    <a-empty
      v-if="!state"
      class="pd-20"
      :description="$t('scenarioRoad.waiting')"
    />
    <div v-else class="rpc-body">
      <div v-if="showLabels" class="rpc-label-column">
        <CommonLabelPanel
          class="rpc-labels"
          :controlled-view="labelPanelView"
          :disabled="disabled"
          :group-delete-enabled="!labelsEmbedded"
          :object-rename-enabled="!labelsEmbedded"
          @close="handleCloseLabels"
        >
          <template v-if="!labelsEmbedded" #header>
            <h3 class="rpc-heading pd-12 font-base font-bold">
              {{ $t("scenarioIframeLayout.annotationObjects") }}
            </h3>
          </template>
          <template #label-prefix="{ item }">
            <span
              v-if="getLabelColor(item.id)"
              class="rpc-label-color"
              :style="{ backgroundColor: getLabelColor(item.id) }"
              aria-hidden="true"
            />
          </template>
          <template v-if="labelsEmbedded" #object-suffix="{ item }">
            <span
              v-if="isModelObject(item.id)"
              class="rpc-object-source font-xxs"
              >{{ $t("scenarioIframeLayout.objectSourceAi") }}</span
            >
            <span
              v-else
              class="rpc-object-source rpc-object-source--human font-xxs"
              >{{ $t("scenarioIframeLayout.objectSourceHuman") }}</span
            >
          </template>
          <template #before>
            <details
              v-if="state.classifications?.length"
              class="rpc-classifications"
              open
            >
              <summary class="rpc-heading pd-12 font-base">
                {{ $t("scenarioRoad.classifications") }}
              </summary>
              <template v-if="state.hasClassifications">
                <ScenarioPropertyForm
                  v-for="group in classificationForms"
                  :key="group.key"
                  :schema="group.schema"
                  :values="group.values"
                  :disabled="classificationDisabled"
                  :theme="theme"
                  @change="group.change"
                />
              </template>
              <a-empty v-else :description="$t('scenarioRoad.noAttributes')" />
            </details>
          </template>
        </CommonLabelPanel>
        <section
          class="rpc-global-labels"
          :aria-label="$t('scenarioIframeLayout.globalLabels')"
        >
          <button
            type="button"
            class="rpc-global-toggle rpc-heading pd-12 font-base font-bold flex-between"
            :aria-expanded="globalExpanded"
            aria-controls="road-global-label-list"
            @click="toggleGlobalLabels"
          >
            <span
              >{{ $t("scenarioIframeLayout.globalLabels") }}({{
                globalLabelRows.length
              }})</span
            >
            <UpOutlined v-if="globalExpanded" />
            <DownOutlined v-else />
          </button>
          <div
            v-if="globalExpanded"
            id="road-global-label-list"
            class="rpc-global-content"
          >
            <div v-if="globalLabelRows.length" class="rpc-global-list">
              <button
                v-for="label in globalLabelRows"
                :key="label.id"
                type="button"
                class="rpc-global-label flex items-center font-base"
                :class="{ 'rpc-global-label--active': label.active }"
                :aria-pressed="label.active"
                :disabled="busy"
                @click="label.open"
              >
                <span
                  v-if="label.color"
                  class="rpc-label-color"
                  :style="{ backgroundColor: label.color }"
                  aria-hidden="true"
                />
                <span class="rpc-global-name" :title="label.label">{{
                  label.label
                }}</span>
              </button>
            </div>
            <a-empty v-else />
          </div>
        </section>
      </div>
      <section v-if="showProperties" class="rpc-properties">
        <h3 v-if="!embedded" class="rpc-heading pd-12 font-base">
          {{ $t("scenarioRoad.properties") }}
        </h3>
        <CommonPropertyPanel
          :key="propertyKey"
          :controlled-view="propertyView"
          @change="propertyChange"
        >
          <template
            v-if="fullPropertyPanel && state.propertyPanel"
            #layout="{ form }"
          >
            <RoadPropertyPanel
              :panel="state.propertyPanel"
              :has-properties="activeSchema.length > 0"
              :disabled="disabled"
              v-on="propertyPanelEvents"
            >
              <component :is="form" />
            </RoadPropertyPanel>
          </template>
        </CommonPropertyPanel>
      </section>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { DownOutlined, UpOutlined } from "@ant-design/icons-vue";
import { useRoute } from "vue-router";
import { useThemeStore } from "@/stores/theme";
import CommonLabelPanel from "../common/LabelPanel.vue";
import CommonPropertyPanel from "../common/PropertyPanel.vue";
import ScenarioPropertyForm from "../../templates/PropertyForm.vue";
import RoadPropertyPanel from "./PropertyPanel.vue";
import type { ScenarioLayoutMessageProps } from "../../type";
import type { RoadAction, RoadIntent } from "./types";
import { useRoadPanel } from "./useRoadPanel";

const props = defineProps<ScenarioLayoutMessageProps>();
const emit = defineEmits<{
  (event: "label-ready"): void;
  (event: "close"): void;
  (event: "road-intent", intent: RoadIntent): void;
}>();
const {
  state,
  activeObject,
  activeSchema,
  view: labelPanelView,
  propertyChange,
  mock,
  mockEnabled,
  readOnly,
  disabled,
  busy,
  failNextSave,
  dispatch,
  switchFrame,
  reload,
  save,
} = useRoadPanel(
  props,
  (intent) => emit("road-intent", intent),
  () => emit("label-ready"),
);
const themeStore = useThemeStore();
const route = useRoute();
const globalExpanded = ref(false);
const labelsEmbedded = computed(() => route.query.panel === "labels");
/** 标注对象栏由宿主管理显隐，关闭时保留当前 iframe。 */
function handleCloseLabels() {
  if (labelsEmbedded.value) emit("close");
}
// 来源读取当前帧快照，旧宿主未提供来源时按人工展示。
const modelObjectIds = computed(
  () =>
    new Set(
      state.value?.objects
        .filter((item) => item.sourceType === "MODEL")
        .map((item) => item.id),
    ),
);
/** 根据对象 ID 判断是否为模型预标注。 */
function isModelObject(id: string | number) {
  return modelObjectIds.value.has(id);
}
/** 切换底部分区的展开状态，内容在标题下方显示，不改变全局标签选择。 */
function toggleGlobalLabels() {
  globalExpanded.value = !globalExpanded.value;
}
// 宿主将右栏和属性浮窗独立放置；无分区参数时仍保留开发预览。
const embedded = computed(() =>
  ["labels", "properties"].includes(String(route.query.panel)),
);
// 嵌入右栏比管理端页面窄；仅挂载期间取消 body 最小宽度，切走后恢复。
watch(
  embedded,
  (value, _previous, onCleanup) => {
    if (!value) return;
    document.body.classList.add("road-pc-embedded");
    onCleanup(() => document.body.classList.remove("road-pc-embedded"));
  },
  { immediate: true },
);
const showLabels = computed(() => route.query.panel !== "properties");
const showProperties = computed(() => route.query.panel !== "labels");
// 仅嵌入属性窗口且宿主提供完整元信息时切换外壳，保留旧调试入口。
const fullPropertyPanel = computed(
  () => route.query.panel === "properties" && !!state.value?.propertyPanel,
);
const panelClasses = computed(() => ({
  "rpc-panel--embedded": embedded.value,
  "rpc-panel--dark": embedded.value && themeStore.isDark,
  "rpc-panel--labels": labelsEmbedded.value,
  "rpc-panel--property": fullPropertyPanel.value,
}));
// 展示数据由宿主确认的快照推导，组件内不建立第二份对象集合。
const theme = computed<"dark" | "light">(() =>
  themeStore.isDark ? "dark" : "light",
);
// 属性模板统一由公共 Panel 提供；专属元信息通过布局插槽包裹。
const propertyView = computed(() => ({
  schema: activeSchema.value,
  values: activeObject.value?.form ?? null,
  disabled: disabled.value,
  theme: theme.value,
}));
const frameOptions = computed(
  () =>
    mock.value?.frames.map((frame) => ({
      value: frame.id,
      label: frame.name,
    })) ?? [],
);
const frameKey = computed(() =>
  JSON.stringify([
    state.value?.context.taskId,
    state.value?.context.itemId,
    state.value?.context.frameId,
  ]),
);
const propertyKey = computed(() =>
  JSON.stringify([frameKey.value, state.value?.objectId]),
);
// 每次渲染捕获上下文；已卸载的旧表单即使晚发事件也不会更新新对象。
const sendAction = computed(() => {
  const context = state.value?.context;
  return (action: RoadAction) => {
    if (context) dispatch(action, context);
  };
});
// 条目回调绑定本次快照，切样本后残留的点击不能打开另一任务的全局属性。
const globalLabelRows = computed(() => {
  const send = sendAction.value;
  return (state.value?.globalLabels ?? []).map((label) => ({
    ...label,
    active: label.id === state.value?.globalLabelId,
    open: () => send({ type: "open-global-properties", labelId: label.id }),
  }));
});
// 全局属性沿用帧字段值；绑定本次渲染的上下文，切帧后的迟到回调由 dispatch 拒绝。
const classificationDisabled = computed(
  () => disabled.value || state.value?.classificationDisabled !== false,
);
const classificationForms = computed(() => {
  const send = sendAction.value;
  return (state.value?.classifications ?? []).map((group) => ({
    key: `${frameKey.value}:${group.id}`,
    schema: group.attrs,
    values: Object.fromEntries(
      group.attrs.map((field) => [field.id, field.value]),
    ),
    /** 公共表单发出字段补丁，仅转发当前组中确实存在的字段。 */
    change(values: Record<string, unknown>) {
      for (const [fieldId, value] of Object.entries(values)) {
        if (group.attrs.some((field) => field.id === fieldId))
          send({
            type: "update-classification",
            classificationId: group.id,
            fieldId,
            value,
          });
      }
    },
  }));
});
// 捕获当前对象及版本，旧组件迟到的关闭、追踪和质检事件不能作用于新对象。
const propertyPanelEvents = computed(() => {
  const objectId = activeObject.value?.id;
  const send = sendAction.value;
  return {
    close: () => {
      if (objectId !== undefined) send({ type: "close-properties", objectId });
    },
    "copy-track-id": () => {
      if (objectId !== undefined) send({ type: "copy-track-id", objectId });
    },
    "track-id-change": (trackId: string) => {
      if (objectId !== undefined)
        send({ type: "update-track-id", objectId, trackId });
    },
    "quality-comment": () => {
      if (objectId !== undefined)
        send({ type: "open-quality-comment", objectId });
    },
  };
});

/** Ant Select 值收窄后交由模拟宿主切帧。 */
function handleFrameChange(value: unknown) {
  if (typeof value === "string") switchFrame(value);
}
/** 色块读取当前确认快照；空颜色不生成替代色或占位。 */
function getLabelColor(id: string | number) {
  return (
    state.value?.labels.find((label) => label.id === id)?.color ?? undefined
  );
}
/** 保存草稿允许暂存未通过提交校验的字段。 */
function handleSave() {
  void save();
}
/** 提交共用保存入口，但先检查所有帧的公共表单规则。 */
function handleSubmit() {
  void save(true);
}
</script>

<style scoped lang="less">
:global(body.road-pc-embedded) {
  min-width: 0;
}
.road-pc-panel {
  width: 100%;
  height: 100%;
  overflow: auto;
  color: var(--dm-text);
  background: var(--dm-bg-container);
}
.rpc-preview {
  border-bottom: 1px solid var(--dm-border);
}
.rpc-hint {
  color: var(--dm-text-2);
  margin: 8px 0 12px;
}
.rpc-controls {
  flex-wrap: wrap;
}
.rpc-frame {
  width: 140px;
}
.rpc-body {
  display: grid;
  grid-template-columns: minmax(260px, 320px) minmax(0, 1fr);
  min-height: 0;
  flex: 1;
}
.rpc-label-column,
.rpc-properties {
  min-width: 0;
  overflow: auto;
}
.rpc-label-column {
  display: flex;
  flex-direction: column;
  min-height: 0;
  border-right: 1px solid var(--dm-border);
}
.rpc-label-column .rpc-labels {
  flex: 1;
  min-height: 0;
  border: 0;
  border-radius: 0;
  box-shadow: none;
}
/* PC 复用公共名称搜索，原型里的漏斗暂未定义筛选规则。 */
.rpc-labels :deep(.slp-filter-button) {
  display: none;
}
.rpc-object-source {
  flex: 0 0 auto;
  color: var(--dm-primary);
  font-weight: 600;
  line-height: 16px;
}
.rpc-object-source--human {
  color: var(--dm-success);
}
.rpc-panel--embedded .rpc-labels :deep(.slp-header) {
  flex-basis: 48px;
  padding: 0 8px 0 12px;
  border-color: var(--dm-border);
}
.rpc-panel--dark .rpc-labels :deep(.slp-icon-button) {
  color: #8798b1;
}
.rpc-panel--embedded .rpc-labels :deep(.slp-toolbar) {
  padding: 8px 12px;
  border-color: var(--dm-border);
}
.rpc-panel--embedded .rpc-labels :deep(.slp-search) {
  height: 32px;
}
.rpc-label-color {
  display: inline-block;
  width: 10px;
  height: 10px;
  margin-right: 8px;
  border-radius: 2px;
  vertical-align: middle;
}
.rpc-global-labels {
  flex: none;
  margin-top: auto;
  border-top: 1px solid var(--dm-border);
}
.rpc-global-toggle {
  width: 100%;
  min-height: 52px;
  border: 0;
  border-bottom: 1px solid var(--dm-border);
  background: var(--dm-bg-container);
  text-align: left;
  cursor: pointer;
}
.rpc-global-toggle:focus-visible {
  outline: 2px solid var(--dm-primary);
  outline-offset: -2px;
}
.rpc-global-content {
  max-height: 40vh;
  overflow: auto;
}
.rpc-global-list {
  padding: 4px;
}
.rpc-global-label {
  width: 100%;
  min-height: 44px;
  padding: 8px 12px;
  border: 0;
  border-radius: 4px;
  text-align: left;
  color: var(--dm-text);
  background: transparent;
  cursor: pointer;
}
.rpc-global-label:hover,
.rpc-global-label--active {
  background: var(--dm-primary-bg);
}
.rpc-global-label:focus-visible {
  outline: 2px solid var(--dm-primary);
  outline-offset: -2px;
}
.rpc-global-label .rpc-label-color {
  flex: none;
}
.rpc-global-name {
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.rpc-heading {
  margin: 0;
  border-bottom: 1px solid var(--dm-border);
  color: var(--dm-text);
}
.rpc-labels :deep(.scenario-label-form) {
  height: auto;
  border: 0;
}
.rpc-panel--embedded .rpc-body {
  display: block;
  flex: 1;
  overflow: hidden;
}
.rpc-panel--embedded .rpc-label-column {
  height: 100%;
  border: 1px solid var(--dm-border-2);
  border-radius: 8px 0 0 8px;
}
.rpc-classifications {
  border-bottom: 1px solid var(--dm-border);
}
.rpc-classifications summary {
  cursor: pointer;
}
.rpc-classifications :deep(.scenario-property-form) {
  height: auto;
  overflow: visible;
  padding: 12px;
}
.rpc-panel--embedded {
  overflow: hidden;
}
.rpc-panel--embedded .rpc-heading {
  font-weight: 600;
}
.rpc-panel--embedded :deep(.scenario-property-form) {
  height: auto;
  padding: 0;
}
/* 工作台配色只作用于 road 嵌入区，公共模板仍通过主题变量渲染。 */
.rpc-panel--dark {
  --road-input-bg: #111c2d;
  --dm-border: #26344b;
  --dm-text: #d7e0ee;
  --dm-text-2: #a6b3c7;
  --dm-text-3: #7f8ea6;
  --dm-primary-bg: #1c3456;
  --dm-primary: #5b9cf5;
}
.rpc-panel--dark:not(.rpc-panel--labels) {
  --dm-bg-container: #111827;
}
.rpc-panel--property,
.rpc-panel--property .rpc-body,
.rpc-panel--property .rpc-properties {
  height: 100%;
  overflow: hidden;
}
.rpc-panel--embedded :deep(.ant-collapse-header) {
  padding: 8px;
  align-items: center;
}
.rpc-panel--embedded :deep(.slf-name) {
  overflow-wrap: normal;
}
.rpc-panel--embedded :deep(.sof-list) {
  gap: 4px;
  padding: 4px;
}
.rpc-panel--embedded :deep(.sof-item) {
  min-height: 34px;
  line-height: 24px;
  padding: 4px 6px;
  border-radius: 4px;
}
@media (max-width: 640px) {
  .road-pc-panel:not(.rpc-panel--embedded) .rpc-body {
    display: flex;
    flex-direction: column;
    flex: none;
  }
  .rpc-label-column {
    border-right: 0;
    border-bottom: 1px solid var(--dm-border);
  }
}
</style>
