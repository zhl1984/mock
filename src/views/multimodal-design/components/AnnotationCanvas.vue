<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import type { AnnotationObject, ToolKind } from "@/api/multimodal-design/types";

const props = defineProps<{
  image: string;
  objects: AnnotationObject[];
  selectedId: string;
  tool: ToolKind;
}>();
const emit = defineEmits<{
  "update:objects": [objects: AnnotationObject[]];
  select: [id: string];
}>();
const { t } = useI18n();
type Point = [number, number];
const svg = ref<SVGSVGElement | null>(null);
const pending = ref<Point[]>([]);
const imageFailed = ref(false);
// 拖动对象的控制点和拖绘新矩形共用指针捕获，拖出画布也能结束操作。
const drag = ref<{
  id: string;
  index: number;
  start: Point;
  current: Point;
} | null>(null);
const canFinish = computed(
  () => pending.value.length >= (props.tool === "polygon" ? 3 : 2),
);
const pendingPoints = computed(() =>
  pending.value.map((point) => point.join(",")).join(" "),
);
const draftRectangle = computed(() =>
  drag.value?.id === ""
    ? rectangle([drag.value.start, drag.value.current])
    : null,
);
// 展示模型与业务对象分离；渲染不向 props 写入临时路径或边框字段。
const shapes = computed(() =>
  props.objects.map((object) => ({
    ...object,
    rectangle: rectangle(object.points),
    vertices: object.points.map((point) => point.join(",")).join(" "),
    selected: object.id === props.selectedId,
    className:
      object.id === props.selectedId
        ? "ac-object ac-object--selected"
        : "ac-object",
  })),
);

/**
 * 将矩形的两个对角点转换为 SVG 尺寸，支持反向拖绘。
 * 输入和输出均使用画布原始坐标。
 * 缺少对角点时只渲染零面积轮廓，不补造对象。
 */
function rectangle(points: Point[]) {
  const [first = [0, 0], last = first] = points;
  return {
    x: Math.min(first[0], last[0]),
    y: Math.min(first[1], last[1]),
    width: Math.abs(last[0] - first[0]),
    height: Math.abs(last[1] - first[1]),
  };
}

/** 将屏幕位置映射到固定坐标系；CTM 同时处理自适应缩放和留白。 */
function position(event: PointerEvent): Point {
  const element = svg.value;
  // 未挂载画布时不参与几何更新。
  if (!element) return [0, 0];
  const matrix = element.getScreenCTM();
  let x: number;
  let y: number;
  // 真实浏览器以变换矩阵换算，测试环境以容器比例回退。
  if (matrix && element.createSVGPoint) {
    const point = element.createSVGPoint();
    point.x = event.clientX;
    point.y = event.clientY;
    const transformed = point.matrixTransform(matrix.inverse());
    x = transformed.x;
    y = transformed.y;
  } else {
    const box = element.getBoundingClientRect();
    x = ((event.clientX - box.left) / (box.width || 1000)) * 1000;
    y = ((event.clientY - box.top) / (box.height || 600)) * 600;
  }
  return [
    Math.round(Math.max(0, Math.min(1000, x))),
    Math.round(Math.max(0, Math.min(600, y))),
  ];
}

/**
 * 新对象只在当前帧生成，类别由工作台按批次规范赋初值。
 * 生成全新对象身份，默认不关联其他帧的既有轨迹。
 * points 使用新元组，避免未完成绘制与父草稿共享数组。
 */
function addObject(points: Point[]) {
  const id = `object-${globalThis.crypto.randomUUID()}`;
  const object: AnnotationObject = {
    id,
    trackId: id,
    category: "",
    tool: props.tool,
    points: points.map(([x, y]) => [x, y]),
    attributes: "",
    inherited: false,
  };
  emit("update:objects", [...props.objects, object]);
  emit("select", id);
}

/**
 * 命中控制点时拖动，命中图形时选中，否则按当前工具开始新增。
 * 控制点携带对象 ID 和点序，图形内部点击仅选中。
 * 矩形在抬起时提交，多边形和骨骼需要用户显式完成。
 */
