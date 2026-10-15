<script setup lang="ts">
// 表单二级页面公共布局壳：内容卡片占满剩余高度并内部滚动，底部操作条固定展示。
// 页面表单元素添加 app-form-page-form 类即可获得统一的表单宽度与控件规范。
defineOptions({ name: "AppFormPageShell" });
</script>

<template>
  <div class="app-form-page">
    <div class="afp-body">
      <a-card :bordered="false" class="afp-card">
        <slot />
      </a-card>
    </div>
    <div class="afp-actions">
      <slot name="actions" />
    </div>
  </div>
</template>

<style scoped lang="less">
/* 共同外框裁切内容与操作栏，连接处不再出现独立卡片的底部圆角。 */
.app-form-page {
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
  border-radius: 8px;
  background: var(--dm-bg-container);
  color: var(--dm-text);
}

/* 路由根节点继承主布局滚动类时，仍只允许内容区独立滚动。 */
.app-form-page.main-layout__page {
  overflow: hidden;
}

/* 内容区占满剩余高度并作为唯一滚动容器，卡片至少撑满视口高度。 */
.afp-body {
  flex: 1 1 auto;
  min-height: 0;
  overflow: auto;
}

.afp-card {
  min-height: 100%;
  overflow: hidden;
  border-radius: 0;
  background: var(--dm-bg-container);
}

.afp-card > :deep(.ant-card-body) {
  padding: 20px;
}

.afp-card :deep(.app-form-header) {
  margin-bottom: 24px;
}

/* 表单区按设计稿宽度收窄，控件高度与间距按表单页规范还原。 */
.afp-card :deep(.app-form-page-form) {
  width: min(720px, 100%);
}

.afp-card :deep(.app-form-page-form .ant-form-item) {
  margin-bottom: 20px;
}

.afp-card :deep(.app-form-page-form .ant-form-item-label) {
  padding-bottom: 5px;
}

.afp-card :deep(.app-form-page-form .ant-form-item-label > label) {
  color: #1f1f1f;
  font-size: 0.14rem;
  font-weight: 600;
}

.afp-card :deep(.app-form-page-form .dcp-upload-label),
.afp-card :deep(.app-form-page-form .pmc-role-label),
.afp-card :deep(.app-form-page-form .pis-switch-label) {
  color: #1f1f1f;
  font-size: 0.14rem;
  font-weight: 600;
}

.afp-card :deep(.app-form-page-form .ant-form-item-control-input-content) {
  width: min(400px, 100%);
  max-width: 400px;
}

.afp-card :deep(.app-form-page-form .ant-input),
.afp-card :deep(.app-form-page-form .ant-input-affix-wrapper),
.afp-card :deep(.app-form-page-form .ant-picker),
.afp-card :deep(.app-form-page-form .ant-select-selector),
.afp-card :deep(.app-form-page-form textarea.ant-input) {
  min-height: 38px;
}

.afp-card :deep(.app-form-page-form .ant-input-affix-wrapper .ant-input) {
  min-height: auto;
}

/* 说明类字段最低 40px，优先于普通二级表单输入框的 38px 基线。 */
.afp-card
  :deep(.app-form-page-form textarea.ant-input.app-description-textarea),
.afp-card
  :deep(.app-form-page-form .app-description-textarea textarea.ant-input) {
  min-height: 40px;
}

.afp-card
  :deep(
    .app-form-page-form
      .ant-select-single
      .ant-select-selector
      .ant-select-selection-item
  ),
.afp-card
  :deep(
    .app-form-page-form
      .ant-select-single
      .ant-select-selector
      .ant-select-selection-placeholder
  ) {
  line-height: 36px;
}

/* 底部操作条固定在页面底部：上边框分隔、容器背景色、按钮左对齐。 */
.afp-actions {
  display: flex;
  flex: 0 0 65px;
  align-items: center;
  gap: 8px;
  padding: 0 20px;
  border-top: 1px solid var(--dm-border-2);
  background: var(--dm-bg-container);
}

.afp-actions :deep(.ant-btn) {
  width: 92px;
  min-width: 92px;
  height: 38px;
  font-size: 16px;
}
</style>
