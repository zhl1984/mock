<template>
  <div class="scenario-object-form">
    <button
      v-for="item in items"
      :key="item.id"
      type="button"
      :class="{ 'scenario-object-form__button--active': item.id === active }"
      @click="emit('active-change', item.id)"
    >
      {{ item.label }}
    </button>
  </div>
</template>

<script setup lang="ts">
import type { ScenarioLabelPanelObject } from "../type";

withDefaults(
  defineProps<{
    items?: ScenarioLabelPanelObject[];
    active?: string | number | null;
  }>(),
  { items: () => [], active: null },
);

const emit = defineEmits<{
  (event: "list-change", value: ScenarioLabelPanelObject[]): void;
  (event: "active-change", value: string | number): void;
}>();
</script>

<style scoped>
.scenario-object-form {
  width: 100%;
  height: 100%;
  display: flex;
  gap: 8px;
}
</style>