function handlePointerDown(event: PointerEvent) {
  // 次键不应误触发新增，菜单键保留浏览器行为。
  if (event.button !== 0 || !svg.value) return;
  const target =
    event.target instanceof Element
      ? event.target.closest<SVGElement>("[data-object-id]")
      : null;
  const point = position(event);
  // 对象选择先于新增，因此在任一工具下都可以调整已有几何。
  if (target?.dataset.objectId) {
    emit("select", target.dataset.objectId);
    // 只有显式控制点命中才改变几何，点击填充区域不会挪动对象。
    if (target.dataset.pointIndex !== undefined) {
      drag.value = {
        id: target.dataset.objectId,
        index: Number(target.dataset.pointIndex),
        start: point,
        current: point,
      };
      svg.value.setPointerCapture?.(event.pointerId);
    }
    return;
  }
  // 单点不需要额外的完成步骤。
  if (props.tool === "point") addObject([point]);
  else if (props.tool === "rectangle") {
    drag.value = { id: "", index: 0, start: point, current: point };
    svg.value.setPointerCapture?.(event.pointerId);
  } else pending.value = [...pending.value, point];
}

/**
 * 拖拽仅替换命中点及外层数组，保留原对象和未命中点。
 * 调用方收到新数组后决定是否接纳，因此只读策略仍由父层控制。
 * 此组件不涉及类别、审核状态或跨帧同步。
 */
function handlePointerMove(event: PointerEvent) {
  // 未按住控制点或未开始矩形时，移动仅作为浏览器指针行为。
  if (!drag.value) return;
  const point = position(event);
  drag.value.current = point;
  // 新矩形在抬起指针前只显示轮廓，不产生半成品业务对象。
  if (!drag.value.id) return;
  const { id, index } = drag.value;
  emit(
    "update:objects",
    props.objects.map((object) =>
      object.id === id
        ? {
            ...object,
            points: object.points.map((item, i) =>
              i === index ? point : item,
            ),
          }
        : object,
    ),
  );
}

/** 释放后提交有效矩形，零面积点击不产生非法对象。 */
function handlePointerUp(event: PointerEvent) {
  const active = drag.value;
  // 非拖拽指针结束时无需提交几何。
  if (!active) return;
  handlePointerMove(event);
  // 两个坐标轴都有跨度时才是有效矩形。
  if (
    !active.id &&
    Math.abs(active.current[0] - active.start[0]) >= 2 &&
    Math.abs(active.current[1] - active.start[1]) >= 2
  )
    addObject([active.start, active.current]);
  drag.value = null;
  // 捕获可能已经由浏览器取消，避免释放未持有的指针。
  if (svg.value?.hasPointerCapture?.(event.pointerId))
    svg.value.releasePointerCapture(event.pointerId);
}

/** 取消未完成图形，切换工具或素材时不把点序带入下一帧。 */
function handleCancel() {
  pending.value = [];
  drag.value = null;
}

/** 多边形与骨骼满足最少点数后显式完成，规范点数由父工作台校验。 */
function handleFinish() {
  // 点数不足时保留绘制中的点，供用户继续追加。
  if (!canFinish.value) return;
  addObject(pending.value);
  handleCancel();
}

/** 素材加载失败单独提示，不替换成其他图片掩盖引用问题。 */
function handleImageError() {
  imageFailed.value = true;
}

// 每次素材改变都允许重新尝试加载，原素材仍通过 image 直接引用。
watch(
  () => props.image,
  () => {
    imageFailed.value = false;
    handleCancel();
  },
);
// 工具切换取消未完成的草图，已保存对象保持不变。
watch(() => props.tool, handleCancel);
</script>

