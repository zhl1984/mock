<script setup lang="ts">
import { computed } from "vue";
import ImageLoader from "@/components/Image/ImageLoader.vue";
import { useI18n } from "vue-i18n";

import type { DatasetSample } from "@/api/dataset";
import { resolveSampleImageUrl } from "../utils";

const props = defineProps<{
  sample: DatasetSample;
  /** 样本在数据集内的全局编号，由页面按分页推导后传入。 */
  no: number;
}>();

const emit = defineEmits<{
  open: [sample: DatasetSample];
}>();

const { t } = useI18n();

/**
 * 列表优先加载缩略图，预览使用样本原始 imagePath。
 * 先解析各自的地址，保证纯空白缩略图也会回退到原图。
 */
const imageUrl = computed(
  () =>
    resolveSampleImageUrl(props.sample.thumbnailPath) ||
    resolveSampleImageUrl(props.sample.imagePath),
);
/** 空地址显示业务占位；请求失败交给公共组件展示重试入口。 */
const showPlaceholder = computed(() => !imageUrl.value);
/** 优先显示样本名称；空名称仍可通过数据集内的编号识别。 */
const label = computed(
  () =>
    props.sample.name?.trim() ||
    t("datasetManagement.detail.sampleNo", { no: props.no }),
);

/** 将有效图片交回页面，由详情页打开大尺寸预览。 */
function handleOpen(): void {
  // 空地址或加载失败的占位卡片没有可预览内容，点击时保持当前状态。
  if (showPlaceholder.value) return;
  emit("open", props.sample);
}
</script>

<template>
  <button
    type="button"
    class="dataset-sample-card"
    :title="label"
    :aria-label="label"
    @click="handleOpen"
  >
    <div class="dsc-thumb">
      <ImageLoader
        v-if="!showPlaceholder"
        class="dsc-thumb__image"
        :src="imageUrl"
        :alt="label"
        load-mode="direct"
        transition="skeleton"
      />
      <div v-else class="dsc-thumb__placeholder font-sm">
        {{ t("datasetManagement.detail.thumbnailEmpty") }}
      </div>
    </div>
    <div class="dsc-body">
      <span class="dsc-body__label font-base">{{ label }}</span>
    </div>
  </button>
</template>

<style scoped lang="less">
.dataset-sample-card {
  position: relative;
  display: block;
  width: 100%;
  padding: 0;
  overflow: hidden;
  border: 0;
  border-radius: 8px;
  background: var(--dm-bg-container);
  cursor: pointer;
  font: inherit;
  text-align: start;
}

/* 高亮层绘制在图片和文字上方，避免绝对定位的缩略图遮住内侧边框。 */
.dataset-sample-card::after {
  position: absolute;
  z-index: 1;
  inset: 0;
  border: 1px solid var(--dm-border-2);
  border-radius: inherit;
  pointer-events: none;
  content: "";
  transition: border-color 0.2s;
}

/* 缩略图固定 16:9 并铺满；原图完整内容由点击后的大图预览提供。 */
.dsc-thumb {
  position: relative;
  width: 100%;
  padding-bottom: 56.25%;
  overflow: hidden;
  /* 静止态留白底色略深于内容区，形成上下两段式分层。 */
  background: var(--dm-fill-4);
}

.dsc-thumb__image {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

/* 卡片保持 cover，公共加载器的其他使用场景仍默认 contain。 */
.dsc-thumb__image :deep(img) {
  object-fit: cover;
}

.dsc-thumb__placeholder {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--dm-text-3);
}

.dsc-body {
  padding: 12px;
}

/* 覆盖边框不占布局空间，悬停和键盘聚焦均完整包围卡片。 */
.dataset-sample-card:hover::after,
.dataset-sample-card:focus-visible::after {
  border-color: var(--dm-primary);
}

.dataset-sample-card:focus-visible {
  outline: none;
}

.dsc-body__label {
  display: block;
  overflow: hidden;
  color: var(--dm-text-2);
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
