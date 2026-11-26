import {
  computed,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
  type Ref,
} from "vue";
import type { ImageAnnotationPoint as Point } from "@/views/image-annotation-workbench/types";
import type {
  MedicalMeasurementEntry,
  MedicalMeasurement,
  MedicalMeasurementTool,
} from "./types";
import {
  clampPoint,
  distance,
  translateMeasurement,
  validMeasurement,
} from "./measurementGeometry";
import { createEdgeTracer } from "./measurementEdges";
import { editDiameter, perpendicularAxes } from "./measurementBidirectional";
import utils from "@/utils";

interface DrawingProps {
  activeTool?: MedicalMeasurementTool;
  annotationId?: string;
  selectable: boolean;
  disabled: boolean;
  slice: number;
  imageUrl: string;
}
interface Callbacks {
  create: (item: MedicalMeasurement) => void;
  update: (id: string, item: MedicalMeasurement) => void;
  select: (id: string) => void;
  edgeUnavailable: () => void;
}
type Drag = {
  id: string;
  item: MedicalMeasurement;
  start: Point;
  handle?: number;
  label?: { origin: Point; min: Point; max: Point };
};

/** 单层测量草稿及控制点编辑；提交只发生在完整几何有效时，取消不写历史。 */
export function useMeasurementDrawing(
  props: DrawingProps,
  svg: Ref<SVGSVGElement | undefined>,
  pixels: Ref<ImageData | undefined>,
  callbacks: Callbacks,
) {
  const points = ref<Point[]>([]);
  const preview = ref<Point[]>([]);
  const drawing = ref(false);
  const pendingText = ref(false);
  const text = ref("");
  const drag = ref<Drag>();
  const edited = ref<MedicalMeasurement>();
  let pointerId: number | undefined;
  let textTargetId: string | undefined;
  let textOriginal: MedicalMeasurement | undefined;
  let tracer: ReturnType<typeof createEdgeTracer> | undefined;
  const draft = computed<MedicalMeasurement | undefined>(() =>
    props.activeTool && points.value.length
      ? {
          tool: props.activeTool,
          points:
            props.activeTool === "bidirectional" &&
            points.value[0] &&
            preview.value[0]
              ? perpendicularAxes(points.value[0], preview.value[0])
              : [...points.value, ...preview.value],
          text: text.value,
        }
      : undefined,
  );

  /** 读取变换后的SVG屏幕范围，转换为百分比；缩放平移不影响保存坐标。 */
  function position(event: PointerEvent): Point {
    const bounds = svg.value!.getBoundingClientRect();
    return clampPoint({
      x: ((event.clientX - bounds.left) / bounds.width) * 100,
      y: ((event.clientY - bounds.top) / bounds.height) * 100,
    });
  }
  /** 释放当前捕获，先清标识以避免lostpointercapture重入清除刚提交的状态。 */
  function release(): void {
    const id = pointerId;
    pointerId = undefined;
    if (id !== undefined && svg.value?.hasPointerCapture(id))
      svg.value.releasePointerCapture(id);
  }
  /** 清空未完成的路径、注释及编辑预览；已保存对象完全由父页维护。 */
  function cancel(): void {
    drawing.value = false;
    drag.value = undefined;
    edited.value = undefined;
    points.value = [];
    preview.value = [];
    pendingText.value = false;
    text.value = "";
    tracer = undefined;
    textTargetId = undefined;
    textOriginal = undefined;
    release();
  }
  /** 捕获拖动指针，支持拖出图像后仍正常释放并约束到边界。 */
  function capture(event: PointerEvent): void {
    pointerId = event.pointerId;
    svg.value?.setPointerCapture(event.pointerId);
  }
  /** 封闭工具双击或Enter完成，智能边缘最后一段仍沿梯度回到起点。 */
  function complete(): void {
    if (pendingText.value || !props.activeTool || points.value.length < 3)
      return;
    let next = [...points.value];
    if (props.activeTool === "livewire" && tracer)
      next = [...next, ...tracer.path(next[0]!)];
    const item = { tool: props.activeTool, points: next };
    if (validMeasurement(item)) {
      callbacks.create(item);
      cancel();
    }
  }
  /** 双击已有注释开启画布内文字编辑，不生成对象或依赖属性面板。 */
  function editText(entry: MedicalMeasurementEntry): void {
    if (
      props.disabled ||
      !props.selectable ||
      entry.measurement.tool !== "annotation"
    )
      return;
    cancel();
    textTargetId = entry.id;
    textOriginal = utils.cloneDeep(entry.measurement);
    points.value = utils.cloneDeep(entry.measurement.points);
    text.value = entry.measurement.text ?? "";
    pendingText.value = true;
    callbacks.select(entry.id);
  }
  /** 注释确认后保存箭头与非空文本；空输入继续保留编辑。 */
  function confirmText(): void {
    const item: MedicalMeasurement = {
      ...textOriginal,
      tool: "annotation",
      points: [...points.value],
      text: text.value.trim(),
    };
    if (validMeasurement(item)) {
      if (textTargetId) callbacks.update(textTargetId, item);
      else callbacks.create(item);
      cancel();
    }
  }
  /** 长径一次拖动提交自动短径，注释则等待弹窗确认。 */
  function commit(): void {
    const item = draft.value;
    if (!item) return;
    points.value = item.points;
    preview.value = [];
    if (item.tool === "annotation") {
      if (distance(points.value[0]!, points.value[1]!) < 1) cancel();
      else pendingText.value = true;
      return;
    }
    if (validMeasurement(item)) callbacks.create(item);
    cancel();
  }
  /** 点击式轮廓追加控制点；拖动式工具仅记录初始点及捕获。 */
  function down(event: PointerEvent): void {
    if (
      event.button !== 0 ||
      !props.activeTool ||
      props.disabled ||
      pendingText.value ||
      drawing.value
    )
      return;
    event.stopPropagation();
    event.preventDefault();
    svg.value?.focus({ preventScroll: true });
    const point = position(event),
      tool = props.activeTool;
    if (tool === "spline" || tool === "livewire") {
      // 浏览器双击第二次按下不重复加入终点。
      if (event.detail >= 2) return;
      if (tool === "livewire") {
        if (!pixels.value) {
          callbacks.edgeUnavailable();
          return;
        }
        tracer ??= createEdgeTracer(pixels.value);
        points.value = points.value.length
          ? [...points.value, ...tracer.path(point)]
          : [point];
        tracer.anchor(point);
      } else if (
        !points.value.length ||
        distance(points.value.at(-1)!, point) > 1
      )
        points.value = [...points.value, point];
      preview.value = [];
      return;
    }
    points.value = [point];
    preview.value = [point];
    drawing.value = true;
    capture(event);
  }
  /** 文字拖动复用捕获及提交历史，只改变文字基线位置，不改几何或临床参数。 */
  function editLabel(
    event: PointerEvent,
    entry: MedicalMeasurementEntry,
    origin: Point,
    min: Point,
    max: Point,
  ): void {
    edit(event, entry);
    if (
      drag.value?.id === entry.id &&
      pointerId === event.pointerId &&
      event.button === 0
    )
      drag.value.label = { origin, min, max };
  }
  /** 对象选择/控制点编辑与绘制互斥，右键交还父画布处理视图手势。 */
  function edit(
    event: PointerEvent,
    annotation: MedicalMeasurementEntry,
    handle?: number,
  ): void {
    if (
      event.button !== 0 ||
      props.disabled ||
      !props.selectable ||
      !annotation.measurement
    )
      return;
    event.stopPropagation();
    event.preventDefault();
    callbacks.select(annotation.id);
    // 编辑接管焦点，切层滑块或表单不再拦截本次拖动后的撤回及删除快捷键。
    svg.value?.focus({ preventScroll: true });
    drag.value = {
      id: annotation.id,
      item: utils.cloneDeep(annotation.measurement),
      start: position(event),
      handle,
    };
    edited.value = drag.value.item;
    capture(event);
  }
  /** 预览仅更新本地草稿；自由曲线按最小像素距离采样以限制快照大小。 */
  function move(event: PointerEvent): void {
    if (props.disabled || pendingText.value) return;
    const point = position(event);
    if (drag.value && pointerId === event.pointerId) {
      const current = drag.value;
      if (current.label) {
        const { origin, min, max } = current.label;
        // 单击选中及双击注释不应写入默认布局，避免没有移动也产生编辑历史。
        if (point.x === current.start.x && point.y === current.start.y) {
          edited.value = current.item;
          return;
        }
        edited.value = {
          ...current.item,
          labelPosition: {
            x: Math.max(
              min.x,
              Math.min(max.x, origin.x + point.x - current.start.x),
            ),
            y: Math.max(
              min.y,
              Math.min(max.y, origin.y + point.y - current.start.y),
            ),
          },
        };
        return;
      }
      edited.value =
        current.handle === undefined
          ? translateMeasurement(current.item, {
              x: point.x - current.start.x,
              y: point.y - current.start.y,
            })
          : current.item.tool === "bidirectional"
            ? editDiameter(current.item, current.handle, point)
            : {
                ...current.item,
                points: current.item.points.map((p, i) =>
                  i === current.handle ? point : p,
                ),
              };
      return;
    }
    if (!props.activeTool || !points.value.length) return;
    if (props.activeTool === "livewire")
      preview.value = tracer?.path(point) ?? [];
    else if (props.activeTool === "spline") preview.value = [point];
    else if (drawing.value && pointerId === event.pointerId) {
      if (
        props.activeTool === "freehand" &&
        distance(points.value.at(-1)!, point) >= 1.5 &&
        points.value.length < 4000
      )
        points.value = [...points.value, point];
      preview.value = [point];
    }
  }
  /** 释放一次只提交一次，失去捕获或切层不会提交未完成的编辑。 */
  function up(event: PointerEvent): void {
    if (pointerId !== event.pointerId) return;
    move(event);
    if (drag.value) {
      const current = drag.value,
        next = edited.value;
      drag.value = undefined;
      edited.value = undefined;
      release();
      if (
        next &&
        validMeasurement(next) &&
        JSON.stringify(next) !== JSON.stringify(current.item)
      )
        callbacks.update(current.id, next);
    } else if (drawing.value) {
      drawing.value = false;
      release();
      commit();
    }
  }
  /** 捕获丢失只取消仍活跃的拖动，已释放并提交的图形不受影响。 */
  function lost(): void {
    if (pointerId !== undefined) cancel();
  }
  /** 绘制快捷键不干扰表单、帮助和输入法，Esc优先取消未完成图形。 */
  function keydown(event: KeyboardEvent): void {
    if (
      event.defaultPrevented ||
      event.isComposing ||
      (!points.value.length && !drag.value) ||
      (event.target instanceof Element &&
        event.target.closest(
          'input,textarea,[contenteditable="true"],[role="dialog"]',
        ))
    )
      return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      cancel();
    }
    if (event.key === "Enter") {
      event.preventDefault();
      event.stopPropagation();
      complete();
    }
  }
  watch(
    () => [props.activeTool, props.slice, props.imageUrl, props.disabled],
    cancel,
  );
  // 只取消绘制草稿，选择已有测量切换归属时仍允许拖动。
  watch(
    () => props.annotationId,
    () => {
      if (props.activeTool) cancel();
    },
  );
  onMounted(() => document.addEventListener("keydown", keydown, true));
  onBeforeUnmount(() => {
    document.removeEventListener("keydown", keydown, true);
    cancel();
  });
  return {
    points,
    draft,
    drag,
    edited,
    pendingText,
    text,
    down,
    move,
    up,
    lost,
    edit,
    editLabel,
    complete,
    confirmText,
    editText,
    cancel,
  };
}
