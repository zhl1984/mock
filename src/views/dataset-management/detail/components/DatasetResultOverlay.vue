<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import type { LlmPublishedResult } from "@/api/llm-image-project/types";
import llmImageResults from "@/locales/messages/llm-image-results";

/**
 * 此覆盖层只消费当前被选中的一条正式记录，不自行查询或合并来源。
 * 与检索页固定道路类别分离，支持模型实际返回的任意标签。
 * 发布快照包含完整原图尺寸，缩放和旋转由原查看器统一处理。
 * 选择事件使用原始对象ID，与右侧属性列表共享高亮状态。
 */
const props = defineProps<{
  result: LlmPublishedResult;
  selectedObject?: string;
}>();
const emit = defineEmits<{ select: [id: string] }>();
const { t } = useI18n({
  useScope: "local",
  messages: { "zh-CN": { llmImageResults } },
});
// 使用发布版本自带的原图尺寸，不用缩略图、当前画布或其他版本的尺寸推算坐标。
const viewBox = computed(
  () =>
    `0 0 ${props.result.sample.imageWidth} ${props.result.sample.imageHeight}`,
);
/**
 * 坐标保持原图像素，SVG随已有图片框统一缩放与旋转。
 * 矩形输入是xyxy，渲染宽高由端点差计算，不能误当作xywh。
 * 多边形保留点序；点和骨架不使用外接框替代真实位置。
 */
const objects = computed(() =>
  props.result.result.objects.map((object) => ({
    ...object,
    x: object.bbox[0],
    y: object.bbox[1],
    width: object.bbox[2] - object.bbox[0],
    height: object.bbox[3] - object.bbox[1],
    polygonPoints: object.points
      ?.map((point) => `${point.x},${point.y}`)
      .join(" "),
    ariaLabel: t("llmImageResults.selectObject", { label: object.label }),
    selected: props.selectedObject === object.id,
  })),
);
</script>

<template>
  <svg
    class="dataset-result-overlay"
    :viewBox="viewBox"
    preserveAspectRatio="none"
  >
    <g
      v-for="object in objects"
      :key="object.id"
      class="dro-object"
      :class="{ 'dro-object--selected': object.selected }"
      role="button"
      tabindex="0"
      :aria-label="object.ariaLabel"
      :aria-pressed="object.selected"
      @click.stop="emit('select', object.id)"
      @keydown.enter.prevent="emit('select', object.id)"
      @keydown.space.prevent="emit('select', object.id)"
    >
      <title>{{ object.label }}</title>
      <rect
        v-if="object.geometry === 'rectangle'"
        :x="object.x"
        :y="object.y"
        :width="object.width"
        :height="object.height"
        vector-effect="non-scaling-stroke"
      />
      <polygon
        v-else-if="object.geometry === 'polygon'"
        :points="object.polygonPoints"
        vector-effect="non-scaling-stroke"
      />
      <!-- 当前协议未提供骨架连接关系，点和骨架仅展示真实点位，不猜测骨骼连线。 -->
      <template v-else>
        <circle
          v-for="(point, index) in object.points"
          :key="index"
          :cx="point.x"
          :cy="point.y"
          r="4"
          vector-effect="non-scaling-stroke"
        />
      </template>
      <text class="dro-label" :x="object.x" :y="object.y" dy="-4">
        {{ object.label }}
      </text>
    </g>
  </svg>
</template>

<style scoped>
/* 覆盖层与原图共享父级尺寸，空白区域不拦截查看器操作。 */
.dataset-result-overlay {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: visible;
  pointer-events: none;
}
.dro-object {
  stroke: var(--dm-primary);
  stroke-width: 2px;
  fill: transparent;
  pointer-events: auto;
  cursor: pointer;
}
.dro-object--selected {
  stroke-width: 3px;
  fill: color-mix(in srgb, var(--dm-primary) 15%, transparent);
}
.dro-object:focus-visible {
  outline: 2px solid var(--dm-primary);
}
.dro-label {
  fill: var(--dm-primary);
  stroke: none;
  pointer-events: none;
}
</style>
