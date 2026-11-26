<script setup lang="ts">
import {
  computed,
  onBeforeUnmount,
  onMounted,
  ref,
  shallowRef,
  watch,
} from "vue";
import { message } from "ant-design-vue";
import {
  getMedicalIntensityFrame,
  type MedicalIntensityFrame,
} from "@/api/medical-measurement";
import { measurementLabels } from "../measurementLabels";
import MedicalMeasurementNoteModal from "./MedicalMeasurementNoteModal.vue";
import { useI18n } from "vue-i18n";
import type {
  MedicalMeasurementEntry,
  MedicalMeasurement,
  MedicalMeasurementTool,
} from "../types";
import { isRoi, measurementPath, outline, pixel } from "../measurementGeometry";
import { useMeasurementDrawing } from "../useMeasurementDrawing";

const props = defineProps<{
  measurements: MedicalMeasurementEntry[];
  isolatedAnnotationId?: string;
  selectedId?: string;
  annotationId?: string;
  activeTool?: MedicalMeasurementTool;
  selectable: boolean;
  disabled: boolean;
  slice: number;
  imageUrl: string;
  zoom: number;
  showLabels: boolean;
  light: boolean;
}>();
const emit = defineEmits<{
  create: [item: MedicalMeasurement];
  update: [id: string, item: MedicalMeasurement];
  select: [id: string];
}>();
const { t } = useI18n();
const svg = ref<SVGSVGElement>();
const pixels = shallowRef<ImageData>();
const intensity = shallowRef<MedicalIntensityFrame>();
const displayWidth = ref(512);
const inverseScale = computed(
  () => 512 / Math.max(1, displayWidth.value * props.zoom),
);
const session = useMeasurementDrawing(props, svg, pixels, {
  create: (item) => emit("create", item),
  update: (id, item) => emit("update", id, item),
  select: (id) => emit("select", id),
  edgeUnavailable: () =>
    message.warning(t("medicalWorkbench.measurement.pixelsUnavailable")),
});
const { pendingText, text } = session;
let observer: ResizeObserver | undefined;
let generation = 0;
let alive = true;

/** 同源JPEG解码仅用于实际灰度和边缘计算，不发起新的业务或诊断请求。 */
async function readPixels(): Promise<void> {
  const token = ++generation;
  pixels.value = undefined;
  const image = new Image();
  image.src = props.imageUrl;
  try {
    await image.decode();
    if (!alive || token !== generation) return;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 512;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) return;
    context.drawImage(image, 0, 0, 512, 512);
    pixels.value = context.getImageData(0, 0, 512, 512);
  } catch {
    // 无法读取像素时保留几何和编辑，统计明确显示不可用。
    if (token === generation) pixels.value = undefined;
  }
}
watch(() => props.imageUrl, readPixels, { immediate: true });
let intensityGeneration = 0;
/** 当前层原始HU单独加载；过期响应、切层和失败不复用上一层强度。 */
async function readIntensity(): Promise<void> {
  const token = ++intensityGeneration;
  intensity.value = undefined;
  try {
    const frame = await getMedicalIntensityFrame(props.slice);
    if (alive && token === intensityGeneration) intensity.value = frame;
  } catch {
    // 原始强度不可读时保留几何，参数显示英文占位而非伪造HU。
    if (alive && token === intensityGeneration) intensity.value = undefined;
  }
}
watch(() => [props.slice, props.imageUrl], readIntensity, { immediate: true });
onMounted(() => {
  observer = new ResizeObserver(() => {
    if (svg.value) displayWidth.value = svg.value.clientWidth;
  });
  if (svg.value) observer.observe(svg.value);
});
onBeforeUnmount(() => {
  alive = false;
  generation++;
  observer?.disconnect();
});

