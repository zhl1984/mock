<script setup lang="ts">
defineProps<{
  items: { id: string; resultId: string; name: string; message: string }[];
  status: string;
  emptyText: string;
}>();
const emit = defineEmits<{ (event: "select", id: string): void }>();
</script>
<template>
  <div class="annotation-validation-list" aria-live="polite">
    <div v-if="!items.length" class="avl-empty">{{ emptyText }}</div>
    <article
      v-for="item in items"
      :key="item.id"
      class="avl-card"
      role="button"
      tabindex="0"
      :data-result-id="item.resultId"
      @click="emit('select', item.resultId)"
      @keydown.enter.prevent="emit('select', item.resultId)"
      @keydown.space.prevent="emit('select', item.resultId)"
    >
      <div class="avl-header">
        <h3 class="avl-name">{{ item.name }}</h3>
        <span class="avl-status">{{ status }}</span>
      </div>
      <p class="avl-message">{{ item.message }}</p>
    </article>
  </div>
</template>
<style scoped lang="less">
@import "../panel-validation.less";
</style>
