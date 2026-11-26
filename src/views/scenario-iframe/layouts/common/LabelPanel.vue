<template>
  <section
    class="scenario-label-panel"
    :class="{
      'scenario-label-panel--compact': compact,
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
            class="slp-icon-button font-lg"
            :title="$t('scenarioIframeLayout.close')"
            :aria-label="$t('scenarioIframeLayout.close')"
            @click="handleClose"
          >
            <CloseCircleOutlined />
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
        <a-empty
          v-if="searchEmpty"
          :description="$t('scenarioIframeLayout.noSearchResults')"
        />
        <a-empty
          v-else-if="objectsEmpty"
          :description="$t('scenarioIframeLayout.noData')"
        />
        <!-- 多开分组各自展开：每个标签分组只渲染自己名下的对象。 -->
        <ScenarioLabelForm
          :key="controlledView?.key"
          :items="regularLabels"
          :active="labelId"
          :expand-token="labelExpandToken"
          :expanded-keys="searchExpandedKeys"
          object-actions
          :multiple="searching || !controlledView"
          :delete-enabled="
            deleteEnabled && !!controlledView && groupDeleteEnabled
          "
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
            <span class="slp-label-name font-sm">{{ item.label }}</span>
            <span class="slp-label-count font-sm">
              ({{ item.objectCount ?? 0 }})
            </span>
          </template>
          <template #default="{ label }">
            <ScenarioObjectForm
              class="font-base"
              v-bind="getObjectProps(label.id)"
              visibility-enabled
              :delete-enabled="deleteEnabled"
              :rename-enabled="
                deleteEnabled && !!controlledView && objectRenameEnabled
              "
              :disabled="disabled"
              v-on="objectEvents"
              @property-edit="handlePropertyEdit"
            >
              <template v-if="!controlledView" #prefix="{ item }">
                <span class="slp-object-index font-xxs">{{
                  getObjectIndex(item.id)
                }}</span>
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
                  :disabled="annotationDeleteDisabled"
                  @active="handleAnnotationActive"
                  @delete="handleAnnotationDelete"
                />
                <slot v-else name="object-suffix" :item="item">
                  <template v-if="!controlledView">
                    <span
                      v-if="item.sourceType === 'MODEL'"
                      class="slp-object-source font-xxs"
                    >
                      {{ $t("scenarioIframeLayout.objectSourceAi") }}
                    </span>
                    <span
                      v-else-if="item.sourceType === 'HUMAN'"
                      class="slp-object-source slp-object-source--human font-xxs"
                    >
                      {{ $t("scenarioIframeLayout.objectSourceHuman") }}
                    </span>
                  </template>
                </slot>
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
              @property-edit="handlePropertyEdit"
            >
              <template #prefix="{ item }">
                <span class="slp-object-index font-xxs">{{
                  getObjectIndex(item.id)
                }}</span>
              </template>
            </ScenarioObjectForm>
          </div>
        </section>
      </footer>
    </main>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { getPanelPermissions } from "./permissions";
import { useRoute } from "vue-router";
import {
  CloseCircleOutlined,
  DownOutlined,
  FilterOutlined,
  SearchOutlined,
} from "@ant-design/icons-vue";

import { SCENARIO_TEMPLATE_COMPONENTS } from "../../templates";
import ScenarioPanelLoading from "./ScenarioPanelLoading.vue";
import AnnotationList from "./AnnotationList.vue";
import type { ScenarioObjectFormItem } from "../../templates/types";
import type { ControlledLabelPanelView } from "./composables/useControlledLabelPanel";
import {
  useLabelPanelState,
  type LabelPanelEmit,
  type LabelPanelProps,
} from "./composables/useLabelPanelState";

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
      /** 2D 隐藏空普通分组；保留完整标签配置供快照解析及其他工作台使用。 */
      hideEmptyGroups?: boolean;
      /** 受控工作台可关闭分组批量删除或对象重命名入口。 */
      groupDeleteEnabled?: boolean;
      objectRenameEnabled?: boolean;
    }
  >(),
  {
    labels: () => [],
    objects: () => [],
    controlledView: undefined,
    loading: false,
    groupDeleteEnabled: true,
    objectRenameEnabled: true,
  },
);

const emit = defineEmits<LabelPanelEmit>();

