<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import {
  RadioButton,
  RadioGroup,
  Slider,
  Select,
  SelectOption,
} from "ant-design-vue";
import { IMAGE_ANNOTATION_LABELS } from "../labelColors";
import { useAnnotationLabelColors } from "../useAnnotationLabelColors";
import type { MaskTool, SkeletonDrawingMethod } from "../types";
import AnnotationToolPanelShell from "./AnnotationToolPanelShell.vue";

const props = defineProps<{
  tool:
    | "rectangle"
    | "polygon"
    | "mask"
    | "skeleton-point"
    | "point"
    | "line"
    | "derived-object"
    | "cuboid";
  maskTool?: MaskTool;
  brushSize?: number;
  maskTolerance?: number;
  skeletonMethod?: SkeletonDrawingMethod;
  fixedRectangleMethod?: boolean;
  label: string;
  titleOverride?: string;
  light?: boolean;
  toolsElement?: HTMLElement;
  canvasElement?: HTMLElement;
  /** 未指定时继续展示2D默认标签。 */
  labels?: string[];
  /** 骨骼点标签从指定模板读取，显式空列表不回退通用标签。 */
  labelOptions?: { id: string; label: string; color: string }[];
  loading?: boolean;
  statusMessage?: string;
}>();
const centerLineDrawing = defineModel<"bilateral" | "unilateral">(
  "centerLineDrawing",
  { default: "bilateral" },
);
const centerLineTruncation = defineModel<"full" | "truncated">(
  "centerLineTruncation",
  { default: "full" },
);
const emit = defineEmits<{
  labelChange: [label: string];
  close: [];
  maskToolChange: [tool: MaskTool];
  brushSizeChange: [size: number];
  maskToleranceChange: [tolerance: number];
  skeletonMethodChange: [method: SkeletonDrawingMethod];
}>();
const { t } = useI18n();
const { getColor: getImageAnnotationLabelColor } = useAnnotationLabelColors();
const title = computed(
  () =>
    props.titleOverride ??
    t(`imageAnnotationWorkbench.toolPanel.${props.tool}`),
);
const choices = computed(
  () =>
    props.labelOptions?.map((option) => ({
      ...option,
      color: getImageAnnotationLabelColor(option),
    })) ??
    (props.labels ?? IMAGE_ANNOTATION_LABELS).map((label) => ({
      id: label,
      label,
      color: getImageAnnotationLabelColor(label),
    })),
);
const maskChoices: MaskTool[] = ["brush", "eraser", "wand"];
const skeletonMethodValue = computed({
  get: () => props.skeletonMethod ?? "point-by-point",
  set: (method: SkeletonDrawingMethod) => emit("skeletonMethodChange", method),
});
const maskToolValue = computed({
  get: () => props.maskTool ?? "brush",
  set: (value: MaskTool) => emit("maskToolChange", value),
});
const brushSizeValue = computed({
  get: () => props.brushSize ?? 12,
  set: (value: number | number[]) => {
    if (typeof value === "number") emit("brushSizeChange", value);
  },
});
const maskToleranceValue = computed({
  get: () => props.maskTolerance ?? 24,
  set: (value: number | number[]) => {
    if (typeof value === "number") emit("maskToleranceChange", value);
  },
});
const labelValue = computed({
  get: () => props.label,
  // 颜色由标签配置决定，下拉选择同步切换名称和对应颜色。
  set: (label: string) => emit("labelChange", label),
});
/** 下拉菜单保留在共同面板中，选项操作不会被识别为外部点击。 */
function popupContainer(trigger: HTMLElement): HTMLElement {
  return trigger.closest<HTMLElement>(".annotation-tool-panel") ?? trigger;
}
</script>

