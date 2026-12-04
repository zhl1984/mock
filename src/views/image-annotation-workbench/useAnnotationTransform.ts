import { cuboidVertices } from "./cuboid";
import { hasDerivedGeometry, pointBounds } from "./centerLine";
import { minimumGuideHandleScale, sampleGuideLine } from "./guideLine";
import { computed, onBeforeUnmount, ref, watch, type Ref } from "vue";
import utils from "@/utils";
import { scaleSkeleton } from "./skeletonTransform";
import {
  rotatedRectangleCorners,
  rotateRectangleOffset,
} from "./rectangleGeometry";
import type {
  ImageAnnotationGeometry,
  ImageAnnotationPoint,
  ImageAnnotationResult,
  ImageAnnotationTool,
} from "./types";

type ResizeHandle = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";
// 数字模式表示图元顶点或矩形关键点的索引。
type TransformMode = ResizeHandle | "move" | "rotate" | number;
interface TransformProps {
  tool: ImageAnnotationTool | null;
  outlineSelection?: boolean;
  readonly?: boolean;
  loading?: boolean;
  loadFailed?: boolean;
  frame?: number;
  selectedResultId?: string;
  results: ImageAnnotationResult[];
}
interface DragState {
  // 保存按下时的原对象，不以每次预览累加位移，避免拖拽产生坐标漂移。
  result: ImageAnnotationResult;
  mode: TransformMode;
  start: ImageAnnotationPoint;
  bounds: DOMRect;
  pointerId: number;
  target: Element;
}

/**
 * 当前画布专属的几何编辑会话；props提供当前帧，viewport提供变换后的底图。
 * 在图像百分比坐标中预览拖拽，父级数据在释放前保持不变。
 * commit只在有效释放时调用一次，由页面处理关键帧提升及撤回历史。
 * 不把对象级属性更新混入拖拽，不编辑叠帧或当前帧不存在的几何。
 */
