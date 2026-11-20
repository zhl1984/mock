<script setup lang="ts">
import { computed } from "vue";

const props = defineProps<{ value: string | number; unit?: string }>();

/** 仅拆分已格式化文本，保留千分位、精度与复合时长中的每个数值。 */
const parts = computed(() => {
  const text = String(props.value);
  const hasNumber = /\d/.test(text);
  return text
    .split(/([+-]?\d[\d,]*(?:\.\d+)?)/)
    .filter(Boolean)
    .map((text, index) => ({
      text,
      // 无数字的状态及版本号等前缀不属于后缀单位，继续按原文本展示。
      isUnit: hasNumber && index > 0 && !/^[+-]?\d/.test(text),
    }));
});
</script>

<template>
  <span class="statistic-value font-xxl">
    <template v-for="(part, index) in parts" :key="index">
      <span v-if="part.isUnit" class="sv-unit font-xs">{{ part.text }}</span>
      <span v-else class="sv-number">{{ part.text }}</span>
    </template>
    <span v-if="unit" class="sv-unit sv-suffix font-xs">{{ unit }}</span>
  </span>
</template>

<style scoped>
.statistic-value {
  font-family: var(--dm-font-family);
  font-weight: 400;
  font-variant-numeric: normal;
  color: var(--dm-text);
  white-space: nowrap;
}
.statistic-value .sv-number,
.statistic-value .sv-unit {
  font-family: inherit;
  font-weight: inherit;
  font-style: normal;
}
.statistic-value .sv-unit {
  color: var(--dm-statistic-unit-color, rgb(0 0 0 / 45%));
}
.sv-suffix {
  margin-left: 4px;
}
</style>
