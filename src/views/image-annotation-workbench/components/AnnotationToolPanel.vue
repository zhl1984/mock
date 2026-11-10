<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import {
  ConfigProvider,
  RadioButton,
  RadioGroup,
  Slider,
  Select,
  SelectOption,
} from "ant-design-vue";
import {
  IMAGE_ANNOTATION_LABELS,
  getImageAnnotationLabelColor,
} from "../labelColors";
import type { MaskTool } from "../types";

const props = defineProps<{
  tool: "rectangle" | "polygon" | "mask";
  maskTool?: MaskTool;
  brushSize?: number;
  maskTolerance?: number;
  label: string;
  light?: boolean;
  toolsElement?: HTMLElement;
  canvasElement?: HTMLElement;
  /** 未指定时继续展示2D默认标签。 */
  labels?: string[];
}>();
const emit = defineEmits<{
  labelChange: [label: string];
  close: [];
  maskToolChange: [tool: MaskTool];
  brushSizeChange: [size: number];
  maskToleranceChange: [tolerance: number];
}>();
const { t } = useI18n();
const panel = ref<HTMLElement>();
const top = ref(0);
const arrowTop = ref(32);
const contentHeight = ref<number>();
let observer: ResizeObserver | undefined;
const title = computed(() =>
  t(`imageAnnotationWorkbench.toolPanel.${props.tool}`),
);
const panelStyle = computed(() => ({
  top: `${top.value}px`,
  "--atp-arrow-top": `${arrowTop.value}px`,
  "--atp-content-height": contentHeight.value
    ? `${contentHeight.value}px`
    : undefined,
}));
const maskChoices: MaskTool[] = ["brush", "eraser", "wand"];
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
const panelTheme = computed(() => ({
  // 只去除标签选择器的浅色外圈，保留细边框以标识当前焦点。
  components: {
    Select: { controlOutline: "transparent", controlOutlineWidth: 0 },
    // 与设置面板使用同一套白色滑块、蓝色轨道及深色底轨。
    Slider: {
      colorBgElevated: "#fff",
      trackBg: "#1677ff",
      trackHoverBg: "#4096ff",
      handleColor: "#1677ff",
      handleActiveColor: "#4096ff",
      railBg: props.light ? "#e8e8e8" : "#3b4657",
      railHoverBg: props.light ? "#d9d9d9" : "#4b596d",
    },
  },
  token: props.light
    ? {}
    : {
        colorBgContainer: "#111c2d",
        colorBgElevated: "#111c2d",
        colorText: "#dce6f5",
        colorTextQuaternary: "#8798b1",
        colorTextDisabled: "#4f5d72",
        colorBorder: "#2a405d",
        colorPrimary: "#1677ff",
        controlItemBgActive: "#12345a",
        controlItemBgHover: "#14243a",
      },
}));

/** 使用真实工具位置对齐箭头，同时把面板主体限制在当前画布中。 */
function updatePosition(): void {
  const canvas = props.canvasElement?.getBoundingClientRect();
  const anchor = props.toolsElement
    ?.querySelector<HTMLElement>(".iaw-tool--active")
    ?.getBoundingClientRect();
  const height = panel.value?.getBoundingClientRect().height ?? 0;
  if (!canvas) return;
  contentHeight.value = Math.max(0, canvas.height - 2);
  const center = anchor ? anchor.top + anchor.height / 2 - canvas.top : 40;
  // 工具贴近画布上下边界时移动主体，箭头仍指向工具中心。
  top.value = Math.max(
    0,
    Math.min(center - height / 2, canvas.height - height),
  );
  arrowTop.value = Math.max(12, Math.min(center - top.value, height - 12));
}
/** 下拉菜单留在面板内，使点击选项不被识别为外部操作。 */
function popupContainer(trigger: HTMLElement): HTMLElement {
  return panel.value ?? trigger;
}
/** 点击工具保留重开行为，其他面板或画布操作直接收起配置。 */
function handleOutside(event: PointerEvent): void {
  const target = event.target;
  if (
    !(target instanceof Node) ||
    panel.value?.contains(target) ||
    props.toolsElement?.contains(target)
  )
    return;
  emit("close");
}
onMounted(() => {
  updatePosition();
  if (typeof ResizeObserver !== "undefined") {
    observer = new ResizeObserver(updatePosition);
    if (props.canvasElement) observer.observe(props.canvasElement);
    if (panel.value) observer.observe(panel.value);
  }
  props.toolsElement?.addEventListener("scroll", updatePosition);
  window.addEventListener("resize", updatePosition);
  document.addEventListener("pointerdown", handleOutside);
});
onBeforeUnmount(() => {
  observer?.disconnect();
  props.toolsElement?.removeEventListener("scroll", updatePosition);
  window.removeEventListener("resize", updatePosition);
  document.removeEventListener("pointerdown", handleOutside);
});
</script>

