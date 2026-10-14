<script setup lang="ts">
// 新建项目业务区域共用标题、内容边距，统一放在同一张页面卡片内。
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
  padding: 20px;
  background: var(--dm-bg-container);
}
.project-form-section:not(:last-child) {
  border-bottom: 1px solid var(--dm-border-2);
}
.pfs-header {
  display: flex;
  align-items: center;
  min-height: 22px;
  gap: 24px;
  margin-bottom: 17px;
}
.pfs-header h2 {
  margin: 0;
  line-height: 22px;
  font-weight: 600;
}
.pfs-body {
  padding: 0;
}
</style>
