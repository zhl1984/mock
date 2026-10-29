<template>
  <section
    class="scenario-label-panel"
    :class="{
      'scenario-label-panel--collapsed': collapsed,
      'scenario-label-panel--compact': compact,
      'scenario-label-panel--without-rail': !railEnabled,
    }"
  >
    <ScenarioPanelLoading v-if="loading" class="slp-loading" loading />
    <main v-show="!loading" class="slp-panel">
      <slot name="header">
        <header v-if="!compact" class="slp-header">
          <h1 class="slp-title font-md font-bold">
            {{ $t("scenarioIframeLayout.annotationObjects") }}
          </h1>
          <a-button
            type="text"
            class="slp-icon-button"
            :title="$t('scenarioIframeLayout.close')"
            :aria-label="$t('scenarioIframeLayout.close')"
            @click="handleClose"
          >
            <CloseOutlined />
          </a-button>
        </header>
      </slot>

      <slot name="toolbar">
        <div v-if="!compact" class="slp-toolbar gap-8">
          <a-input
            v-model:value="keyword"
            class="slp-search"
            allow-clear
            :placeholder="$t('scenarioIframeLayout.searchObject')"
          >
            <template #prefix><SearchOutlined /></template>
          </a-input>
          <a-button
            class="slp-filter-button"
            :title="$t('scenarioIframeLayout.filter')"
            :aria-label="$t('scenarioIframeLayout.filter')"
            @click="handleFilter"
          >
            <FilterOutlined />
          </a-button>
        </div>
      </slot>
      <slot name="before" />
      <div class="slp-content">
        <!-- 多开分组各自展开：每个标签分组只渲染自己名下的对象。 -->
        <ScenarioLabelForm
          :key="controlledView?.key"
          :items="regularLabels"
          :active="labelId"
          :expand-token="labelExpandToken"
          object-actions
          :multiple="!controlledView"
          :delete-enabled="!!controlledView"
          :disabled="disabled"
          v-on="labelEvents"
        >
          <template #prefix="{ item }">
            <slot name="label-prefix" :item="item" />
          </template>
          <template v-if="!controlledView" #header="{ item }">
            <slot name="label-prefix" :item="item">
              <span class="slp-label-dot" />
            </slot>
            <span class="slp-label-name font-base">{{ item.label }}</span>
            <span class="slp-label-count font-base">
              ({{ item.objectCount ?? 0 }})
            </span>
          </template>
          <template #default="{ label }">
            <ScenarioObjectForm
              class="font-base"
              v-bind="getObjectProps(label.id)"
              visibility-enabled
              :delete-enabled="deleteEnabled"
              :rename-enabled="!!controlledView"
              :disabled="disabled"
              v-on="objectEvents"
            >
              <template v-if="!controlledView" #prefix="{ index }">
                <span class="slp-object-index">{{ index + 1 }}</span>
              </template>
              <template #suffix="{ item }">
                <AnnotationList
                  v-if="
                    controlledView?.allowMultipleAnnotationsPerObject ||
                    allowMultipleAnnotationsPerObject
                  "
                  :object="item"
                  :active="annotationId"
                  :names="annotationNames"
                  :disabled="disabled"
                  @active="handleAnnotationActive"
                  @delete="handleAnnotationDelete"
                />
                <template v-else-if="!controlledView">
                  <span
                    v-if="item.sourceType === 'MODEL'"
                    class="slp-object-source"
                  >
                    {{ $t("scenarioIframeLayout.objectSourceAi") }}
                  </span>
                  <span
                    v-else-if="item.sourceType === 'HUMAN'"
                    class="slp-object-source slp-object-source--human"
                  >
                    {{ $t("scenarioIframeLayout.objectSourceHuman") }}
                  </span>
                </template>
              </template>
            </ScenarioObjectForm>
          </template>
        </ScenarioLabelForm>
      </div>

      <!-- 固定标签默认收起并放在面板底部，由标签模型上的 pinned 标记决定。 -->
      <footer v-if="pinnedLabels.length" class="slp-global-labels">
        <section
          v-for="group in pinnedLabels"
          :key="group.id"
          class="slp-global-group"
        >
          <button
            type="button"
            class="slp-global-header font-base font-bold"
            :aria-expanded="isPinnedExpanded(group.id)"
            @click="handlePinnedToggle(group.id)"
          >
            <span class="slp-label-name">{{ group.label }}</span>
            <DownOutlined
              class="slp-global-arrow"
              :class="{
                'slp-global-arrow--collapsed': !isPinnedExpanded(group.id),
              }"
            />
          </button>
          <div v-if="isPinnedExpanded(group.id)" class="slp-global-list">
            <ScenarioObjectForm
              class="font-base"
              :items="objectsByLabelId(group.id)"
              :active="objectId"
              @active-change="handleObjectActiveChange"
            >
              <template #prefix="{ index }">
                <span class="slp-object-index">{{ index + 1 }}</span>
              </template>
            </ScenarioObjectForm>
          </div>
        </section>
      </footer>
    </main>

    <aside v-if="!compact && railEnabled" v-show="!loading" class="slp-rail">
      <a-button
        type="text"
        class="slp-rail-button"
        :class="{ 'slp-rail-button--active': !collapsed }"
        :aria-pressed="!collapsed"
        :title="
          collapsed
            ? $t('scenarioIframeLayout.expandPanel')
            : $t('scenarioIframeLayout.annotationObjects')
        "
        :aria-label="
          collapsed
            ? $t('scenarioIframeLayout.expandPanel')
            : $t('scenarioIframeLayout.annotationObjects')
        "
        @click="handleAnnotationObjectsOpen"
      >
        <ScenarioRailIcon type="objects" />
      </a-button>
      <a-button
        v-if="qualityEnabled"
        type="text"
        class="slp-rail-button"
        :title="$t('scenarioIframeLayout.qualityComment')"
        :aria-label="$t('scenarioIframeLayout.qualityComment')"
        @click="handleQualityOpen"
      >
        <ScenarioRailIcon type="quality" />
      </a-button>
    </aside>
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRoute } from "vue-router";
import {
  CloseOutlined,
  DownOutlined,
  FilterOutlined,
  SearchOutlined,
} from "@ant-design/icons-vue";

