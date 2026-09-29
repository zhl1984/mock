<script setup lang="ts">
// 新建项目业务区域共用标题、内容边距，迭代关闭时只显示标题与开关。
defineProps<{ title: string; collapsed?: boolean }>();
</script>

<template>
  <section class="project-form-section">
    <header class="pfs-header">
      <h2 class="font-md">{{ title }}</h2>
      <slot name="header" />
    </header>
    <div v-if="!collapsed" class="pfs-body"><slot /></div>
  </section>
</template>

<style scoped>
.project-form-section {
  border: 1px solid var(--dm-border-2);
  border-radius: 8px;
  background: var(--dm-bg-container);
  overflow: hidden;
}
.pfs-header {
  display: flex;
  align-items: center;
  min-height: 56px;
  gap: 24px;
  padding: 0 20px;
  border-bottom: 1px solid var(--dm-border-2);
}
.pfs-header h2 {
  margin: 0;
  line-height: 22px;
  font-weight: 600;
}
.pfs-body {
  padding: 20px;
}
</style>
