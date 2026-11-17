<script setup lang="ts">
import { computed, ref, watch } from "vue";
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
  unavailable: [id: number];
}>();

const { t } = useI18n();
/** 图片加载失败时切换为占位块，避免浏览器展示破图图标。 */
const imageFailed = ref(false);

const imageUrl = computed(() => resolveSampleImageUrl(props.sample.imagePath));
/** 地址为空或加载失败时都需要展示占位块。 */
const showPlaceholder = computed(() => !imageUrl.value || imageFailed.value);
/** 内容区按产品规则仅展示分页推导的样本编号。 */
const label = computed(() =>
  t("datasetManagement.detail.sampleNo", { no: props.no }),
);

/** 文件名与检索卡片一致；接口无名称时保留原连续编号作为兜底。 */
const filename = computed(() => props.sample.name?.trim() || label.value);
// 相同样本更新地址后允许重试新图片，不让前一地址的错误污染当前内容。
watch(imageUrl, () => {
  imageFailed.value = false;
});

/** 坏图保持卡片占位，同时从父级的可预览导航中排除。 */
function handleImageError(): void {
  imageFailed.value = true;
  emit("unavailable", props.sample.id);
}

/** 将有效图片交回页面，由详情页打开大尺寸预览。 */
function handleOpen(): void {
  // 空地址或加载失败的占位卡片没有可预览内容，点击时保持当前状态。
  if (showPlaceholder.value) return;
  emit("open", props.sample);
}
</script>

<template>
  <button type="button" class="dsc" :aria-label="label" @click="handleOpen">
    <div class="dsc-thumb">
      <img
        v-if="!showPlaceholder"
        class="dsc-thumb__image"
        :src="imageUrl"
        alt=""
        loading="lazy"
        @error="handleImageError"
      />
      <div v-else class="dsc-thumb__placeholder font-sm">
        {{ t("datasetManagement.detail.thumbnailEmpty") }}
      </div>
    </div>
    <div class="dsc-body pd-12">
      <strong class="dsc-label font-base" :title="filename">{{
        filename
      }}</strong>
    </div>
  </button>
</template>

<style scoped>
/* 与检索结果卡片共用白底、边框、圆角与文件名分区，保留只读浏览。 */
.dsc {
  display: block;
  width: 100%;
  min-width: 0;
  padding: 0;
  overflow: hidden;
  border: 1px solid var(--dm-border-2);
  border-radius: 8px;
  background: var(--dm-bg-container);
  cursor: pointer;
  font: inherit;
  text-align: start;
  transition: border-color 0.15s;
}
.dsc:hover,
.dsc:focus-visible {
  border-color: var(--dm-primary);
}
.dsc-thumb {
  position: relative;
  width: 100%;
  aspect-ratio: 16 / 9;
  overflow: hidden;
  background: var(--dm-bg-layout);
}
.dsc-thumb__image {
  width: 100%;
  height: 100%;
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
.dsc-label {
  display: block;
  overflow: hidden;
  color: var(--dm-text);
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 500;
}
</style>