import { SCENARIO_TEMPLATE_COMPONENTS } from "../../templates";
import ScenarioRailIcon from "./ScenarioRailIcon.vue";
import ScenarioPanelLoading from "./ScenarioPanelLoading.vue";
import AnnotationList from "./AnnotationList.vue";
import type { ControlledLabelPanelView } from "./composables/useControlledLabelPanel";
import {
  useLabelPanelState,
  type LabelPanelEmit,
  type LabelPanelProps,
} from "./composables/useLabelPanelState";

/** 宿主把 iframe 收到工具栏宽度时，布局只保留右侧工具栏。 */
const COLLAPSED_MAX_WIDTH = 64;

const props = withDefaults(
  defineProps<
    LabelPanelProps & {
      /** 挂载时选择受控协议；旧调用方不传，继续使用原 2D 本地状态。 */
      controlledView?: ControlledLabelPanelView;
      /** 精简公共装饰，由工作台插槽提供标题和工具区；不改变业务行为。 */
      compact?: boolean;
      disabled?: boolean;
      /** 业务数据加载状态；公共面板统一展示加载反馈并延后就绪通知。 */
      loading?: boolean;
      /** 是否由公共面板渲染右侧工具栏；默认开启以兼容现有宿主。 */
      railEnabled?: boolean;
    }
  >(),
  {
    labels: () => [],
    objects: () => [],
    qualityEnabled: true,
    controlledView: undefined,
    loading: false,
    railEnabled: true,
  },
);

const emit = defineEmits<LabelPanelEmit>();

// 接入模式在挂载时固定：受控面板不创建旧状态、不注册旧消息或自动保存。
const legacy = props.controlledView
  ? undefined
  : useLabelPanelState(props, emit);