// 接入模式在挂载时固定：受控面板不创建旧状态、不注册旧消息或自动保存。
// 旧入口在此注册 ACTIVE_FRAMEID_SYNC；未收到帧号时仍展示全量对象，供其他场景复用。
const route = useRoute();
const permissions = computed(() => getPanelPermissions(route));
const legacy = props.controlledView
  ? undefined
  : useLabelPanelState(props, emit, () => permissions.value.annotation);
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
const keyword = ref("");
const search = computed(() => keyword.value.trim().toLocaleLowerCase());
const searching = computed(() => Boolean(search.value));
const allRegularLabels = computed(
  () => props.controlledView?.labels ?? legacy?.regularLabels.value ?? [],
);
const regularLabels = computed(() =>
  allRegularLabels.value.filter(
    (label) =>
      (!props.hideEmptyGroups && !searching.value) ||
      getObjectProps(label.id).items.length > 0,
  ),
);
const pinnedLabels = computed(() =>
  (legacy?.pinnedLabels.value ?? []).filter(
    (label) => !searching.value || objectsByLabelId(label.id).length > 0,
  ),
);
// 仅临时展开命中分组，清空搜索后由模板恢复用户原有折叠状态。
const searchExpandedKeys = computed(() =>
  searching.value ? regularLabels.value.map((label) => label.id) : undefined,
);
const searchEmpty = computed(
  () =>
    searching.value &&
    !regularLabels.value.length &&
    !pinnedLabels.value.length,
);
// 2D 的普通对象区域独立展示空状态，底部全局标签仍可访问；搜索沿用专属提示。
const objectsEmpty = computed(
  () =>
    props.hideEmptyGroups && !searching.value && !regularLabels.value.length,
);
// 序号来自完整业务集合，搜索不能让“车2”的序号变成 1。
const objectIndexes = computed(() => {
  const indexes = new Map<string | number, number>();
  const labels = [
    ...allRegularLabels.value,
    ...(legacy?.pinnedLabels.value ?? []),
  ];
  for (const label of labels) {
    getAllObjectProps(label.id).items.forEach((item, index) => {
      indexes.set(item.id, index + 1);
    });
  }
  return indexes;
});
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
  return filterObjects(legacy?.objectsByLabelId(id) ?? []);
}
/** 保留完整对象集合供编号和业务动作使用，不将搜索结果写回宿主。 */
function getAllObjectProps(id: string | number) {
  return (
    props.controlledView?.getObjectProps(id) ?? {
      items: typeof id === "number" ? (legacy?.objectsByLabelId(id) ?? []) : [],
      active: objectId.value,
    }
  );
}
/** 只匹配对象名称，保留原对象及其标注、属性和显隐信息。 */
function filterObjects<T extends ScenarioObjectFormItem>(items: T[]): T[] {
  return search.value
    ? items.filter((item) =>
        item.label.toLocaleLowerCase().includes(search.value),
      )
    : items;
}
/** 公共模板只读取过滤后的展示集合，受控模式仍使用宿主确认的事件和选择。 */
function getObjectProps(id: string | number) {
  const objectProps = getAllObjectProps(id);
  return { ...objectProps, items: filterObjects(objectProps.items) };
}
/** 查询原始标签内序号，避免搜索结果重排编号。 */
function getObjectIndex(id: string | number) {
  return objectIndexes.value.get(id);
}
/** 固定标签展开状态继续由原状态模块维护。 */
function isPinnedExpanded(id: number) {
  return searching.value || (legacy?.isPinnedExpanded(id) ?? false);
}
/** 仅旧入口使用固定分组，不改变原展开规则。 */
function handlePinnedToggle(id: number) {
  // 搜索期间保持命中项可见，不能改写搜索前的固定分组折叠状态。
  if (searching.value) return;
  legacy?.handlePinnedToggle(id);
}
/** 固定对象可无标注，选中只改高亮，不打开属性面板。 */
function handleObjectActiveChange(id: string | number | null) {
  legacy?.handleObjectActiveChange(id);
}

/** 编辑图标才把该对象的属性快照发给属性面板并请求展开。 */
function handlePropertyEdit(id: string | number) {
  legacy?.handlePropertyEdit(id);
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
  if (annotationDeleteDisabled.value) return;
  props.controlledView?.objectEvents["annotation-delete"](value);
  legacy?.handleAnnotationDelete(value);
}

const ScenarioLabelForm = SCENARIO_TEMPLATE_COMPONENTS.label;
const ScenarioObjectForm = SCENARIO_TEMPLATE_COMPONENTS.object;
/** 删除属于标注编辑能力，质检和查看模式均不显示危险操作。 */
const deleteEnabled = computed(() => permissions.value.annotation);
/** 对象下框的删除与对象删除同一规则，质检模式只保留选中。 */
const annotationDeleteDisabled = computed(
  () => props.disabled || !deleteEnabled.value,
);

let panelMounted = false;

