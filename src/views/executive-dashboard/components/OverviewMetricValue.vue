<script setup lang="ts">
import { computed } from "vue";

const props = defineProps<{ value: string }>();
const hasPercent = computed(() => props.value.endsWith("%"));
const numberText = computed(() =>
  hasPercent.value ? props.value.slice(0, -1) : props.value,
);
</script>

<template>
  <span
    >{{ numberText }}<span v-if="hasPercent" class="percent-unit">%</span></span
  >
</template>

<style scoped>
.percent-unit {
  margin-left: 4px;
  font-size: 12px;
  color: var(--dm-text-3);
}
</style>