// 两种协议共享下方模板编排，旧默认分组、固定对象和操作保持原样。
const labelId = computed(
  () => props.controlledView?.labelId ?? legacy?.labelId.value ?? null,
);
const labelExpandToken = computed(() => legacy?.labelExpandToken.value ?? 0);
const objectId = computed(
  () => props.controlledView?.objectId ?? legacy?.objectId.value ?? null,
);
const annotationId = computed(
  () =>
    props.controlledView?.annotationId ?? legacy?.annotationId.value ?? null,
);
const annotationNames = computed(
  () =>
    props.controlledView?.annotationNames ??
    legacy?.annotationNames.value ??
    {},
);
const allowMultipleAnnotationsPerObject = computed(
  () => props.allowMultipleAnnotationsPerObject === true,
);
const regularLabels = computed(
  () => props.controlledView?.labels ?? legacy?.regularLabels.value ?? [],
);
const pinnedLabels = computed(() => legacy?.pinnedLabels.value ?? []);
const labelEvents = computed(
  () =>
    props.controlledView?.labelEvents ?? {
      "visibility-change": legacy?.handleLabelVisibilityChange,
    },
);
const objectEvents = computed(
  () =>
    props.controlledView?.objectEvents ?? {
      "active-change": legacy?.handleObjectActiveChange,
      "visibility-change": legacy?.handleObjectVisibilityChange,
      delete: legacy?.handleObjectDelete,
    },
);
/** 固定分组只属于旧默认入口，保持原有展开及选择行为。 */
function objectsByLabelId(id: number) {
  return legacy?.objectsByLabelId(id) ?? [];
}
/** 公共模板只读取业务展示对象，受控时不建立第二份本地集合。 */
function getObjectProps(id: string | number) {
  return (
    props.controlledView?.getObjectProps(id) ?? {
      items: typeof id === "number" ? objectsByLabelId(id) : [],
      active: objectId.value,
    }
  );
}
/** 固定标签展开状态继续由原状态模块维护。 */
function isPinnedExpanded(id: number) {
  return legacy?.isPinnedExpanded(id) ?? false;
}
/** 仅旧入口使用固定分组，不改变原展开规则。 */
function handlePinnedToggle(id: number) {
  legacy?.handlePinnedToggle(id);
}
/** 固定对象可无标注，继续走旧属性打开逻辑。 */
function handleObjectActiveChange(id: string | number | null) {
  legacy?.handleObjectActiveChange(id);
}
function handleAnnotationActive(value: {
  objectId: string | number;
  annotationId: string | number;
}) {
  props.controlledView?.objectEvents["annotation-active"](value);
  legacy?.handleAnnotationActive(value);
}
function handleAnnotationDelete(value: {
  objectId: string | number;
  annotationId: string | number;
}) {
  props.controlledView?.objectEvents["annotation-delete"](value);
  legacy?.handleAnnotationDelete(value);
}

const ScenarioLabelForm = SCENARIO_TEMPLATE_COMPONENTS.label;
const ScenarioObjectForm = SCENARIO_TEMPLATE_COMPONENTS.object;
const route = useRoute();
/** 删除属于标注编辑能力，质检和查看模式均不显示危险操作。 */
const deleteEnabled = computed(
  () => !!props.controlledView || route.query.mode === "annotation",
);

/** 收起态由宿主分配的 iframe 宽度决定，布局不维护第二份开关状态。 */
const collapsed = ref(false);
let resizeObserver: ResizeObserver | undefined;
let panelMounted = false;

const keyword = ref("");

onMounted(() => {
  // 受控宿主自行分配尺寸并发送就绪消息，不能触发旧 2D 生命周期。
  if (!legacy) return;
  panelMounted = true;
  // 观察 iframe 视口而不是布局根节点：根节点保持 310px 下限时宽度不会随宿主收缩。
  const viewport = document.documentElement;
  const apply = (width: number) => {
    if (width === 0) return;
    collapsed.value = width <= COLLAPSED_MAX_WIDTH;
  };
  apply(viewport.clientWidth);
  resizeObserver = new ResizeObserver((entries) => {
    apply(entries[0]?.contentRect.width ?? 0);
  });
  resizeObserver.observe(viewport);
  // 入站处理器已在 setup 内注册，此时再请求快照；iframe load 早于 Vue 挂载，不能作为就绪信号。
  if (!props.loading) emit("label-ready");
});

