<template>
  <div class="scenario-object-form">
    <div v-if="items.length === 0" class="sof-empty">
      {{ $t("scenarioTemplates.noObjects") }}
    </div>
    <div v-else class="sof-list">
      <div
        v-for="(item, index) in items"
        :key="item.id"
        class="sof-item"
        :class="getObjectClasses(item)"
        @click="handleActiveChange(item.id)"
      >
        <slot name="prefix" :item="item" :index="index" />
        <!-- 重命名草稿只存在当前模板，保存时只回传单个对象补丁。 -->
        <a-input
          v-if="isRenaming(item)"
          v-model:value="editingName"
          class="sof-name-input"
          :disabled="disabled"
          :aria-label="$t('scenarioTemplates.objectName')"
          :status="getRenameInputStatus()"
          @click.stop
          @press-enter.stop="handleSaveRename(item)"
          @keydown.esc.stop="handleCancelRename"
        />
        <!-- 名称使用原生按钮支持键盘选择，和行点击共用同一选择契约。 -->
        <button
          v-else
          type="button"
          class="sof-name"
          :title="item.label"
          :aria-pressed="item.id === active"
          @click.stop="handleActiveChange(item.id)"
        >
          {{ item.label }}
        </button>
        <slot name="suffix" :item="item" :index="index" />
        <span class="sof-actions" @click.stop>
          <!-- 质检入口独立于编辑禁用态，目标始终取被点击对象。 -->
          <a-button
            v-if="qualityCommentEnabled"
            type="text"
            size="small"
            :title="$t('scenarioQuality.qualityAction')"
            :aria-label="$t('scenarioQuality.qualityAction')"
            @click="handleQualityComment(item.id)"
          >
            <CommentOutlined />
          </a-button>
          <!-- 重命名能力由工作台显式开启，未开启的平台不渲染入口。 -->
          <template v-if="isRenaming(item)">
            <a-button
              type="text"
              size="small"
              :disabled="disabled"
              :title="$t('scenarioTemplates.saveName')"
              :aria-label="$t('scenarioTemplates.saveName')"
              @click="handleSaveRename(item)"
            >
              <CheckOutlined />
            </a-button>
            <a-button
              type="text"
              size="small"
              :title="$t('scenarioTemplates.cancelRename')"
              :aria-label="$t('scenarioTemplates.cancelRename')"
              @click="handleCancelRename"
            >
              <CloseOutlined />
            </a-button>
          </template>
          <a-button
            v-else-if="renameEnabled"
            type="text"
            size="small"
            :disabled="disabled"
            :title="$t('scenarioTemplates.rename')"
            :aria-label="$t('scenarioTemplates.rename')"
            @click="handleStartRename(item)"
          >
            <EditOutlined />
          </a-button>
          <!-- 属性编辑始终可见，查看和质检模式也用来打开属性，不随只读隐藏。 -->
          <a-button
            type="text"
            size="small"
            :title="$t('scenarioTemplates.editProperty')"
            :aria-label="$t('scenarioTemplates.editProperty')"
            @click="handlePropertyEdit(item.id)"
          >
            <EditOutlined />
          </a-button>
          <a-button
            v-if="visibilityEnabled"
            type="text"
            size="small"
            :title="$t(getVisibilityTitle(item))"
            :aria-label="$t(getVisibilityTitle(item))"
            @click="handleVisibilityChange(item)"
          >
            <EyeInvisibleOutlined v-if="item.visible === false" />
            <EyeOutlined v-else />
          </a-button>
          <a-button
            v-if="deleteEnabled"
            type="text"
            size="small"
            danger
            :disabled="disabled"
            :title="$t('scenarioTemplates.deleteObject')"
            :aria-label="$t('scenarioTemplates.deleteObject')"
            @click="handleDelete(item)"
          >
            <DeleteOutlined />
          </a-button>
        </span>
        <!-- 空名称留在编辑态就地提示，不提交到业务集合。 -->
        <span
          v-if="isRenaming(item) && renameInvalid"
          class="sof-name-error"
          role="alert"
        >
          {{ $t("scenarioTemplates.nameRequired") }}
        </span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts" generic="T extends ScenarioObjectFormItem">
