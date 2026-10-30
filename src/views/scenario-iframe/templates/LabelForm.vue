<template>
  <a-collapse
    v-model:active-key="displayActiveKeys"
    class="scenario-label-form"
    :accordion="!multiple"
    @change="handleCollapseChange"
  >
    <a-collapse-panel v-for="item in items" :key="item.id">
      <template #header>
        <slot name="header" :item="item">
          <slot name="prefix" :item="item" />
          <span class="slf-name" :title="item.label">{{ item.label }}</span>
          <span v-if="item.objectCount !== undefined" class="slf-count">
            {{
              $t("scenarioTemplates.objectCount", { count: item.objectCount })
            }}
          </span>
        </slot>
      </template>
      <template v-if="objectActions" #extra>
        <!-- 标签动作不展开/折叠面板，业务集合由外层 layout 统一维护。 -->
        <span class="slf-actions" @click.stop>
          <a-button
            type="text"
            size="small"
            :disabled="!item.objectCount"
            :title="$t(getVisibilityTitle(item))"
            :aria-label="$t(getVisibilityTitle(item))"
            @click="handleVisibilityChange(item)"
          >
            <EyeInvisibleOutlined v-if="item.visible === false" />
            <EyeOutlined v-else />
          </a-button>
          <a-popconfirm
            v-if="deleteEnabled && !disabled"
            :title="$t('scenarioTemplates.deleteLabelObjectsTitle')"
            :description="
              $t('scenarioTemplates.deleteLabelObjectsConfirm', {
                name: item.label,
              })
            "
            :ok-text="$t('scenarioTemplates.confirmDelete')"
            :cancel-text="$t('scenarioTemplates.cancel')"
            :ok-button-props="{ danger: true }"
            :disabled="disabled || !item.objectCount"
            @confirm="handleObjectsDelete(item)"
          >
            <a-button
              type="text"
              size="small"
              danger
              :disabled="disabled || !item.objectCount"
              :title="$t('scenarioTemplates.deleteLabelObjectsTitle')"
              :aria-label="$t('scenarioTemplates.deleteLabelObjectsTitle')"
              ><DeleteOutlined
            /></a-button>
          </a-popconfirm>
        </span>
      </template>
      <slot :label="item" />
    </a-collapse-panel>
  </a-collapse>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import {
  DeleteOutlined,
  EyeInvisibleOutlined,
  EyeOutlined,
} from "@ant-design/icons-vue";

import type { ScenarioLabelFormItem, ScenarioTemplateItemId } from "./types";

const props = withDefaults(
  defineProps<{
    /** 仅接收标签展示模型；数量与可见性由 layout 聚合。 */
    items?: ScenarioLabelFormItem[];
    /** 父级选择与本地展开分离，折叠不会取消业务选择。 */
    active?: ScenarioTemplateItemId | null;
    /** 工作台已接通对象批量操作时显式开启，默认保持简单标签列表。 */
    objectActions?: boolean;
    /** 工作台已接通标签批量删除时显式开启，默认不展示危险操作。 */
    deleteEnabled?: boolean;
    /** 多开模式允许各标签独立展开，首次只展开当前标签。 */
    multiple?: boolean;
    /**
     * 每次递增都展开当前 active 分组。
     * 用户可以折叠当前标签，此时 active 不变，需要单独的展开信号。
     */
    expandToken?: number;
    /** 搜索时临时覆盖展示分组，移除后恢复用户原有折叠状态。 */
    expandedKeys?: ScenarioTemplateItemId[];
    /** 保留只读调用契约；当前模板仅提供查看、选择与临时显隐。 */
    disabled?: boolean;
  }>(),
  {
    items: () => [],
    active: null,
    objectActions: false,
    deleteEnabled: false,
    multiple: false,
    expandToken: undefined,
    expandedKeys: undefined,
    disabled: false,
  },
);

const emit = defineEmits<{
  /** 不发送折叠空值，兼容已有标签选择契约。 */
  (event: "active-change", value: ScenarioTemplateItemId): void;
  /** 只指定标签与目标状态，由 layout 找到所属对象及绘制标注。 */
  (
    event: "visibility-change",
    value: { labelId: ScenarioTemplateItemId; visible: boolean },
  ): void;
  /** 此事件删除所属对象，调用方不得将它解释为删除标签配置。 */
  (event: "objects-delete", value: ScenarioLabelFormItem): void;
}>();

const activeKeys = ref<string | string[]>("");
const multipleInitialized = ref(false);