/** 所有视图模型在脚本派生，模板只绘制路径、控制点和文本。 */
const models = computed(() => {
  const items = props.measurements
    .filter(
      (item) =>
        item.visible &&
        (!props.isolatedAnnotationId ||
          item.annotationId === props.isolatedAnnotationId),
    )
    .map((item) => ({
      annotation: item,
      measurement:
        session.drag.value?.id === item.id
          ? (session.edited.value ?? item.measurement!)
          : item.measurement!,
      draft: false,
    }));
  if (session.draft.value)
    items.push({
      annotation: {
        id: "measurement-draft",
        slice: props.slice,
        visible: true,
        measurement: session.draft.value,
      },
      measurement: session.draft.value,
      draft: true,
    });
  return items.map(({ annotation, measurement, draft }) => {
    const points = measurement.points.map(pixel);
    const boundary = outline(measurement).map(pixel);
    const endpoint =
      measurement.tool === "annotation"
        ? points[0]!
        : boundary.reduce(
            (right, point) => (point.x > right.x ? point : right),
            boundary[0]!,
          );
    const labelLines = measurementLabels(measurement, intensity.value);
    const scale = inverseScale.value;
    // 多行参数作为完整文字块命中，汉字按全宽预留，避免只命中单个字形。
    const textWidth =
      Math.max(
        16,
        ...labelLines.map((line) =>
          [...line].reduce(
            (width, char) => width + (char.codePointAt(0)! > 255 ? 13 : 8),
            0,
          ),
        ),
      ) + 4;
    const textHeight = Math.max(15, labelLines.length * 15);
    const minimum = { x: 4 * scale, y: 14 * scale };
    const maximum = {
      x: Math.max(minimum.x, 512 - textWidth * scale),
      y: Math.max(minimum.y, 512 - (textHeight - 14) * scale),
    };
    const savedPosition = measurement.labelPosition
      ? pixel(measurement.labelPosition)
      : undefined;
    const labelX = Math.max(
      minimum.x,
      Math.min(maximum.x, savedPosition?.x ?? endpoint.x + 24 * scale),
    );
    const labelY = Math.max(
      minimum.y,
      Math.min(maximum.y, savedPosition?.y ?? endpoint.y),
    );
    return {
      id: annotation.id,
      annotation,
      measurement,
      draft,
      path: measurementPath(measurement),
      points,
      closed: isRoi(measurement.tool),
      arrow: measurement.tool === "annotation",
      color: measurement.tool === "livewire" ? "#39ff14" : "#ffff00",
      selected: !draft && annotation.id === props.selectedId,
      selectable: props.selectable && !draft && !props.disabled,
      textTransform: `translate(${labelX} ${labelY}) scale(${scale})`,
      leader: `M${endpoint.x},${endpoint.y} L${labelX},${labelY - 4 * scale}`,
      labelLines,
      textWidth,
      textHeight,
      labelPosition: { x: labelX / 5.12, y: labelY / 5.12 },
      labelMinimum: { x: minimum.x / 5.12, y: minimum.y / 5.12 },
      labelMaximum: { x: maximum.x / 5.12, y: maximum.y / 5.12 },
      // 手绘/边缘数百个采样点不逐一显示控件，整体移动仍可用。
      handles: measurement.points.length <= 32 ? points : [],
    };
  });
});
/** 参数区域只拖动文字位置，图形及控制点的命中仍走原有几何编辑。 */
function handleLabelEdit(
  event: PointerEvent,
  item: (typeof models.value)[number],
): void {
  if (!item.selectable) return;
  session.editLabel(
    event,
    item.annotation,
    item.labelPosition,
    item.labelMinimum,
    item.labelMaximum,
  );
}
/** 图元命中只在选择工具下编辑，绘制时鼠标事件落到统一绘制层。 */
function handleEdit(
  event: PointerEvent,
  annotation: MedicalMeasurementEntry,
): void {
  session.edit(event, annotation);
}
/** 控制点编辑通过同一捕获流程，保证取消不更改父级对象。 */
function handlePointEdit(
  event: PointerEvent,
  annotation: MedicalMeasurementEntry,
  index: number,
): void {
  session.edit(event, annotation, index);
}
/** 指针捕获会将双击重定向到SVG；用画布选择定位注释，避免丢失文字编辑入口。 */
function handleDoubleClick(): void {
  if (props.selectable) {
    const entry = props.measurements.find(
      (item) => item.id === props.selectedId,
    );
    if (entry) session.editText(entry);
  } else session.complete();
}
</script>
<template>
  <div class="medical-measurement-layer">
    <svg
      ref="svg"
      class="mml-svg"
      :class="{ 'mml-svg--drawing': activeTool && !disabled }"
      viewBox="0 0 512 512"
      preserveAspectRatio="none"
      tabindex="-1"
      :aria-label="t('medicalWorkbench.measurement.canvas')"
      @pointerdown="session.down"
      @pointermove="session.move"
      @pointerup="session.up"
      @pointercancel="session.cancel"
      @lostpointercapture="session.lost"
      @dblclick.stop.prevent="handleDoubleClick"
    >
      <defs>
        <marker
          id="medical-measurement-arrow"
          viewBox="0 0 10 10"
          refX="9"
          refY="5"
          markerWidth="8"
          markerHeight="8"
          orient="auto"
        >
          <path d="M1 1 9 5 1 9" fill="none" stroke="#ffff00" />
        </marker>
      </defs>
      <rect
        v-if="activeTool && !disabled"
        class="mml-drawing-surface"
        width="512"
        height="512"
        fill="transparent"
      />
      <g
        v-for="item in models"
        :key="item.id"
        class="mml-object"
        :class="{
          'mml-object--selected': item.selected,
          'mml-object--closed': item.closed && !item.draft,
        }"
        :style="{ color: item.color }"
        :data-measurement-id="item.id"
        :data-measurement-tool="item.measurement.tool"
      >
        <path
          :d="item.path"
          class="mml-path"
          :marker-end="
            item.arrow ? 'url(#medical-measurement-arrow)' : undefined
          "
        />
        <path
          v-if="item.selectable"
          :d="item.path"
          class="mml-hit"
          @pointerdown="handleEdit($event, item.annotation)"
          @dblclick.stop.prevent="session.editText(item.annotation)"
        />
        <path v-if="showLabels" :d="item.leader" class="mml-leader" />
        <g
          v-if="showLabels"
          :transform="item.textTransform"
          class="mml-text"
          :class="{ 'mml-text--selectable': item.selectable }"
          @pointerdown="handleLabelEdit($event, item)"
          @dblclick.stop.prevent="session.editText(item.annotation)"
        >
          <rect
            v-if="item.selectable"
            x="-2"
            y="-13"
            :width="item.textWidth"
            :height="item.textHeight"
            class="mml-text-hit"
          />
          <text
            v-for="(line, index) in item.labelLines"
            :key="index"
            x="0"
            :y="index * 15"
            class="font-sm"
          >
            {{ line }}
          </text>
        </g>
        <template v-if="item.selected && item.selectable">
          <circle
            v-for="(point, index) in item.handles"
            :key="index"
            :cx="point.x"
            :cy="point.y"
            :r="3 * inverseScale"
            class="mml-handle"
            @pointerdown="handlePointEdit($event, item.annotation, index)"
          />
        </template>
      </g>
    </svg>
    <MedicalMeasurementNoteModal
      v-model:value="text"
      :open="pendingText"
      :light="light"
      @confirm="session.confirmText"
      @cancel="session.cancel"
    />
  </div>