<template>
  <div class="annotation-canvas flex-column gap-8">
    <!-- 错误态保留几何上下文，但明确告知原素材不可用。 -->
    <a-alert
      v-if="imageFailed"
      type="error"
      show-icon
      :message="t('multimodal.workbench.imageUnavailable')"
    />
    <svg
      ref="svg"
      class="ac-surface"
      viewBox="0 0 1000 600"
      tabindex="0"
      role="img"
      :aria-label="t('multimodal.workbench.canvas')"
      @pointerdown.prevent="handlePointerDown"
      @pointermove="handlePointerMove"
      @pointerup="handlePointerUp"
      @pointercancel="handleCancel"
      @keydown.enter.prevent="handleFinish"
      @keydown.esc.prevent="handleCancel"
    >
      <image
        v-if="image"
        :href="image"
        width="1000"
        height="600"
        preserveAspectRatio="none"
        @error="handleImageError"
      />
      <!-- 所有几何与素材使用相同1000×600画布，不把缩放后像素当原坐标。 -->
      <g
        v-for="object in shapes"
        :key="object.id"
        :class="object.className"
        :data-object-id="object.id"
      >
        <rect v-if="object.tool === 'rectangle'" v-bind="object.rectangle" />
        <polygon
          v-else-if="object.tool === 'polygon'"
          :points="object.vertices"
        />
        <!-- 骨骼连接可由工作台按配置快照提供；独立画布默认按点序连接。 -->
        <slot
          v-else-if="object.tool === 'skeleton'"
          name="skeleton"
          :object="object"
        >
          <polyline :points="object.vertices" class="ac-skeleton" />
        </slot>
        <g v-for="(point, index) in object.points" :key="index">
          <circle
            v-if="
              object.selected ||
              object.tool === 'point' ||
              object.tool === 'skeleton'
            "
            :cx="point[0]"
            :cy="point[1]"
            :r="object.selected ? 7 : 5"
            class="ac-handle"
            :data-object-id="object.id"
            :data-point-index="index"
          />
        </g>
        <text
          v-if="object.points[0]"
          :x="object.points[0][0]"
          :y="Math.max(18, object.points[0][1] - 12)"
          class="ac-label font-md"
        >
          {{
            object.category || t("multimodal.workbench.tools." + object.tool)
          }}
        </text>
      </g>
      <!-- 新增草图不进入正式对象列表，取消不会污染业务草稿。 -->
      <rect v-if="draftRectangle" v-bind="draftRectangle" class="ac-draft" />
      <polyline
        v-if="pending.length"
        :points="pendingPoints"
        class="ac-draft"
      />
      <circle
        v-for="(point, index) in pending"
        :key="index"
        :cx="point[0]"
        :cy="point[1]"
        r="5"
        class="ac-draft"
      />
    </svg>
    <div
      v-if="pending.length"
      class="flex items-center flex-wrap gap-8"
      aria-live="polite"
    >
      <span class="font-sm">{{
        t("multimodal.workbench.drawPending", { count: pending.length })
      }}</span>
      <a-button size="small" :disabled="!canFinish" @click="handleFinish">{{
        t("multimodal.workbench.finishDrawing")
      }}</a-button>
      <a-button size="small" @click="handleCancel">{{
        t("multimodal.workbench.cancelDrawing")
      }}</a-button>
    </div>
  </div>
</template>

<style scoped>
/* 画布只接管触摸绘制；外围工作台仍可滚动。 */
.annotation-canvas {
  min-width: 0;
}
.ac-surface {
  width: 100%;
  aspect-ratio: 5 / 3;
  background: var(--dm-bg-layout);
  border: 1px solid var(--dm-border);
  border-radius: 6px;
  touch-action: none;
  cursor: crosshair;
}
/* 半透明对象填充仍保留素材内容，选中态使用主题成功色区分。 */
.ac-object {
  stroke: var(--dm-primary);
  stroke-width: 3;
  fill: var(--dm-outline);
  cursor: pointer;
}
.ac-object--selected {
  stroke: var(--dm-success);
}
.ac-skeleton {
  fill: none;
}
.ac-handle {
  fill: var(--dm-bg-container);
  stroke-width: 3;
  cursor: move;
}
/* 标签描边在复杂素材上保持清晰，不为主题写死黑白色。 */
.ac-label {
  fill: var(--dm-text);
  stroke: var(--dm-bg-container);
  stroke-width: 3;
  paint-order: stroke;
  pointer-events: none;
}
.ac-draft {
  fill: none;
  stroke: var(--dm-warning);
  stroke-width: 3;
  stroke-dasharray: 8 4;
  pointer-events: none;
}
</style>
