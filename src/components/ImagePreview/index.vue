<script setup lang="ts">
import {
  FullscreenOutlined,
  ZoomInOutlined,
  ZoomOutOutlined,
} from "@ant-design/icons-vue";
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";

defineOptions({ name: "ImagePreview" });

const props = withDefaults(
  defineProps<{
    open: boolean;
    imageUrl: string;
    width?: number | string;
    title?: string;
  }>(),
  { width: "min(68vw, 1200px)", title: undefined },
);

const emit = defineEmits<{
  close: [];
}>();

const { t } = useI18n();
const scale = ref(1);
const SCALE_STEP = 0.25;
const SCALE_MIN = 0.5;
const SCALE_MAX = 3;
const maskStyle = { backgroundColor: "rgba(9, 30, 66, 0.64)" };

/** 未传业务标题时使用公共图片预览文案。 */
const dialogTitle = computed(
  () => props.title || t("components.imagePreview.title"),
);

/** 图片只通过视觉缩放改变大小，固定预览区域不会随比例改变高度。 */
const imageStyle = computed(() => ({
  transform: `scale(${scale.value})`,
}));

/** 缩放按钮的禁用状态由边界值统一计算。 */
const zoomOutDisabled = computed(() => scale.value <= SCALE_MIN);
const zoomInDisabled = computed(() => scale.value >= SCALE_MAX);

/** 将图片缩小一级，最低保留 50% 以避免图片完全不可见。 */
function handleZoomOut(): void {
  scale.value = Math.max(SCALE_MIN, scale.value - SCALE_STEP);
}

/** 将图片放大一级，最高限制为 300% 以避免过度占用渲染资源。 */
function handleZoomIn(): void {
  scale.value = Math.min(SCALE_MAX, scale.value + SCALE_STEP);
}

/** 恢复图片为适应预览窗口的 100% 缩放状态。 */
function handleFit(): void {
  scale.value = 1;
}

/** 关闭弹窗的具体状态由调用方统一维护。 */
function handleClose(): void {
  emit("close");
}

watch(
  () => props.open,
  (open) => {
    // 每次重新打开都从适应窗口状态开始，避免沿用上一次的缩放比例。
    if (open) scale.value = 1;
  },
);
</script>

<template>
  <a-modal
    :open="open"
    :width="width"
    :title="dialogTitle"
    :footer="null"
    :mask-style="maskStyle"
    centered
    @cancel="handleClose"
  >
    <div class="image-preview">
      <div class="ip-stage">
        <div v-if="imageUrl" class="ip-image-wrap">
          <img
            class="ip-image"
            :style="imageStyle"
            :src="imageUrl"
            :alt="dialogTitle"
          />
        </div>
        <div class="ip-toolbar">
          <a-button
            type="text"
            class="ip-action"
            :aria-label="t('components.imagePreview.zoomOut')"
            :title="t('components.imagePreview.zoomOut')"
            :disabled="zoomOutDisabled"
            @click="handleZoomOut"
          >
            <ZoomOutOutlined />
          </a-button>
          <a-button
            type="text"
            class="ip-action"
            :aria-label="t('components.imagePreview.zoomIn')"
            :title="t('components.imagePreview.zoomIn')"
            :disabled="zoomInDisabled"
            @click="handleZoomIn"
          >
            <ZoomInOutlined />
          </a-button>
          <a-button
            type="text"
            class="ip-action"
            :aria-label="t('components.imagePreview.fit')"
            :title="t('components.imagePreview.fit')"
            @click="handleFit"
          >
            <FullscreenOutlined />
          </a-button>
        </div>
      </div>
    </div>
  </a-modal>
</template>

<style scoped lang="less">
.image-preview {
  width: 100%;
}

/* 高度仅随视口初始化，图片缩放不会改变该区域或弹窗高度。 */
.ip-stage {
  position: relative;
  width: 100%;
  height: clamp(240px, calc(100vh - 220px), 760px);
  overflow: auto;
  background: var(--dm-fill-4);
}

.ip-image-wrap {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  overflow: hidden;
}

.ip-image {
  display: block;
  width: auto;
  max-width: 100%;
  height: auto;
  max-height: 100%;
  object-fit: contain;
  transform-origin: center;
  transition: transform 0.2s ease;
}

.ip-toolbar {
  position: absolute;
  z-index: 1;
  bottom: 16px;
  left: 50%;
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 2px 6px;
  border-radius: 6px;
  background: rgba(9, 30, 66, 0.78);
  transform: translateX(-50%);
}

.ip-action {
  width: 32px;
  height: 32px;
  padding: 0;
  color: #fff;
}

.ip-action:hover,
.ip-action:focus-visible {
  color: #fff !important;
  background: rgba(255, 255, 255, 0.16) !important;
}

.ip-action:disabled {
  color: rgba(255, 255, 255, 0.4) !important;
}
</style>
