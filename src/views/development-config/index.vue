<script setup lang="ts">
import { ref } from "vue";
import { useI18n } from "vue-i18n";
import AnnotationDesignerPanel from "./components/AnnotationDesignerPanel.vue";
import AnnotationTypeTable from "./components/AnnotationTypeTable.vue";
import CreateAnnotationTypeModal from "./components/CreateAnnotationTypeModal.vue";
import type { EditableAnnotationType } from "./components/CreateAnnotationTypeModal.vue";

const { t } = useI18n();
const createAnnotationTypeModalOpen = ref(false);
const editAnnotationTypeModalOpen = ref(false);
const editingAnnotationType = ref<EditableAnnotationType | null>(null);

/** 接收新建表单提交事件；接口接入前仅关闭弹窗并保留原型列表。 */
function handleCreateAnnotationType(): void {
  createAnnotationTypeModalOpen.value = false;
}

/** 接收列表当前记录并打开编辑弹窗，接口接入前仅保留表单演示。 */
function handleOpenEditAnnotationType(record: EditableAnnotationType): void {
  editingAnnotationType.value = record;
  editAnnotationTypeModalOpen.value = true;
}

/** 接收编辑表单提交事件并关闭弹窗，后续接入接口后同步列表。 */
function handleEditAnnotationType(): void {
  editAnnotationTypeModalOpen.value = false;
  editingAnnotationType.value = null;
}
</script>

<template>
  <div class="development-config-page">
    <!-- 页面头部只说明开发配置的用途，业务区域在后续需求中实现。 -->
    <a-card :bordered="false" class="development-config-hero">
      <div class="development-config-hero__eyebrow">
        {{ t("developmentConfig.eyebrow") }}
      </div>
      <h1>{{ t("developmentConfig.title") }}</h1>
      <p>{{ t("developmentConfig.description") }}</p>
    </a-card>
    <AnnotationDesignerPanel />
    <AnnotationTypeTable
      @create="createAnnotationTypeModalOpen = true"
      @edit="handleOpenEditAnnotationType"
    />
    <CreateAnnotationTypeModal
      v-model:open="createAnnotationTypeModalOpen"
      @submit="handleCreateAnnotationType"
    />
    <CreateAnnotationTypeModal
      v-model:open="editAnnotationTypeModalOpen"
      :record="editingAnnotationType"
      @submit="handleEditAnnotationType"
    />
  </div>
</template>

<style scoped lang="less">
/* 页面容器沿用配置中心页面的主题文字色。 */
.development-config-page {
  display: grid;
  gap: 18px;
  color: var(--dm-text);
}

/* 头部卡片与成员管理、模型配置页面保持相同尺寸和视觉层级。 */
.development-config-hero {
  border-radius: 0.12rem;
  background: var(--dm-bg-container);
  box-shadow: 0 1px 4px rgb(15 23 42 / 3%);
}

.development-config-hero :deep(.ant-card-body) {
  display: flex;
  justify-content: center;
  flex-direction: column;
  height: 142px;
  padding: 24px 26px;
}

/* Ant Design 的清除浮动伪元素会干扰纵向布局，页面无需保留。 */
.development-config-hero :deep(.ant-card-body)::before,
.development-config-hero :deep(.ant-card-body)::after {
  display: none;
}

.development-config-hero__eyebrow {
  color: var(--dm-link);
  font-weight: 600;
}

.development-config-hero h1 {
  margin: 8px 0 0;
  font-size: 0.28rem;
  line-height: 1.2;
}

.development-config-hero p {
  margin: 10px 0 0;
  color: var(--dm-text-2);
}

/* 窄屏取消固定高度，让长说明文字自然换行。 */
@media (max-width: 720px) {
  .development-config-hero :deep(.ant-card-body) {
    height: auto;
    min-height: 142px;
  }
}
</style>