watch(
  () => props.loading,
  (loading, previousLoading) => {
    // 数据加载结束后再请求宿主补发快照，避免空配置先进入可交互状态。
    if (panelMounted && previousLoading && !loading) emit("label-ready");
  },
);

onBeforeUnmount(() => {
  panelMounted = false;
  resizeObserver?.disconnect();
});

/** 请求宿主关闭标注对象 iframe，layout 不直接操作父窗口。 */
function handleClose() {
  emit("close");
}

/** 收起态请求宿主重新展开 iframe，展开后的宽度由宿主决定。 */
function handleExpand() {
  emit("expand");
}

/** 将对象搜索词交给具体业务，不在外壳中复制对象状态。 */
function handleFilter() {
  emit("filter", keyword.value.trim());
}

/** 标注对象入口在当前面板展开时保持原位，收起时请求宿主恢复右栏。 */
function handleAnnotationObjectsOpen() {
  if (collapsed.value) handleExpand();
}

/** 请求宿主打开质检批注 iframe。 */
function handleQualityOpen() {
  // 收起工具栏仍保留入口，必须先恢复宿主宽度才能显示质检面板。
  if (collapsed.value) handleExpand();
  emit("quality-open");
}
</script>

<style scoped lang="less">
/* 宿主按 310px 卡片 + 48px 工具栏分配宽度，不设更宽的固定下限。 */
.scenario-label-panel {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 48px;
  width: 100%;
  height: 100%;
  min-width: 310px;
  overflow: hidden;
  color: var(--dm-text);
  background: var(--dm-bg-layout);
  border-radius: 12px;
  box-shadow: 0 4px 16px rgb(0 0 0 / 6%);
}

.slp-loading {
  grid-column: 1 / -1;
}

/* 新宿主可显式接管 rail；旧调用方不传参数时仍使用原双列布局。 */
.scenario-label-panel--without-rail {
  grid-template-columns: minmax(0, 1fr);
  min-width: 0;
}

/* 宿主把整栏收到 48px 时只保留工具栏，作为再次展开的入口。 */
.scenario-label-panel--collapsed {
  grid-template-columns: 48px;
  min-width: 0;
  border-radius: 0;
  box-shadow: none;
}

.scenario-label-panel--collapsed .slp-panel {
  display: none;
}

:where(.scenario-label-panel:not(.scenario-label-panel--compact)) .slp-panel {
  display: flex;
  min-width: 0;
  min-height: 0;
  flex-direction: column;
  overflow: hidden;
  background: var(--dm-bg-container);
  border-right: 1px solid var(--dm-border-2);
}

:where(.scenario-label-panel:not(.scenario-label-panel--compact)) .slp-header {
  display: flex;
  flex: 0 0 72px;
  align-items: center;
  justify-content: space-between;
  padding: 0 16px;
  border-bottom: 1px solid var(--dm-border-2);
}

:where(.scenario-label-panel:not(.scenario-label-panel--compact)) .slp-title {
  margin: 0;
  color: var(--dm-text);
}

:where(.scenario-label-panel:not(.scenario-label-panel--compact))
  .slp-icon-button,
:where(.scenario-label-panel:not(.scenario-label-panel--compact))
  .slp-rail-button {
  color: var(--dm-text-2);
}

:where(.scenario-label-panel:not(.scenario-label-panel--compact))
  .slp-icon-button {
  display: inline-flex;
  width: 32px;
  height: 32px;
  align-items: center;
  justify-content: center;
  padding: 0;
  font-size: 0.2rem;
  line-height: 1;
}

:where(.scenario-label-panel:not(.scenario-label-panel--compact)) .slp-toolbar {
  display: flex;
  flex: 0 0 auto;
  padding: 12px;
  border-bottom: 1px solid var(--dm-border-2);
}

:where(.scenario-label-panel:not(.scenario-label-panel--compact)) .slp-search {
  width: 242px;
  height: 36px;
  flex: 0 0 242px;
}

:where(.scenario-label-panel:not(.scenario-label-panel--compact))
  .slp-filter-button {
  width: 36px;
  height: 36px;
  flex: 0 0 36px;
  padding: 0;
  font-size: 0.16rem;
}

:where(.scenario-label-panel:not(.scenario-label-panel--compact)) .slp-content {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 8px 12px;
}

