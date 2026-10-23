<template>
  <div class="scenario-object-form">
    <div v-if="items.length === 0" class="sof-empty">
      {{ $t("scenarioTemplates.noObjects") }}
    </div>
    <div v-else class="sof-list">
      <div
        v-for="item in items"
        :key="item.id"
        class="sof-item"
        :class="getObjectClasses(item)"
        @click="handleActiveChange(item.id)"
      >
        <a-input
          v-if="editingId === item.id"
          v-model:value="editingName"
          class="sof-name-input"
          :disabled="disabled"
          :aria-label="$t('scenarioTemplates.objectName')"
          :status="renameInvalid ? 'error' : undefined"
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
          <!-- 编辑草稿只存在当前模板，不修改父级对象或属性 values。 -->
          <template v-if="editingId === item.id">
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
          <template v-else>
            <a-button
              type="text"
              size="small"
              :disabled="disabled"
              :title="$t('scenarioTemplates.rename')"
              :aria-label="$t('scenarioTemplates.rename')"
              @click="handleStartRename(item)"
            >
              <EditOutlined />
            </a-button>
          </template>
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
          <!-- 删除确认在组件上下文内渲染，继承工作台的主题和国际化。 -->
          <a-popconfirm
            :title="$t('scenarioTemplates.deleteObject')"
            :description="
              $t('scenarioTemplates.deleteObjectConfirm', { name: item.label })
            "
            :ok-text="$t('scenarioTemplates.confirmDelete')"
            :cancel-text="$t('scenarioTemplates.cancel')"
            :ok-button-props="{ danger: true }"
            :disabled="disabled"
            @confirm="handleDelete(item)"
          >
            <a-button
              type="text"
              size="small"
              danger
              :disabled="disabled"
              :title="$t('scenarioTemplates.deleteObject')"
              :aria-label="$t('scenarioTemplates.deleteObject')"
            >
              <DeleteOutlined />
            </a-button>
          </a-popconfirm>
        </span>
        <span
          v-if="editingId === item.id && renameInvalid"
          class="sof-name-error"
          role="alert"
        >
          {{ $t("scenarioTemplates.nameRequired") }}
        </span>
        <!-- 对象只保存标注 ID，直接展示已有关系，不推断标注名称或绘制数据。 -->
        <ul v-if="item.annotations.length" class="sof-annotations">
          <li
            v-for="annotationKey in item.annotations"
            :key="annotationKey"
            class="sof-annotation"
            :class="{
              'sof-annotation--active': annotationKey === props.annotationId,
            }"
            @click.stop="handleAnnotationActive(item.id, annotationKey)"
          >
            <button
              type="button"
              class="sof-annotation-name"
              @click.stop="handleAnnotationActive(item.id, annotationKey)"
            >
              {{ annotationKey }}
            </button>
            <a-popconfirm
              :title="$t('scenarioTemplates.deleteAnnotation')"
              :description="
                $t('scenarioTemplates.deleteAnnotationConfirm', {
                  id: annotationKey,
                })
              "
              :ok-text="$t('scenarioTemplates.confirmDelete')"
              :cancel-text="$t('scenarioTemplates.cancel')"
              :ok-button-props="{ danger: true }"
              :disabled="disabled"
              @confirm="handleAnnotationDelete(item.id, annotationKey)"
            >
              <a-button
                type="text"
                size="small"
                danger
                :disabled="disabled"
                :title="$t('scenarioTemplates.deleteAnnotation')"
                :aria-label="$t('scenarioTemplates.deleteAnnotation')"
                class="sof-annotation-delete"
                @click.stop
              >
                <DeleteOutlined />
              </a-button>
            </a-popconfirm>
          </li>
        </ul>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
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

import type { ScenarioLabelPanelObject } from "../type";

const props = withDefaults(
  defineProps<{
    /** 父级传入当前标签下的对象；本组件只生成列表补丁，不原地修改。 */
    items?: ScenarioLabelPanelObject[];
    /** 对象激活由 layout 与场景同步，点击已激活对象发出 null。 */
    active?: string | number | null;
    /** 标注激活独立于对象激活，用于定位同一对象下不同绘制结果。 */
    annotationId?: string | number | null;
    /** 工作台接通显隐消息后启用，默认避免出现无响应的操作按钮。 */
    visibilityEnabled?: boolean;
    /** 布局接通对象质检后显式启用，与标注编辑权限分开。 */
    qualityCommentEnabled?: boolean;
    /** 只读禁止修改业务数据，选择与临时显隐仍然可用。 */
    disabled?: boolean;
  }>(),
  {
    items: () => [],
    active: null,
    annotationId: null,
    visibilityEnabled: false,
    qualityCommentEnabled: false,
    disabled: false,
  },
);

const emit = defineEmits<{
  /** 仅通知对象身份，目标快照和弹窗由布局负责。 */
  (event: "quality-comment", value: { objectId: string | number }): void;
  /** 兼容旧布局：重命名与对象删除均回传当前标签下完整对象列表。 */
  (event: "list-change", value: ScenarioLabelPanelObject[]): void;
  /** 模板不隐式选择其他对象，空值让父级同步清空属性上下文。 */
  (event: "active-change", value: string | number | null): void;
  /** 浏览已有标注的意图，具体定位由工作台绘制器执行。 */
  (
    event: "annotation-active",
    value: { objectId: string | number; annotationId: string | number },
  ): void;
  /** 确认删除真实标注，而非仅断开对象关系。 */
  (
    event: "annotation-delete",
    value: { objectId: string | number; annotationId: string | number },
  ): void;
  // 保留旧事件签名，关联/合并尚未形成实现契约，因此不显示操作入口。
  (event: "relate", value: ScenarioLabelPanelObject): void;
  (event: "merge", value: ScenarioLabelPanelObject): void;
  /** 携带完整对象，避免列表变化后调用方找不到需要删除的关联标注。 */
  (event: "delete", value: ScenarioLabelPanelObject): void;
  /** 显隐无需复制关联列表，调用方从自己的唯一对象状态读取关系。 */
  (
    event: "visibility-change",
    value: { objectId: string | number; visible: boolean },
  ): void;
}>();

