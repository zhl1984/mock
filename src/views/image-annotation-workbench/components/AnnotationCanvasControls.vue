<script setup lang="ts">
import { useI18n } from "vue-i18n";
import { PictureOutlined } from "@ant-design/icons-vue";

withDefaults(
  defineProps<{
    light?: boolean;
    showLabels: boolean;
    hideLabelToggle?: boolean;
    onlySelected: boolean;
    showAnnotations: boolean;
    viewDisabled: boolean;
    zoomInDisabled: boolean;
    zoomOutDisabled: boolean;
    scenePhotosOpen?: boolean;
  }>(),
  { scenePhotosOpen: undefined },
);
const emit = defineEmits<{
  zoomIn: [];
  zoomOut: [];
  fit: [];
  showLabelsChange: [value: boolean];
  onlySelectedChange: [value: boolean];
  showAnnotationsChange: [value: boolean];
  toggleScenePhotos: [];
}>();
const { t } = useI18n();

// 使用同一描边规格，区分一次性视图操作和具有按下状态的显示开关。
const paths = {
  zoomIn:
    "M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13ZM15.5 15.5 21 21M7.5 10.5h6M10.5 7.5v6",
  zoomOut:
    "M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13ZM15.5 15.5 21 21M7.5 10.5h6",
  fit: "M9 4H4v5M15 4h5v5M4 15v5h5M20 15v5h-5M8 8h8v8H8Z",
  labels: "M4 4h7l9 9-7 7-9-9ZM8 8h.01",
  onlySelected: "M3 4h10v4M3 4v11h4M10 9l3 12 2.5-4.5L20 14Z",
  annotations:
    "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
  annotationsHidden:
    "m3 3 18 18M9.5 5.3A12 12 0 0 1 12 5c6.5 0 10 7 10 7a18 18 0 0 1-3.1 3.8M6.2 6.2A20 20 0 0 0 2 12s3.5 7 10 7a12 12 0 0 0 5.8-1.8M10 10a3 3 0 0 0 4 4",
};
</script>

<template>
  <div
    class="ac-view-controls"
    :class="{ 'ac-view-controls--light': light }"
    role="group"
    :aria-label="t('imageAnnotationSettings.canvasControls')"
    @pointerdown.stop
    @dblclick.stop
    @wheel.stop
    @contextmenu.prevent.stop
    @keydown.enter.stop
    @keydown.space.stop
  >
    <button
      type="button"
      :title="t('imageAnnotationSettings.zoomIn')"
      :aria-label="t('imageAnnotationSettings.zoomIn')"
      :disabled="viewDisabled || zoomInDisabled"
      @click.stop="emit('zoomIn')"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path :d="paths.zoomIn" />
      </svg>
    </button>
    <button
      type="button"
      :title="t('imageAnnotationSettings.zoomOut')"
      :aria-label="t('imageAnnotationSettings.zoomOut')"
      :disabled="viewDisabled || zoomOutDisabled"
      @click.stop="emit('zoomOut')"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path :d="paths.zoomOut" />
      </svg>
    </button>
    <button
      type="button"
      :title="t('imageAnnotationSettings.fitCanvas')"
      :aria-label="t('imageAnnotationSettings.fitCanvas')"
      :disabled="viewDisabled"
      @click.stop="emit('fit')"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="paths.fit" /></svg>
    </button>
    <button
      v-if="!hideLabelToggle"
      type="button"
      :title="t('imageAnnotationSettings.showLabels')"
      :aria-label="t('imageAnnotationSettings.showLabels')"
      :aria-pressed="showLabels"
      @click.stop="emit('showLabelsChange', !showLabels)"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path :d="paths.labels" />
      </svg>
    </button>
    <button
      type="button"
      :title="t('imageAnnotationSettings.onlySelected')"
      :aria-label="t('imageAnnotationSettings.onlySelected')"
      :aria-pressed="onlySelected"
      @click.stop="emit('onlySelectedChange', !onlySelected)"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path :d="paths.onlySelected" />
      </svg>
    </button>
    <button
      type="button"
      :title="t('imageAnnotationSettings.showAnnotations')"
      :aria-label="t('imageAnnotationSettings.showAnnotations')"
      :aria-pressed="showAnnotations"
      @click.stop="emit('showAnnotationsChange', !showAnnotations)"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path
          :d="showAnnotations ? paths.annotations : paths.annotationsHidden"
        />
      </svg>
    </button>
    <button
      v-if="scenePhotosOpen !== undefined"
      type="button"
      :title="t('laneLineProject.scenePhotos')"
      :aria-label="t('laneLineProject.scenePhotos')"
      :aria-pressed="scenePhotosOpen"
      @click.stop="emit('toggleScenePhotos')"
    >
      <PictureOutlined class="ac-scene-photo-icon" aria-hidden="true" />
    </button>
  </div>
</template>

<style scoped lang="less">
/* 位于未变换的画布层，图片放大/平移后按钮仍保持固定大小和边距。 */
.ac-view-controls {
  --ac-view-background: var(--iaw-card-bg, #0b1220);
  --ac-view-hover: var(--iaw-hover-bg, #14243a);
  --ac-view-text: var(--iaw-text, #dce6f5);
  position: absolute;
  top: 12px;
  right: var(--ac-view-right, 12px);
  z-index: 12;
  display: flex;
  gap: 8px;
  cursor: default;

  button {
    display: grid;
    place-items: center;
    flex: 0 0 32px;
    width: 32px;
    height: 32px;
    padding: 0;
    border: 0;
    border-radius: 4px;
    color: var(--ac-view-text);
    background: color-mix(in srgb, var(--ac-view-background) 80%, transparent);
    cursor: pointer;

    &:hover:not(:disabled) {
      background: color-mix(in srgb, var(--ac-view-hover) 95%, transparent);
    }

    &[aria-pressed="true"],
    &[aria-pressed="true"]:hover {
      color: #fff;
      background: var(--dm-primary, #1677ff);
    }

    &:focus-visible {
      outline: 2px solid var(--dm-primary, #1677ff);
      outline-offset: 2px;
    }

    &:disabled {
      opacity: 0.4;
      cursor: not-allowed;
    }
  }

  svg {
    width: 20px;
    height: 20px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.75;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  .ac-scene-photo-icon {
    font-size: 18px;
  }
}

/* 工作台保留两套主题令牌，浅色按钮需显式选用浅色令牌。 */
.ac-view-controls--light {
  --ac-view-background: var(--iaw-light-card, #fff);
  --ac-view-hover: var(--iaw-light-hover, #f0f2f5);
  --ac-view-text: var(--iaw-light-text-primary, #202632);
}
</style>