:where(.scenario-label-panel:not(.scenario-label-panel--compact))
  .slp-content
  :deep(.scenario-label-form) {
  border: 0;
  border-radius: 0;
}

:where(.scenario-label-panel:not(.scenario-label-panel--compact))
  .slp-content
  :deep(.ant-collapse-item) {
  border-bottom: 0;
}

:where(.scenario-label-panel:not(.scenario-label-panel--compact))
  .slp-content
  :deep(.ant-collapse-content) {
  border-top: 0 !important;
}

:where(.scenario-label-panel:not(.scenario-label-panel--compact))
  .slp-content
  :deep(.ant-collapse-header) {
  min-height: 48px;
  align-items: center !important;
  padding: 8px 4px !important;
}

:where(.scenario-label-panel:not(.scenario-label-panel--compact))
  .slp-content
  :deep(.ant-collapse-expand-icon) {
  order: 3;
  padding-inline-end: 0 !important;
  font-size: 0.15rem;
}

:where(.scenario-label-panel:not(.scenario-label-panel--compact))
  .slp-content
  :deep(.ant-collapse-expand-icon svg) {
  width: 15px;
  height: 15px;
}

:where(.scenario-label-panel:not(.scenario-label-panel--compact))
  .slp-content
  :deep(.ant-collapse-header-text) {
  display: flex;
  flex: 1;
  min-width: 0;
  align-items: center;
}

:where(.scenario-label-panel:not(.scenario-label-panel--compact))
  .slp-content
  :deep(.ant-collapse-extra) {
  order: 2;
  margin-inline-end: 4px;
}

:where(.scenario-label-panel:not(.scenario-label-panel--compact))
  .slp-content
  :deep(.slf-actions .ant-btn) {
  width: 32px;
  height: 32px;
  font-size: 0.15rem;
}

:where(.scenario-label-panel:not(.scenario-label-panel--compact))
  .slp-content
  :deep(.slf-actions .ant-btn svg) {
  width: 15px;
  height: 15px;
}

:where(.scenario-label-panel:not(.scenario-label-panel--compact))
  .slp-label-dot {
  width: 8px;
  height: 8px;
  flex: 0 0 8px;
  margin-right: 10px;
  border-radius: 50%;
  background: var(--dm-primary);
}