// 仅保存重命名的临时草稿；切换组件后不会产生第二份业务数据源。
const editingId = ref<string | number | null>(null);
const editingName = ref("");
const renameInvalid = ref(false);

/** 不切换当前选择，只发送仍存在的被点击对象。 */
function handleQualityComment(objectId: string | number) {
  if (
    !props.qualityCommentEnabled ||
    !props.items.some((item) => item.id === objectId)
  )
    return;
  emit("quality-comment", { objectId });
}

/** 当前对象展示状态只从父级模型派生，不另存显隐或激活状态。 */
function getObjectClasses(item: ScenarioLabelPanelObject) {
  return {
    "sof-item--active": item.id === props.active,
    "sof-item--hidden": item.visible === false,
  };
}

/** 显隐按钮展示目标操作，未提供状态的旧对象按可见处理。 */
function getVisibilityTitle(item: ScenarioLabelPanelObject) {
  return item.visible === false
    ? "scenarioTemplates.showObject"
    : "scenarioTemplates.hideObject";
}

/** 显隐为临时浏览操作，只发出意图，由 layout 同步场景绘制器。 */
function handleVisibilityChange(item: ScenarioLabelPanelObject) {
  if (!props.visibilityEnabled) return;
  emit("visibility-change", {
    objectId: item.id,
    visible: item.visible === false,
  });
}

/** 切换对象激活状态；再次点击当前对象允许取消选择。 */
function handleActiveChange(id: string | number) {
  emit("active-change", props.active === id ? null : id);
}

/** 进入当前对象的重命名编辑态。 */
function handleStartRename(item: ScenarioLabelPanelObject) {
  if (props.disabled) return;
  editingId.value = item.id;
  editingName.value = item.label;
  renameInvalid.value = false;
}

/** 保存名称只改变展示名；空名称留在编辑态，不触发列表更新。 */
function handleSaveRename(item: ScenarioLabelPanelObject) {
  if (props.disabled || editingId.value !== item.id) return;
  const label = editingName.value.trim();
  // 空白不能作为对象名称提交，保留输入以便直接修正。
  if (!label) {
    renameInvalid.value = true;
    return;
  }
  const list = props.items.map((current) =>
    current.id === item.id ? { ...current, label } : current,
  );
  handleCancelRename();
  emit("list-change", list);
}

/** 撤销当前重命名，不修改对象列表。 */
function handleCancelRename() {
  editingId.value = null;
  editingName.value = "";
  renameInvalid.value = false;
}

/** 确认后从最新 props 取对象，保留关联标注供 layout 删除场景绘制结果。 */
function handleDelete(item: ScenarioLabelPanelObject) {
  const current = props.items.find((object) => object.id === item.id);
  // 确认浮层打开期间可能切到只读或收到外部删除，提交前再次校验。
  if (props.disabled || !current) return;
  const list = props.items.filter((current) => current.id !== item.id);
  // 延续原列表事件契约，后续 delete 带完整旧对象，避免父级丢失关联标注。
  emit("list-change", list);
  emit("delete", current);
  if (editingId.value === item.id) handleCancelRename();
  // 删除激活对象仅清空选择，不强制激活其他对象，包括列表变空的情况。
  if (props.active === item.id) emit("active-change", null);
}

/** 选择标注只交给 layout 定位，不直接操作场景实例。 */
function handleAnnotationActive(
  objectId: string | number,
  annotationId: string | number,
) {
  emit("annotation-active", { objectId, annotationId });
}

/** 确认删除真实标注；关联是否保留及空对象处理由 layout 决定。 */
function handleAnnotationDelete(
  objectId: string | number,
  annotationId: string | number,
) {
  const current = props.items.find((object) => object.id === objectId);
  // 只删除仍属于该对象的标注，避免过期确认删除其他上下文中的数据。
  if (props.disabled || !current?.annotations.includes(annotationId)) return;
  emit("annotation-delete", { objectId, annotationId });
}

// 只读切换或编辑对象被父级移除时撤销草稿，避免失效编辑提交到新上下文。
// Vue 在组件卸载时停止监听，不留下跨 iframe 生命周期的订阅。
watch([() => props.disabled, () => props.items], () => {
  if (
    props.disabled ||
    !props.items.some((item) => item.id === editingId.value)
  )
    handleCancelRename();
});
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

.sof-annotations {
  flex-basis: 100%;
  min-width: 0;
  margin: 0;
  padding-left: 20px;
}

.sof-annotation {
  overflow-wrap: anywhere;
  cursor: pointer;
}

.sof-annotation--active {
  color: var(--dm-primary);
  font-weight: 600;
}

.sof-annotation-name {
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  overflow-wrap: anywhere;
  cursor: pointer;
}

.sof-annotation-delete {
  margin-left: 4px;
}
</style>
