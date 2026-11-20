<script setup lang="ts">
import type { Component } from "vue";
import StatisticValue from "./StatisticValue.vue";

// 页面负责数值口径与格式化，公共组件只统一指标的视觉展示。
defineProps<{ label: string; value: string | number; icon: Component }>();
</script>

<template>
  <div class="statistic-metric items-center gap-16">
    <span class="sm-icon statistic-card-icon font-xl" aria-hidden="true"
      ><component :is="icon"
    /></span>
    <div class="sm-content">
      <div class="sm-label statistic-card-title font-xs">{{ label }}</div>
      <div class="sm-value"><StatisticValue :value="value" /></div>
    </div>
  </div>
</template>

<style scoped>
.statistic-metric {
  min-width: 0;
  justify-content: center;
}
.sm-icon {
  display: grid;
  place-items: center;
  border-radius: 50%;
  color: #1677ff;
  background: #edf5ff;
}
.sm-content {
  min-width: 0;
}
.sm-label {
  margin-bottom: 12px;
  color: var(--dm-text);
  overflow-wrap: anywhere;
}
.sm-value {
  color: var(--dm-text);
  line-height: 1;
}
</style>