<template>
  <section
    ref="panel"
    class="annotation-tool-panel"
    :class="{ 'atp--light': light }"
    :style="panelStyle"
    role="dialog"
    :aria-label="title"
    @pointerdown.stop
    @wheel.stop
  >
    <ConfigProvider :theme="panelTheme">
      <div class="atp-content font-base">
        <h3 class="atp-title font-base font-bold">{{ title }}</h3>
        <label class="atp-label" for="atp-label-select">{{
          t("imageAnnotationWorkbench.toolPanel.label")
        }}</label>
        <Select
          id="atp-label-select"
          v-model:value="labelValue"
          class="atp-select font-sm"
          :aria-label="t('imageAnnotationWorkbench.toolPanel.label')"
          :get-popup-container="popupContainer"
        >
          <SelectOption
            v-for="option in labels ?? IMAGE_ANNOTATION_LABELS"
            :key="option"
            :value="option"
          >
            <span class="atp-option"
              ><span
                class="atp-dot"
                :style="{
                  backgroundColor: getImageAnnotationLabelColor(option),
                }"
                aria-hidden="true"
              />{{ option }}</span
            >
          </SelectOption>
        </Select>
        <template v-if="tool === 'rectangle'">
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
          <div v-if="maskToolValue !== 'wand'" class="atp-slider-row font-sm">
            <span id="atp-brush-size">{{
              t("imageAnnotationWorkbench.mask.brushSize")
            }}</span>
            <Slider
              v-model:value="brushSizeValue"
              :min="1"
              :max="200"
              :aria-label-for-handle="
                t('imageAnnotationWorkbench.mask.brushSize')
              "
              aria-labelledby="atp-brush-size"
            />
            <span class="atp-slider-value">{{ brushSizeValue }}px</span>
          </div>
          <div v-else class="atp-slider-row font-sm">
            <span id="atp-mask-tolerance">{{
              t("imageAnnotationWorkbench.mask.tolerance")
            }}</span>
            <Slider
              v-model:value="maskToleranceValue"
              :min="0"
              :max="100"
              :aria-label-for-handle="
                t('imageAnnotationWorkbench.mask.tolerance')
              "
              aria-labelledby="atp-mask-tolerance"
            />
            <span class="atp-slider-value">{{ maskToleranceValue }}</span>
          </div>
        </template>
      </div>
    </ConfigProvider>
  </section>
</template>

<style scoped>
.annotation-tool-panel {
  --atp-bg: var(--iaw-section-bg, #0f1726);
  --atp-border: var(--iaw-control-border, #2a405d);
  position: absolute;
  z-index: 30;
  left: 0;
  box-sizing: border-box;
  width: 276px;
  max-width: 100%;
  max-height: 100%;
  border: 1px solid var(--atp-border);
  border-radius: 8px;
  background: var(--atp-bg);
  color: var(--iaw-text, #dce6f5);
  box-shadow: 0 6px 20px rgb(0 0 0 / 18%);
}
/* 外、内三角叠出连续边框，横向恰好跨越模块之间的 10px 间隔。 */
.annotation-tool-panel::before,
.annotation-tool-panel::after {
  position: absolute;
  top: var(--atp-arrow-top);
  width: 0;
  height: 0;
  content: "";
  transform: translateY(-50%);
  border-top: 10px solid transparent;
  border-bottom: 10px solid transparent;
  border-right: 10px solid var(--atp-border);
  left: -10px;
  pointer-events: none;
}
.annotation-tool-panel::after {
  left: -9px;
  border-top-width: 9px;
  border-bottom-width: 9px;
  border-right-color: var(--atp-bg);
}
.atp-content {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 12px;
  max-height: var(--atp-content-height, 100%);
  padding: 16px;
  overflow-y: auto;
  border-radius: inherit;
}
.atp-slider-row {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) 36px;
  align-items: center;
  gap: 12px;
}
.atp-slider-row :deep(.ant-slider) {
  min-width: 0;
  margin: 10px 0;
}
.atp-slider-value {
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.atp-title {
  margin: 0 0 4px;
}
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
.atp-methods {
  display: flex;
}
.atp-methods :deep(.ant-radio-button-wrapper) {
  flex: 1;
  padding: 0 6px;
  text-align: center;
  white-space: nowrap;
  font-size: inherit;
}
.atp--light {
  --atp-bg: #fff;
  --atp-border: var(--dm-border, #d9d9d9);
  color: var(--dm-text, #262626);
}
</style>
