<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from "vue";
import ImageLoader from "@/components/Image/ImageLoader.vue";

defineProps<{ src: string; name: string }>();
const emit = defineEmits<{ preview: [] }>();
const host = ref<HTMLElement>();
const load = ref(false);
let observer: IntersectionObserver | undefined;

// ImageLoader 会主动解码图片，接近滚动区域时才启用以控制首屏请求数。
onMounted(() => {
  if (!host.value || typeof IntersectionObserver === "undefined") {
    load.value = true;
    return;
  }
  observer = new IntersectionObserver(
    ([entry]) => {
      if (entry?.isIntersecting) {
        load.value = true;
        observer?.disconnect();
      }
    },
    { root: host.value.closest(".ss-scroll"), rootMargin: "200px" },
  );
  observer.observe(host.value);
});
onBeforeUnmount(() => observer?.disconnect());
</script>
<template>
  <div ref="host" class="search-result-thumbnail">
    <ImageLoader :src="src" :alt="name" :load="load" />
    <button
      type="button"
      class="srt-open"
      :aria-label="name"
      @click="emit('preview')"
    />
  </div>
</template>
<style scoped>
.search-result-thumbnail {
  position: absolute;
  inset: 0;
  isolation: isolate;
}
.search-result-thumbnail :deep(.il-image) {
  object-fit: cover;
}
.srt-open {
  position: absolute;
  inset: 0;
  border: 0;
  background: transparent;
  cursor: pointer;
}
/* 重试按钮位于预览触发区上方，两个操作可独立点击及键盘聚焦。 */
.search-result-thumbnail :deep(.il-state) {
  z-index: 1;
}
</style>