<template>
  <AnnotationToolPanelShell
    :title="title"
    :light="light"
    :tools-element="toolsElement"
    :canvas-element="canvasElement"
    @close="emit('close')"
  >
    <label class="atp-label" for="atp-label-select">{{
      t("imageAnnotationWorkbench.toolPanel.label")
    }}</label>
    <Select
      id="atp-label-select"
      v-model:value="labelValue"
      class="atp-select font-sm"
      :aria-label="t('imageAnnotationWorkbench.toolPanel.label')"
      :get-popup-container="popupContainer"
      :loading="loading"
      :disabled="loading || choices.length === 0"
      :placeholder="statusMessage"
    >
      <SelectOption
        v-for="option in choices"
        :key="option.id"
        :value="option.id"
      >
        <span class="atp-option"
          ><span
            class="atp-dot"
            :style="{
              backgroundColor: option.color,
            }"
            aria-hidden="true"
          />{{ option.label }}</span
        >
      </SelectOption>
    </Select>
    <span v-if="statusMessage && !loading" class="atp-label" role="status">{{
      statusMessage
    }}</span>
    <template v-if="tool === 'rectangle' && !fixedRectangleMethod">
      <span id="atp-method-label" class="atp-label">{{
        t("imageAnnotationWorkbench.toolPanel.method")
      }}</span>
      <RadioGroup
        class="atp-methods font-sm"
        value="two-points"
        aria-labelledby="atp-method-label"
      >
        <RadioButton value="two-points">{{
          t("imageAnnotationWorkbench.toolPanel.twoPoints")
        }}</RadioButton>
        <RadioButton value="four-points" disabled>{{
          t("imageAnnotationWorkbench.toolPanel.fourPoints")
        }}</RadioButton>
        <RadioButton value="auto-edge" disabled>{{
          t("imageAnnotationWorkbench.toolPanel.autoEdge")
        }}</RadioButton>
      </RadioGroup>
    </template>
    <template
      v-if="
        tool === 'derived-object' && label === t('laneLineProject.centerLine')
      "
    >
      <span id="atp-center-line-method" class="atp-label">{{
        t("imageAnnotationWorkbench.toolPanel.method")
      }}</span>
      <RadioGroup
        v-model:value="centerLineDrawing"
        class="atp-methods font-sm"
        aria-labelledby="atp-center-line-method"
      >
        <RadioButton value="bilateral">{{
          t("laneLineProject.bilateralDrawing")
        }}</RadioButton>
        <RadioButton value="unilateral">{{
          t("laneLineProject.unilateralDrawing")
        }}</RadioButton>
      </RadioGroup>
      <span id="atp-center-line-truncation" class="atp-label">{{
        t("laneLineProject.truncationMethod")
      }}</span>
      <RadioGroup
        v-model:value="centerLineTruncation"
        class="atp-methods font-sm"
        aria-labelledby="atp-center-line-truncation"
      >
        <RadioButton value="full">{{
          t("laneLineProject.fullCreation")
        }}</RadioButton>
        <RadioButton value="truncated">{{
          t("laneLineProject.truncatedCreation")
        }}</RadioButton>
      </RadioGroup>
    </template>
    <template v-if="tool === 'skeleton-point'">
      <span id="atp-skeleton-method" class="atp-label">{{
        t("imageAnnotationWorkbench.toolPanel.method")
      }}</span>
      <RadioGroup
        v-model:value="skeletonMethodValue"
        class="atp-methods font-sm"
        aria-labelledby="atp-skeleton-method"
      >
        <RadioButton value="point-by-point">{{
          t("imageAnnotationWorkbench.toolPanel.pointByPoint")
        }}</RadioButton>
        <RadioButton value="whole">{{
          t("imageAnnotationWorkbench.toolPanel.whole")
        }}</RadioButton>
      </RadioGroup>
    </template>
    <template v-if="tool === 'mask'">
      <span id="atp-mask-method" class="atp-label">{{
        t("imageAnnotationWorkbench.toolPanel.method")
      }}</span>
      <RadioGroup
        v-model:value="maskToolValue"
        class="atp-methods font-sm"
        aria-labelledby="atp-mask-method"
      >
        <RadioButton
          v-for="choice in maskChoices"
          :key="choice"
          :value="choice"
          >{{ t(`imageAnnotationWorkbench.mask.${choice}`) }}</RadioButton
        >
      </RadioGroup>
      <div
        v-if="maskToolValue !== 'wand'"
        class="annotation-slider-row annotation-slider-row--peer font-sm"
        :class="{ 'annotation-slider-row--light': light }"
      >
        <span id="atp-brush-size">{{
          t("imageAnnotationWorkbench.mask.brushSize")
        }}</span>
        <Slider
          v-model:value="brushSizeValue"
          :min="1"
          :max="200"
          :aria-label-for-handle="t('imageAnnotationWorkbench.mask.brushSize')"
          aria-labelledby="atp-brush-size"
        />
        <span class="atp-slider-value">{{ brushSizeValue }}px</span>
      </div>
      <div
        v-else
        class="annotation-slider-row annotation-slider-row--peer font-sm"
        :class="{ 'annotation-slider-row--light': light }"
      >
        <span id="atp-mask-tolerance">{{
          t("imageAnnotationWorkbench.mask.tolerance")
        }}</span>
        <Slider
          v-model:value="maskToleranceValue"
          :min="0"
          :max="100"
          :aria-label-for-handle="t('imageAnnotationWorkbench.mask.tolerance')"
          aria-labelledby="atp-mask-tolerance"
        />
        <span class="atp-slider-value">{{ maskToleranceValue }}</span>
      </div>
    </template>
  </AnnotationToolPanelShell>
</template>

<style scoped lang="less">
@import "../annotation-slider.less";
.atp-label {
  line-height: 20px;
}
.atp-select {
  width: 100%;
}
.atp-option {
  display: inline-flex;
  gap: 8px;
  align-items: center;
}
.atp-dot {
  width: 8px;
  height: 8px;
  flex: 0 0 8px;
  border-radius: 50%;
}
</style>