</template>
<style scoped>
.medical-measurement-layer {
  position: absolute;
  inset: 0;
  z-index: 8;
  pointer-events: none;
}
.mml-svg {
  width: 100%;
  height: 100%;
  overflow: visible;
  outline: none;
  pointer-events: none;
}
.mml-svg--drawing {
  pointer-events: auto;
  cursor: crosshair;
}
.mml-path,
.mml-leader {
  fill: none;
  stroke: currentColor;
  stroke-width: 1.2;
  vector-effect: non-scaling-stroke;
  pointer-events: none;
}
.mml-leader {
  stroke-dasharray: 2 3;
}
.mml-hit {
  fill: none;
  stroke: transparent;
  stroke-width: 12;
  vector-effect: non-scaling-stroke;
  pointer-events: stroke;
  cursor: move;
}
/* ROI 内部可悬停和选择；开放测量线不产生面填充。 */
.mml-object--closed .mml-hit {
  fill: transparent;
  pointer-events: all;
}
.mml-object--closed:hover .mml-path,
.mml-object--closed.mml-object--selected .mml-path {
  fill: currentColor;
  fill-opacity: 0.15;
}
.mml-text {
  fill: currentColor;
  font-family: Arial, sans-serif;
  font-weight: 600;
  user-select: none;
  paint-order: stroke;
  stroke: #0009;
  stroke-width: 1.5;
}
.mml-text--selectable {
  pointer-events: auto;
  cursor: move;
}
.mml-text-hit {
  fill: transparent;
  stroke: none;
  pointer-events: all;
}
.mml-handle {
  fill: #000;
  stroke: currentColor;
  stroke-width: 1;
  vector-effect: non-scaling-stroke;
  pointer-events: all;
  cursor: crosshair;
}
.mml-object--selected .mml-path {
  stroke-width: 1.8;
}
</style>
