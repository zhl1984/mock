<template>
  <a-collapse
    v-model:active-key="activeKeys"
    class="scenario-label-form"
    accordion
    @change="handleCollapseChange"
  >
    <a-collapse-panel v-for="item in items" :key="item.id">
      <template #header>
        <span class="slf-name" :title="item.label">{{ item.label }}</span>
        <span v-if="item.objectCount !== undefined" class="slf-count">
          {{ $t("scenarioTemplates.objectCount", { count: item.objectCount }) }}
        </span>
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
import { ref, watch } from "vue";
import {
  DeleteOutlined,
  EyeInvisibleOutlined,
  EyeOutlined,
} from "@ant-design/icons-vue";

import type { ScenarioLabelPanelLabel } from "../type";

const props = withDefaults(
  defineProps<{
    /** 仅接收标签展示模型；数量与可见性由 layout 聚合。 */
    items?: ScenarioLabelPanelLabel[];
    /** 父级选择与本地展开分离，折叠不会取消业务选择。 */
    active?: number | null;
    /** 工作台已接通对象批量操作时显式开启，默认保持简单标签列表。 */
    objectActions?: boolean;
    /** 禁止删除业务对象，允许只读查看时临时改变显隐。 */
    disabled?: boolean;
  }>(),
  { items: () => [], active: null, objectActions: false, disabled: false },
);

const emit = defineEmits<{
  /** 不发送折叠空值，兼容已有标签选择契约。 */
  (event: "active-change", value: number): void;
  /** 只指定标签与目标状态，由 layout 找到所属对象及绘制标注。 */
  (
    event: "visibility-change",
    value: { labelId: number; visible: boolean },
  ): void;
  /** 此事件删除所属对象，调用方不得将它解释为删除标签配置。 */
  (event: "objects-delete", value: ScenarioLabelPanelLabel): void;
}>();

const activeKeys = ref<string | string[]>("");

/** 根据父级激活标签同步手风琴展开项。 */
function syncActiveKey(active: number | null | undefined) {
  activeKeys.value =
    active === null || active === undefined ? "" : String(active);
}

/** 仅将展开项同步给父级，折叠不改变已选择标签及属性上下文。 */
function handleCollapseChange(value: string | number | Array<string | number>) {
  const key = Array.isArray(value) ? value[0] : value;
  if (key === undefined || key === "") return;
  const activeId = Number(key);
  if (Number.isInteger(activeId)) emit("active-change", activeId);
}

/** 显隐文案表达点击后的动作；标签状态由 layout 聚合。 */
function getVisibilityTitle(item: ScenarioLabelPanelLabel) {
  return item.visible === false
    ? "scenarioTemplates.showLabelObjects"
    : "scenarioTemplates.hideLabelObjects";
}

/** 只提交目标状态，避免标签模板自行维护第二份对象数据。 */
function handleVisibilityChange(item: ScenarioLabelPanelLabel) {
  if (!props.objectActions || !item.objectCount) return;
  emit("visibility-change", {
    labelId: item.id,
    visible: item.visible === false,
  });
}

/** 确认后重新检查当前权限与标签，防止浮层打开期间数据失效。 */
function handleObjectsDelete(item: ScenarioLabelPanelLabel) {
  const current = props.items.find((label) => label.id === item.id);
  if (props.disabled || !props.objectActions || !current?.objectCount) return;
  emit("objects-delete", current);
}

// 父级切换标签时同步展开项；组件卸载后 Vue 自动停止监听。
watch(() => props.active, syncActiveKey, { immediate: true });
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