import { ref, watch } from "vue";
import {
  CheckOutlined,
  CloseOutlined,
  CommentOutlined,
  DeleteOutlined,
  EditOutlined,
  EyeInvisibleOutlined,
  EyeOutlined,
} from "@ant-design/icons-vue";

import type { ScenarioObjectFormItem, ScenarioTemplateItemId } from "./types";

const props = withDefaults(
  defineProps<{
    /** 父级传入当前标签下的对象；本组件只生成单对象补丁，不原地修改。 */
    items?: T[];
    /** 对象激活由 layout 与场景同步，点击已激活对象发出 null。 */
    active?: ScenarioTemplateItemId | null;
    /** 工作台接通显隐消息后启用，默认避免出现无响应的操作按钮。 */
    visibilityEnabled?: boolean;
    /** 布局接通对象质检后显式启用，与标注编辑权限分开。 */
    qualityCommentEnabled?: boolean;
    /** 布局接通对象删除消息后显式启用，默认不展示危险操作。 */
    deleteEnabled?: boolean;
    /** 需要行内重命名的平台显式启用；模板只发出单对象名称补丁。 */
    renameEnabled?: boolean;
    /** 只读禁止修改业务数据，选择与临时显隐仍然可用。 */
    disabled?: boolean;
  }>(),
  {
    items: () => [],
    active: null,
    visibilityEnabled: false,
    qualityCommentEnabled: false,
    deleteEnabled: false,
    renameEnabled: false,
    disabled: false,
  },
);

// 平台自定义内容取调用方自己的对象类型，序号、来源标记等字段不进入公共模型。
defineSlots<{
  /** 行首自定义内容，例如对象序号。 */
  prefix?: (scope: { item: T; index: number }) => unknown;
  /** 行尾自定义内容，例如对象来源标记。 */
  suffix?: (scope: { item: T; index: number }) => unknown;
}>();

const emit = defineEmits<{
  /** 仅通知对象身份，目标快照和弹窗由布局负责。 */
  (event: "quality-comment", value: { objectId: ScenarioTemplateItemId }): void;
  /** 模板不做二次确认，直接发出被点击对象，是否确认由 layout 编排。 */
  (event: "delete", value: ScenarioObjectFormItem): void;
  /** 名称属于业务数据，模板只发出单对象补丁，由 layout 决定是否落库。 */
  (
    event: "rename",
    value: { objectId: ScenarioTemplateItemId; label: string },
  ): void;
  /** 模板不隐式选择其他对象，空值让父级同步清空属性上下文。 */
  (event: "active-change", value: ScenarioTemplateItemId | null): void;
  /** 只通知被点击对象，是否打开属性面板由 layout 决定。 */
  (event: "property-edit", value: ScenarioTemplateItemId): void;
  /** 显隐无需复制关联列表，调用方从自己的唯一对象状态读取关系。 */
  (
    event: "visibility-change",
    value: { objectId: ScenarioTemplateItemId; visible: boolean },
  ): void;
}>();

// 仅保存重命名的临时草稿；业务名称仍以父级对象为唯一数据源。
const editingId = ref<ScenarioTemplateItemId | null>(null);
const editingName = ref("");
const renameInvalid = ref(false);

/** 未开启重命名能力的平台即使存在草稿残留也不进入编辑态。 */
function isRenaming(item: ScenarioObjectFormItem) {
  return props.renameEnabled && editingId.value === item.id;
}

/** 空名称的输入框使用错误态提示，未触发校验时保持默认样式。 */
function getRenameInputStatus(): "error" | undefined {
  return renameInvalid.value ? "error" : undefined;
}

/** 进入当前对象的重命名编辑态；只读或未启用能力时不响应。 */
function handleStartRename(item: ScenarioObjectFormItem) {
  if (props.disabled || !props.renameEnabled) return;
  editingId.value = item.id;
  editingName.value = item.label;
  renameInvalid.value = false;
}

/** 保存名称只发出单对象补丁；空名称留在编辑态，不修改业务数据。 */
function handleSaveRename(item: ScenarioObjectFormItem) {
  // 父级可能在编辑期间切到只读或更换对象，提交前再次校验目标。
  if (props.disabled || !props.renameEnabled || editingId.value !== item.id)
    return;
  const label = editingName.value.trim();
  // 空白不能作为对象名称提交，保留输入以便直接修正。
  if (!label) {
    renameInvalid.value = true;
    return;
  }
  handleCancelRename();
  emit("rename", { objectId: item.id, label });
}