export function useAnnotationTransform(
  props: TransformProps,
  viewport: Ref<HTMLElement | undefined>,
  commit: (id: string, geometry: ImageAnnotationGeometry) => void,
) {
  const drag = ref<DragState>();
  const preview = ref<ImageAnnotationResult>();
  const editable = computed(
    () =>
      props.tool === "move" &&
      !props.readonly &&
      !props.loading &&
      !props.loadFailed,
  );
  const results = computed(() =>
    props.results.map((result) =>
      result.id === preview.value?.id ? preview.value : result,
    ),
  );
  const selectedRectangle = computed(() =>
    results.value.find(
      (result) =>
        editable.value &&
        result.id === props.selectedResultId &&
        result.visible &&
        !result.isGlobalTag &&
        (!result.shape || result.shape === "rectangle"),
    ),
  );
  const selectedPolygon = computed(() =>
    results.value.find(
      (result) =>
        editable.value &&
        result.id === props.selectedResultId &&
        result.visible &&
        !result.isGlobalTag &&
        !hasDerivedGeometry(result) &&
        (result.shape === "polygon" || result.shape === "line"),
    ),
  );
  const selectedSkeleton = computed(() =>
    results.value.find(
      (result) =>
        editable.value &&
        result.id === props.selectedResultId &&
        result.visible &&
        !result.isGlobalTag &&
        result.shape === "skeleton" &&
        result.points?.length,
    ),
  );
  // 旧四点快照只在编辑视图展开；选中和预览不改写已保存数据。
  const selectedCuboid = computed(() => {
    const result = results.value.find(
      (item) =>
        editable.value &&
        item.id === props.selectedResultId &&
        item.visible &&
        !item.isGlobalTag &&
        item.shape === "cuboid",
    );
    if (!result) return undefined;
    const points = cuboidVertices(result);
    return points.length === 8 ? { ...result, points } : undefined;
  });
  // 角点双轴缩放，边缘单轴缩放；只为矩形提供这组控制，不改变多点拓扑。
  const modes: ResizeHandle[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];
  const handles = modes.map((mode) => ({
    mode,
    className: `ac-transform-handle--${mode}`,
  }));
  const edges = handles.filter(({ mode }) => mode.length === 1);
  const active = computed(() => Boolean(drag.value));

  /**
   * 清理捕获与预览；取消不会写入父级数据或编辑历史。
   * 先清空会话再释放捕获，避免lostpointercapture重入时处理同一会话。
   * 切帧及卸载均复用此入口，不让旧对象的未提交预览残留。
   */
  function cancel(): void {
    const previous = drag.value;
    drag.value = undefined;
    preview.value = undefined;
    if (previous?.target.hasPointerCapture?.(previous.pointerId)) {
      previous.target.releasePointerCapture(previous.pointerId);
    }
  }

  /**
   * 保存底图变换后的边界，以屏幕位移换算出稳定的百分比几何位移。
   * 捕获当前指针，使拖出对象或底图后仍能收到释放和取消。
   * 聚焦画布以接收Esc，不让浏览器的文字选择接管拖拽。
   */
  function start(
    event: PointerEvent,
    result: ImageAnnotationResult,
    mode: TransformMode = "move",
  ): void {
    if (
      !editable.value ||
      event.button !== 0 ||
      event.isPrimary === false ||
      drag.value ||
      !result.visible ||
      (mode === "rotate" &&
        (result.id !== props.selectedResultId ||
          (result.shape && result.shape !== "rectangle"))) ||
      (hasDerivedGeometry(result) &&
        !(
          result.guideLineSource &&
          result.id === props.selectedResultId &&
          (mode === 1 || mode === 2) &&
          result.points?.length === 4
        )) ||
      // Mask 只允许像素编辑，选择工具不提供整体几何移动。
      result.shape === "mask" ||
      result.isGlobalTag
    )
      return;
    // 未选中也可直接整体移动；骨骼和立体框的单点编辑须先选中整体。
    if (
      (result.shape === "skeleton" || result.shape === "cuboid") &&
      mode !== "move" &&
      result.id !== props.selectedResultId
    )
      return;
    // 历史立体框在首次有效顶点拖拽时展开八点；其他图元保持原拓扑。
    const vertexPoints =
      result.shape === "cuboid"
        ? cuboidVertices(result)
        : result.shape === "rectangle"
          ? result.rectangleKeypoints
          : result.points;
    // 顶点模式仅接受有效节点，避免过期控制点改变其他图元。
    if (
      typeof mode === "number" &&
      (!["polygon", "line", "skeleton", "cuboid", "rectangle"].includes(
        result.shape ?? "",
      ) ||
        !vertexPoints?.[mode] ||
        (result.shape === "rectangle" &&
          (!props.outlineSelection || result.id !== props.selectedResultId)) ||
        (result.shape === "cuboid" && vertexPoints.length !== 8))
    )
      return;
    const bounds = viewport.value?.getBoundingClientRect();
    if (!bounds?.width || !bounds.height) return;
    const target = event.currentTarget as Element;
    target
      .closest<HTMLElement>(".annotation-canvas")
      ?.focus({ preventScroll: true });
    drag.value = {
      result:
        result.shape === "cuboid" && typeof mode === "number"
          ? { ...result, points: vertexPoints, depthOffset: undefined }
          : result,
      mode,
      bounds,
      target,
      pointerId: event.pointerId,
      start: { x: event.clientX, y: event.clientY },
    };
    target.setPointerCapture?.(event.pointerId);
    event.preventDefault();
  }

  /** 约束单个坐标，缩放保持对边固定且不允许矩形翻转。 */
  function clamp(value: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, value));
  }

  /** 按屏幕像素将鼠标位移投影到切线射线，避免非等比视口下投影偏移。 */
  function moveGuideHandle(
    result: ImageAnnotationResult,
    mode: 1 | 2,
    bounds: DOMRect,
    deltaX: number,
    deltaY: number,
  ): ImageAnnotationResult {
    const source = result.guideLineSource!;
    const points = result.points!.slice();
    const anchor = points[mode === 1 ? 0 : 3]!;
    const handle = points[mode]!;
    const dx = handle.x - anchor.x;
    const dy = handle.y - anchor.y;
    const screenX = (dx * bounds.width) / 100;
    const screenY = (dy * bounds.height) / 100;
    const lengthSquared = screenX ** 2 + screenY ** 2;
    if (!lengthSquared) return result;
    const scales: [number, number] = [...(source.handleScales ?? [1, 1])];
    const previous = scales[mode - 1]!;
    const multiplier =
      1 + (deltaX * screenX + deltaY * screenY) / lengthSquared;
    const scale = Math.max(minimumGuideHandleScale, previous * multiplier);
    if (!Number.isFinite(scale) || Math.abs(scale - previous) < 1e-10)
      return result;
    scales[mode - 1] = scale;
    points[mode] = {
      x: anchor.x + (dx * scale) / previous,
      y: anchor.y + (dy * scale) / previous,
    };
    return {
      ...result,
      ...pointBounds(sampleGuideLine(points), 3),
      points,
      guideLineSource: { ...source, handleScales: scales },
    };
  }

  /**
   * 更新本地预览，不写入结果集合；其他指针不能接管当前拖拽。
   * 以按下时的坐标计算总位移，放大底图后相同屏幕位移对应更小的图像位移。
   * 平移多点图形时同时移动全部顶点，立体框正面和背面共同参与边界约束。
   * 缩放固定对边，最小尺寸为图像的1%，不允许反向拖动后翻转。
   */
  function move(event: PointerEvent): void {
    const state = drag.value;
    if (!state || event.pointerId !== state.pointerId) return;
    const { result, mode, bounds, start } = state;
    const aspect = bounds.width / bounds.height;
    if (mode === "rotate") {
      const x =
        bounds.left + ((result.x + result.width / 2) * bounds.width) / 100;
      const y =
        bounds.top + ((result.y + result.height / 2) * bounds.height) / 100;
      // 鼠标正好经过旋转中心时，方向无定义，保留上一个角度。
      if (event.clientX === x && event.clientY === y) return;
      const angle = Math.atan2(event.clientY - y, event.clientX - x);
      const initial = Math.atan2(start.y - y, start.x - x);
      const degrees =
        (result.rotation ?? 0) + ((angle - initial) * 180) / Math.PI;
      const rotation = ((degrees % 360) + 360) % 360;
      preview.value =
        rotation === (result.rotation ?? 0)
          ? result
          : { ...result, shape: "rectangle", rotation };
      return;
    }
    if (result.guideLineSource && (mode === 1 || mode === 2)) {
      preview.value = moveGuideHandle(
        result,
        mode,
        bounds,
        event.clientX - start.x,
        event.clientY - start.y,
      );
      return;
    }
    let dx = ((event.clientX - start.x) * 100) / bounds.width;
    let dy = ((event.clientY - start.y) * 100) / bounds.height;
    // 在框的局部轴上移动并限位，框旋转后关键点仍保存在框内。
    if (typeof mode === "number" && result.shape === "rectangle") {
      const offset = rotateRectangleOffset(
        { x: dx, y: dy },
        -(result.rotation ?? 0),
        aspect,
      );
      const rectangleKeypoints = result.rectangleKeypoints!.map(
        (point, index) =>
          index === mode
            ? {
                x: clamp(point.x + offset.x / result.width, 0, 1),
                y: clamp(point.y + offset.y / result.height, 0, 1),
              }
            : point,
      );
      preview.value = { ...result, rectangleKeypoints };
      return;
    }
    // 只替换一个顶点，并用全体顶点重算包围框；相邻边随 points 实时重绘。
    if (typeof mode === "number") {
      const points = result.points!.map((point, index) =>
        index === mode
          ? { x: clamp(point.x + dx, 0, 100), y: clamp(point.y + dy, 0, 100) }
          : { ...point },
      );
      // 原地点击、拖回起点或贴边无位移不修正旧包围框，也不生成空历史。
      if (utils.isEqual(points, result.points)) {
        preview.value = result;
        return;
      }
      const xs = points.map((point) => point.x);
      const ys = points.map((point) => point.y);
      const x = Math.min(...xs);
      const y = Math.min(...ys);
      preview.value = {
        ...result,
        points,
        x,
        y,
        width: Math.max(...xs) - x,
        height: Math.max(...ys) - y,
      };
      return;
    }
    if (mode === "move") {
      const points = result.points?.length
        ? result.points
        : [
            { x: result.x, y: result.y },
            { x: result.x + result.width, y: result.y + result.height },
          ];
      const extent = result.rotation
        ? rotatedRectangleCorners(result, aspect)
        : result.shape === "cuboid"
          ? cuboidVertices(result)
          : points;
      dx = clamp(
        dx,
        -Math.min(...extent.map((point) => point.x)),
        100 - Math.max(...extent.map((point) => point.x)),
      );
      dy = clamp(
        dy,
        -Math.min(...extent.map((point) => point.y)),
        100 - Math.max(...extent.map((point) => point.y)),
      );
      preview.value = {
        ...result,
        x: result.x + dx,
        y: result.y + dy,
        points: result.points?.map((point) => ({
          x: point.x + dx,
          y: point.y + dy,
        })),
      };
      return;
    }
    // 骨骼自由缩放时同时重算节点坐标，普通矩形只需改变外框。
    if (result.shape === "skeleton") {
      preview.value = scaleSkeleton(result, mode, dx, dy);
      return;
    }
    let left = result.x;
    let top = result.y;
    let right = result.x + result.width;
    let bottom = result.y + result.height;
    const rotation = result.rotation ?? 0;
    // 车道线允许绘制小于底图 1% 的框，调整时保留这种尺寸。
    const minimumWidth = props.outlineSelection
      ? Math.min(result.width, 300 / bounds.width)
      : 1;
    const minimumHeight = props.outlineSelection
      ? Math.min(result.height, 300 / bounds.height)
      : 1;
    // 先回到框的局部轴缩放，再把中心位移转回图像轴以固定对边。
    if (rotation)
      ({ x: dx, y: dy } = rotateRectangleOffset(
        { x: dx, y: dy },
        -rotation,
        aspect,
      ));
    if (mode.includes("w"))
      left = clamp(left + dx, rotation ? -100 : 0, right - minimumWidth);
    if (mode.includes("e"))
      right = clamp(right + dx, left + minimumWidth, rotation ? 200 : 100);
    if (mode.includes("n"))
      top = clamp(top + dy, rotation ? -100 : 0, bottom - minimumHeight);
    if (mode.includes("s"))
      bottom = clamp(bottom + dy, top + minimumHeight, rotation ? 200 : 100);
    const offset = rotateRectangleOffset(
      {
        x: (left + right) / 2 - (result.x + result.width / 2),
        y: (top + bottom) / 2 - (result.y + result.height / 2),
      },
      rotation,
      aspect,
    );
    preview.value = {
      ...result,
      x: result.x + offset.x + (result.width - (right - left)) / 2,
      y: result.y + offset.y + (result.height - (bottom - top)) / 2,
      width: right - left,
      height: bottom - top,
    };
  }

  /**
   * 释放坐标也参与最终预览，避免最后一次移动事件缺失时丢失位移。
   * 无实际几何变化不提交，单击或拖回原位不产生空的撤回步骤。
   * 取消捕获前清空拖拽，防止丢失捕获重复提交。
   */
  function finish(event: PointerEvent): void {
    const state = drag.value;
    if (!state || event.pointerId !== state.pointerId) return;
    move(event);
    const next = preview.value;
    cancel();
    const changed =
      next &&
      (state.result.x !== next.x ||
        state.result.y !== next.y ||
        state.result.width !== next.width ||
        state.result.height !== next.height ||
        state.result.rotation !== next.rotation ||
        !utils.isEqual(
          state.result.rectangleKeypoints,
          next.rectangleKeypoints,
        ) ||
        !utils.isEqual(state.result.points, next.points));
    if (next && changed)
      commit(next.id, {
        x: next.x,
        y: next.y,
        width: next.width,
        height: next.height,
        points: next.points,
        depthOffset: next.depthOffset,
        ...(next.rotation !== undefined && { rotation: next.rotation }),
        ...(next.rectangleKeypoints && {
          rectangleKeypoints: next.rectangleKeypoints,
        }),
        ...(next.guideLineSource && { guideLineSource: next.guideLineSource }),
      });
  }

  watch(
    () => [
      props.frame,
      props.tool,
      props.readonly,
      props.loading,
      props.loadFailed,
    ],
    cancel,
    { flush: "sync" },
  );
  // 外部撤回、可见性变化或结果替换时，旧对象预览不再具有提交资格。
  watch(() => props.results, cancel, { flush: "sync" });
  // 同一次按下选中新对象后，父级回传该ID不应取消刚开始的拖拽。
  watch(
    () => props.selectedResultId,
    (id) => {
      if (drag.value && id !== drag.value.result.id) cancel();
    },
    { flush: "sync" },
  );
  onBeforeUnmount(cancel);
  return {
    results,
    selectedRectangle,
    selectedPolygon,
    selectedSkeleton,
    selectedCuboid,
    handles,
    edges,
    active,
    start,
    move,
    finish,
    cancel,
  };
}