// 搜索只覆盖展示，折叠操作及父级选择均不能覆盖搜索前的展开状态。
const displayActiveKeys = computed({
  get: () => props.expandedKeys?.map(String) ?? activeKeys.value,
  set: (value: string | string[]) => {
    if (props.expandedKeys === undefined) activeKeys.value = value;
  },
});

/** 根据父级激活标签同步展开项；多开模式不覆盖用户已打开的分组。 */
function syncActiveKey(active: ScenarioTemplateItemId | null | undefined) {
  const activeKey =
    active === null || active === undefined ? "" : String(active);
  if (!props.multiple) {
    activeKeys.value = activeKey;
    return;
  }
  const currentKeys = Array.isArray(activeKeys.value)
    ? activeKeys.value
    : activeKeys.value
      ? [activeKeys.value]
      : [];
  if (activeKey && !currentKeys.includes(activeKey)) {
    activeKeys.value = [...currentKeys, activeKey];
  }
}

/** 多开模式首次只展开当前标签，之后允许用户独立展开其他分组。 */
function syncMultipleItems() {
  if (!props.multiple || multipleInitialized.value) return;
  const activeKey =
    props.active === null || props.active === undefined
      ? String(props.items[0]?.id ?? "")
      : String(props.active);
  activeKeys.value = activeKey ? [activeKey] : [];
  multipleInitialized.value = true;
}

/** 单开模式同步业务标签；多开仅改变展示状态，不覆盖业务选择。 */
function handleCollapseChange(value: string | number | Array<string | number>) {
  // 临时展开不代表业务标签选择，避免搜索意外改变当前对象上下文。
  if (props.expandedKeys !== undefined) return;
  if (props.multiple) return;
  const key = Array.isArray(value) ? value[0] : value;
  if (key === undefined || key === "") return;
  const activeItem = props.items.find(
    (item) => String(item.id) === String(key),
  );
  if (activeItem) emit("active-change", activeItem.id);
}

/** 显隐文案表达点击后的动作；标签状态由 layout 聚合。 */
function getVisibilityTitle(item: ScenarioLabelFormItem) {
  return item.visible === false
    ? "scenarioTemplates.showLabelObjects"
    : "scenarioTemplates.hideLabelObjects";
}

/** 只提交目标状态，避免标签模板自行维护第二份对象数据。 */
function handleVisibilityChange(item: ScenarioLabelFormItem) {
  if (!props.objectActions || !item.objectCount) return;
  emit("visibility-change", {
    labelId: item.id,
    visible: item.visible === false,
  });
}

/** 确认后重新检查当前权限与标签，防止浮层打开期间数据失效。 */
function handleObjectsDelete(item: ScenarioLabelFormItem) {
  const current = props.items.find((label) => label.id === item.id);
  if (
    props.disabled ||
    !props.objectActions ||
    !props.deleteEnabled ||
    !current?.objectCount
  )
    return;
  emit("objects-delete", current);
}

// 父级切换标签时同步展开项；多开模式首次渲染只展开当前分组。
watch(() => props.active, syncActiveKey, { immediate: true });
// 画布选中或新建时，即使当前标签没有变化，也重新展开被折叠的分组。
watch(
  () => props.expandToken,
  (token) => {
    if (token == null) return;
    syncActiveKey(props.active);
  },
);
watch(
  () => props.items,
  () => syncMultipleItems(),
  { immediate: true },
);
watch(
  () => props.multiple,
  () => {
    multipleInitialized.value = false;
    syncMultipleItems();
    syncActiveKey(props.active);
  },
);
</script>

<style lang="less" scoped>
.scenario-label-form {
  width: 100%;
  height: 100%;
  background: var(--dm-bg-container);
  border-color: var(--dm-border);
  /* iframe 通过主题变量切换颜色，避免组件默认黑字覆盖深色主题。 */
  :deep(.ant-collapse-header) {
    color: var(--dm-text);
  }
  :deep(.ant-collapse-item),
  :deep(.ant-collapse-content) {
    border-color: var(--dm-border);
  }
  :deep(.ant-collapse-content) {
    color: var(--dm-text);
    background: var(--dm-bg-container);
  }
  :deep(.ant-collapse-content .ant-collapse-content-box) {
    padding: 0;
  }
}

.slf-name {
  overflow-wrap: anywhere;
}

.slf-count {
  margin-left: 8px;
  color: var(--dm-text-3);
  white-space: nowrap;
}

.slf-actions {
  display: inline-flex;
  flex-shrink: 0;
}

.slf-actions :deep(.ant-btn:not(.ant-btn-dangerous):not(:disabled)) {
  color: var(--dm-text-2);
}

.slf-actions :deep(.ant-btn:disabled) {
  color: var(--dm-text-disabled);
}
</style>