:where(.scenario-label-panel:not(.scenario-label-panel--compact))
  .slp-label-name {
  overflow: hidden;
  color: var(--dm-text);
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

:where(.scenario-label-panel:not(.scenario-label-panel--compact))
  .slp-label-count {
  flex: 0 0 auto;
  color: var(--dm-text-2);
}

/* 对象卡片样式挂在面板根节点上，标签分组与底部固定标签共用同一套外观。 */
:where(.scenario-label-panel:not(.scenario-label-panel--compact))
  .slp-panel
  :deep(.sof-list) {
  gap: 8px;
  padding-bottom: 8px;
}

:where(.scenario-label-panel:not(.scenario-label-panel--compact))
  .slp-panel
  :deep(.sof-item) {
  min-height: 48px;
  gap: 8px;
  padding: 4px 8px;
  border-color: var(--dm-border);
  border-radius: 6px;
  line-height: 32px;
}

:where(.scenario-label-panel:not(.scenario-label-panel--compact))
  .slp-panel
  :deep(.sof-item--active) {
  border-color: var(--dm-primary);
  color: var(--dm-primary);
  background: var(--dm-primary-bg);
}

:where(.scenario-label-panel:not(.scenario-label-panel--compact))
  .slp-panel
  :deep(.sof-name) {
  font-weight: 500;
}

:where(.scenario-label-panel:not(.scenario-label-panel--compact))
  .slp-panel
  :deep(.sof-actions) {
  align-items: center;
  gap: 2px;
}

:where(.scenario-label-panel:not(.scenario-label-panel--compact))
  .slp-panel
  :deep(.sof-actions .ant-btn) {
  width: 28px;
  height: 28px;
  padding: 0;
  font-size: 0.15rem;
}

:where(.scenario-label-panel:not(.scenario-label-panel--compact))
  .slp-panel
  :deep(.sof-actions .ant-btn svg) {
  width: 15px;
  height: 15px;
}

:where(.scenario-label-panel:not(.scenario-label-panel--compact))
  .slp-object-index {
  display: inline-flex;
  width: 28px;
  height: 28px;
  flex: 0 0 28px;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  color: var(--dm-primary);
  background: var(--dm-primary-bg);
}

:where(.scenario-label-panel:not(.scenario-label-panel--compact))
  .slp-object-source {
  color: var(--dm-primary);
  font-size: 0.1rem;
  font-weight: 600;
  line-height: 16px;
}

:where(.scenario-label-panel:not(.scenario-label-panel--compact))
  .slp-object-source--human {
  color: var(--dm-success);
}

/* 固定标签固定在内容区下方，收起时只占一行标题高度。 */
:where(.scenario-label-panel:not(.scenario-label-panel--compact))
  .slp-global-labels {
  flex: 0 0 auto;
  border-top: 1px solid var(--dm-border-2);
}

:where(.scenario-label-panel:not(.scenario-label-panel--compact))
  .slp-global-group
  + .slp-global-group {
  border-top: 1px solid var(--dm-border-2);
}

:where(.scenario-label-panel:not(.scenario-label-panel--compact))
  .slp-global-header {
  display: flex;
  width: 100%;
  min-height: 60px;
  align-items: center;
  padding: 0 16px;
  border: 0;
  background: transparent;
  color: var(--dm-text);
  text-align: left;
  cursor: pointer;
}

:where(.scenario-label-panel:not(.scenario-label-panel--compact))
  .slp-global-list {
  max-height: 40vh;
  overflow: auto;
  /* 与标签分组内容的 16px 左边界对齐。 */
  padding: 0 16px 12px;
}

:where(.scenario-label-panel:not(.scenario-label-panel--compact))
  .slp-global-arrow {
  margin-left: auto;
  width: 15px;
  height: 15px;
  color: var(--dm-text-2);
  font-size: 0.15rem;
  transition: transform 0.2s;
}

:where(.scenario-label-panel:not(.scenario-label-panel--compact))
  .slp-global-arrow--collapsed {
  transform: rotate(-90deg);
}

:where(.scenario-label-panel:not(.scenario-label-panel--compact)) .slp-rail {
  display: flex;
  height: 100%;
  flex-direction: column;
  align-items: center;
  gap: 0;
  overflow: hidden;
  padding-top: 0;
  background: var(--dm-bg-layout);
}

:where(.scenario-label-panel:not(.scenario-label-panel--compact))
  .slp-rail-button {
  display: inline-flex;
  width: 48px;
  align-items: center;
  justify-content: center;
  padding: 0;
  font-size: 0.22rem;
}

/* 标注对象行对齐标题栏，质检批注行对齐搜索栏，两枚图标始终垂直居中。 */
:where(.scenario-label-panel:not(.scenario-label-panel--compact))
  .slp-rail-button:first-child {
  height: 72px;
  flex: 0 0 72px;
}

:where(.scenario-label-panel:not(.scenario-label-panel--compact))
  .slp-rail-button:nth-child(2) {
  height: 60px;
  flex: 0 0 60px;
}

:where(.scenario-label-panel:not(.scenario-label-panel--compact))
  .slp-rail-button
  svg {
  display: block;
  width: 22px;
  height: 22px;
}

:where(.scenario-label-panel:not(.scenario-label-panel--compact))
  .slp-rail-button--active {
  color: var(--dm-primary);
  background: var(--dm-bg-container);
}
:where(.scenario-label-panel:not(.scenario-label-panel--compact))
  .slp-rail-button--active:hover,
:where(.scenario-label-panel:not(.scenario-label-panel--compact))
  .slp-rail-button--active:focus {
  color: var(--dm-primary);
  background: var(--dm-bg-container);
}
/* 精简展示仅去掉公共装饰，标签/对象业务与模板仍由本组件统一提供。 */
.scenario-label-panel--compact {
  display: block;
  min-width: 0;
  height: auto;
  overflow: visible;
  border-radius: 0;
  box-shadow: none;
  background: transparent;
}
</style>