onMounted(() => {
  // 受控宿主自行分配尺寸并发送就绪消息，不能触发旧 2D 生命周期。
  if (!legacy) return;
  panelMounted = true;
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

/** 请求宿主关闭标注对象 iframe，layout 不直接操作父窗口。 */
function handleClose() {
  emit("close");
}

/** 保留筛选通知契约；关键词匹配已由本地展示集合即时完成。 */
function handleFilter() {
  emit("filter", keyword.value.trim());
}
</script>

<style scoped lang="less">
/* 场景工具栏由宿主渲染，iframe 只占业务面板区域。 */
.scenario-label-panel {
  display: block;
  width: 100%;
  height: 100%;
  min-width: 0;
  overflow: hidden;
  color: var(--dm-text);
  background: var(--dm-bg-layout);
  border-radius: 8px 0 0 8px;
  box-shadow: 0 4px 16px rgb(0 0 0 / 6%);
}

.scenario-label-panel:not(.scenario-label-panel--compact) {
  box-sizing: border-box;
  border: 1px solid var(--dm-border-2);
}

.slp-loading {
  width: 100%;
  height: 100%;
}

:where(.scenario-label-panel:not(.scenario-label-panel--compact)) .slp-panel {
  display: flex;
  /* 外层改为 block 后需显式满高，保证列表滚动和固定标签的底部位置。 */
  height: 100%;
  min-width: 0;
  min-height: 0;
  flex-direction: column;
  overflow: hidden;
  background: var(--dm-bg-container);
}

:where(.scenario-label-panel:not(.scenario-label-panel--compact)) .slp-header {
  display: flex;
  /* 固定标题栏总高度，避免列表挤压时偏离设计尺寸。 */
  box-sizing: border-box;
  flex: 0 0 auto;
  align-items: center;
  justify-content: space-between;
  padding: 12px 4px 12px 12px;
  border-bottom: 1px solid var(--dm-border-2);
}

:where(.scenario-label-panel:not(.scenario-label-panel--compact)) .slp-title {
  margin: 0;
  color: var(--dm-text);
}

:where(.scenario-label-panel:not(.scenario-label-panel--compact))
  .slp-icon-button {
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
  line-height: 1;
}

:where(.scenario-label-panel:not(.scenario-label-panel--compact)) .slp-toolbar {
  display: flex;
  flex: 0 0 auto;
  padding: 8px 12px;
  border-bottom: 1px solid var(--dm-border-2);
}

:where(.scenario-label-panel:not(.scenario-label-panel--compact)) .slp-search {
  /* 搜索框吸收剩余宽度，避免固定宽度在 308px 面板内撑出横向滚动。 */
  min-width: 0;
  height: 32px;
  width: auto;
  flex: 1 1 auto;
  border-radius: 3px;
}

.slp-search :deep(.ant-input-prefix) {
  color: var(--dm-text-2);
}

:where(.scenario-label-panel:not(.scenario-label-panel--compact))
  .slp-filter-button {
  width: 32px;
  height: 32px;
  flex: 0 0 32px;
  padding: 0;
  font-size: 0.16rem;
  border-radius: 3px;
  color: var(--dm-text-2);
}

:where(.scenario-label-panel:not(.scenario-label-panel--compact)) .slp-content {
  flex: 1;
  min-height: 0;
  overflow: auto;
  /* 仅保留左右留白，分组上下间距由标题自身提供。 */
  padding: 0 12px;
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
  align-items: center !important;
  /* 水平留白由内容区统一提供，避免分组标题额外缩进。 */
  padding: 4px 0 !important;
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
  /* 28px 操作区加上下内边距、边框，组成 36px 标准行。 */
  box-sizing: border-box;
  min-height: 36px;
  gap: 8px;
  padding: 3px 8px;
  border-color: var(--dm-border);
  border-radius: 6px;
  line-height: 28px;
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
  font-weight: 400;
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

/* 删除与显隐图标使用相同灰色，危险操作语义和禁用态保持不变。 */
:where(.scenario-label-panel:not(.scenario-label-panel--compact))
  .slp-panel
  :deep(.sof-actions .ant-btn-dangerous:not(:disabled)) {
  color: var(--dm-text-2);
}

:where(.scenario-label-panel:not(.scenario-label-panel--compact))
  .slp-panel
  :deep(.sof-actions .ant-btn svg) {
  width: 15px;
  height: 15px;
}

/* 仅调整对象行显隐与删除图标，分组标题继续使用 15px 图标。 */
:where(.scenario-label-panel:not(.scenario-label-panel--compact))
  .slp-panel
  :deep(.sof-actions .anticon-eye svg),
:where(.scenario-label-panel:not(.scenario-label-panel--compact))
  .slp-panel
  :deep(.sof-actions .anticon-eye-invisible svg) {
  width: 14px;
  height: 14px;
}

:where(.scenario-label-panel:not(.scenario-label-panel--compact))
  .slp-panel
  :deep(.sof-actions .anticon-delete svg) {
  width: 13px;
  height: 13px;
}

:where(.scenario-label-panel:not(.scenario-label-panel--compact))
  .slp-object-index {
  display: inline-flex;
  width: 18px;
  height: 18px;
  flex: 0 0 18px;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  color: var(--dm-primary);
  background: var(--dm-primary-bg);
}

:where(.scenario-label-panel:not(.scenario-label-panel--compact))
  .slp-object-source {
  color: var(--dm-primary);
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
  /* 与普通对象内容区共用 12px 左右边距，保持卡片、序号及名称对齐。 */
  padding: 0 12px 12px;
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