/** 撤销当前重命名草稿，不修改对象列表。 */
function handleCancelRename() {
  editingId.value = null;
  editingName.value = "";
  renameInvalid.value = false;
}

/** 不切换当前选择，只发送仍存在的被点击对象。 */
function handleQualityComment(objectId: ScenarioTemplateItemId) {
  if (
    !props.qualityCommentEnabled ||
    !props.items.some((item) => item.id === objectId)
  )
    return;
  emit("quality-comment", { objectId });
}

/** 删除入口仅发送仍存在的完整对象，模板不直接修改 props。 */
function handleDelete(item: ScenarioObjectFormItem) {
  if (props.disabled || !props.deleteEnabled) return;
  if (!props.items.some((candidate) => candidate.id === item.id)) return;
  emit("delete", item);
}

/** 当前对象展示状态只从父级模型派生，不另存显隐或激活状态。 */
function getObjectClasses(item: ScenarioObjectFormItem) {
  return {
    "sof-item--active": item.id === props.active,
    "sof-item--hidden": item.visible === false,
  };
}

/** 显隐按钮展示目标操作，未提供状态的旧对象按可见处理。 */
function getVisibilityTitle(item: ScenarioObjectFormItem) {
  return item.visible === false
    ? "scenarioTemplates.showObject"
    : "scenarioTemplates.hideObject";
}

/** 显隐为临时浏览操作，只发出意图，由 layout 同步场景绘制器。 */
function handleVisibilityChange(item: ScenarioObjectFormItem) {
  if (!props.visibilityEnabled) return;
  emit("visibility-change", {
    objectId: item.id,
    visible: item.visible === false,
  });
}

/** 打开属性只发出对象身份；只读仍允许查看，因此不检查 disabled。 */
function handlePropertyEdit(id: ScenarioTemplateItemId) {
  if (!props.items.some((item) => item.id === id)) return;
  emit("property-edit", id);
}

/** 切换对象激活状态；再次点击当前对象允许取消选择。 */
function handleActiveChange(id: ScenarioTemplateItemId) {
  handleCancelRename();
  emit("active-change", props.active === id ? null : id);
}

// 画布或父级改变选择时丢弃未确认名称；监听随组件卸载自动停止。
watch(() => props.active, handleCancelRename);

// 只读切换、能力关闭或编辑对象被父级移除时撤销草稿，避免失效编辑提交到新上下文。
// Vue 在组件卸载时停止监听，不留下跨 iframe 生命周期的订阅。
watch(
  [() => props.disabled, () => props.renameEnabled, () => props.items],
  () => {
    if (
      props.disabled ||
      !props.renameEnabled ||
      !props.items.some((item) => item.id === editingId.value)
    )
      handleCancelRename();
  },
);
</script>

<style scoped>
.scenario-object-form {
  width: 100%;
  height: 100%;
  color: var(--dm-text);
}

.sof-empty {
  padding: 16px;
  color: var(--dm-text-3);
}

.sof-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.sof-item {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  min-height: 44px;
  line-height: 32px;
  padding: 6px 8px;
  border: 1px solid transparent;
  cursor: pointer;
}

.sof-item--active {
  border-color: var(--dm-primary);
  background: var(--dm-primary-bg);
}

.sof-item--hidden .sof-name {
  color: var(--dm-text-3);
}

.sof-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.sof-name-input {
  flex: 1;
  min-width: 0;
  color: var(--dm-text);
  background: var(--dm-bg-container);
  border-color: var(--dm-border);
}

.sof-name-error {
  flex-basis: 100%;
  color: var(--dm-error);
}

.sof-actions {
  display: inline-flex;
  flex-shrink: 0;
}

/* 普通图标随 iframe 主题切换；删除操作继续使用组件库危险色。 */
.sof-actions :deep(.ant-btn:not(.ant-btn-dangerous):not(:disabled)) {
  color: var(--dm-text-2);
}

.sof-actions :deep(.ant-btn:disabled) {
  color: var(--dm-text-disabled);
}
</style>
