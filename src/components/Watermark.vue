<script setup lang="ts">
defineOptions({ name: "Watermark" });

interface WatermarkProps {
  text?: string;
}

withDefaults(defineProps<WatermarkProps>(), {
  text: "顺昌高质量数据生产平台",
});

const watermarkItems = Array.from({ length: 24 }, (_, index) => index);
</script>

<template>
  <div class="dm-watermark" aria-hidden="true">
    <span v-for="item in watermarkItems" :key="item" class="dm-watermark-item">
      {{ text }}
    </span>
  </div>
</template>

<style scoped>
.dm-watermark {
  position: absolute;
  inset: 0;
  z-index: 1;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 72px 48px;
  place-items: center;
  overflow: hidden;
  pointer-events: none;
}

.dm-watermark-item {
  color: var(--dm-text-color-secondary);
  white-space: nowrap;
  opacity: 0.12;
  transform: rotate(-22deg);
  transform-origin: center;
}
</style>
