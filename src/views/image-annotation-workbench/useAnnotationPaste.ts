import { cuboidVertices } from "./cuboid";
import { rotatedRectangleCorners } from "./rectangleGeometry";
import {
  computed,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
  type Ref,
} from "vue";
import utils from "@/utils";
import { decodeMask, encodeMask, maskBounds } from "./mask";
import type { ImageAnnotationPoint, ImageAnnotationResult } from "./types";

/** 保持图元尺寸和拓扑，以鼠标为中心平移并整体约束在图像内。 */
export function positionPastedResult(
  source: ImageAnnotationResult,
  point: ImageAnnotationPoint,
  aspect = 1,
): ImageAnnotationResult | undefined {
  const result = utils.cloneDeep(source);
  const points = result.points?.length
    ? result.points
    : [
        { x: result.x, y: result.y },
        { x: result.x + result.width, y: result.y + result.height },
      ];
  // 立体框的前后两面共同参与边界约束，不能只裁切正面。
  const extent = result.rotation
    ? rotatedRectangleCorners(result, aspect)
    : result.shape === "cuboid"
      ? cuboidVertices(result)
      : points;
  const left = Math.min(...extent.map((p) => p.x));
  const top = Math.min(...extent.map((p) => p.y));
  const right = Math.max(...extent.map((p) => p.x));
  const bottom = Math.max(...extent.map((p) => p.y));
  if (right - left > 100 || bottom - top > 100) return;
  const dx = Math.max(
    -left,
    Math.min(100 - right, point.x - (left + right) / 2),
  );
  const dy = Math.max(
    -top,
    Math.min(100 - bottom, point.y - (top + bottom) / 2),
  );
  if (result.shape === "mask" && result.mask) {
    const { width, height } = result.mask;
    const pixels = decodeMask(result.mask);
    const shifted = new Uint8Array(pixels.length);
    // 整像素位移不重采样，保留Mask孔洞及形状，也不裁掉边界像素。
    const offsetX = Math.round((dx * width) / 100);
    const offsetY = Math.round((dy * height) / 100);
    for (let index = 0; index < pixels.length; index++) {
      if (!pixels[index]) continue;
      const x = (index % width) + offsetX;
      const y = Math.floor(index / width) + offsetY;
      if (x >= 0 && x < width && y >= 0 && y < height)
        shifted[y * width + x] = 1;
    }
    result.mask = encodeMask(shifted, width, height);
    const box = maskBounds(result.mask);
    if (!box) return;
    return { ...result, ...box };
  }
  return {
    ...result,
    x: result.x + dx,
    y: result.y + dy,
    points: result.points?.map((p) => ({ x: p.x + dx, y: p.y + dy })),
  };
}

interface PasteProps {
  tool: string | null;
  frame?: number;
  imageUrl?: string;
  readonly?: boolean;
  loading?: boolean;
  loadFailed?: boolean;
}

/** 画布仅管理临时落点；确认通过父级写入轨迹、覆盖和撤销历史。 */
export function useAnnotationPaste(
  props: PasteProps,
  viewport: Ref<HTMLElement | undefined>,
  commit: (result: ImageAnnotationResult) => void,
) {
  const source = ref<ImageAnnotationResult>();
  const preview = ref<ImageAnnotationResult>();
  let pointer: ImageAnnotationPoint | undefined;
  const active = computed(() => Boolean(source.value));

  /** 只移除预览；页面保留的复制快照可用于下一次粘贴。 */
  function cancel(): boolean {
    const wasActive = active.value;
    source.value = undefined;
    preview.value = undefined;
    return wasActive;
  }

  /** 同步鼠标并刷新图像内预览；图像外点击不落盘。 */
  function move(event?: Pick<PointerEvent, "clientX" | "clientY">): void {
    if (event) pointer = { x: event.clientX, y: event.clientY };
    if (!source.value) return;
    const bounds = viewport.value?.getBoundingClientRect();
    preview.value =
      bounds?.width &&
      bounds.height &&
      pointer &&
      pointer.x >= bounds.left &&
      pointer.x <= bounds.right &&
      pointer.y >= bounds.top &&
      pointer.y <= bounds.bottom
        ? positionPastedResult(
            source.value,
            {
              x: ((pointer.x - bounds.left) * 100) / bounds.width,
              y: ((pointer.y - bounds.top) * 100) / bounds.height,
            },
            bounds.width / bounds.height,
          )
        : undefined;
  }

  /** 有效快照进入落点状态，沿用上一次鼠标位置立即展示。 */
  function start(result: ImageAnnotationResult): void {
    if (
      props.readonly ||
      props.loading ||
      props.loadFailed ||
      result.isGlobalTag
    )
      return;
    source.value = utils.cloneDeep(result);
    move();
  }

  /** 捕获阶段优先消费粘贴点击，不让底层对象移动或Mask绘制接管。 */
  function place(event: PointerEvent): boolean {
    if (!active.value) return false;
    event.preventDefault();
    event.stopPropagation();
    if (event.button !== 0 || event.isPrimary === false) return true;
    move(event);
    if (!preview.value || props.readonly || props.loading || props.loadFailed)
      return true;
    const result = preview.value;
    cancel();
    commit(result);
    return true;
  }

  /** 移出时隐藏轮廓，保留落点状态，重新进入后继续预览。 */
  function leave(): void {
    pointer = undefined;
    preview.value = undefined;
  }

  watch(
    () => [
      props.tool,
      props.frame,
      props.imageUrl,
      props.readonly,
      props.loading,
      props.loadFailed,
    ],
    cancel,
  );
  onMounted(() => window.addEventListener("blur", cancel));
  onBeforeUnmount(() => window.removeEventListener("blur", cancel));
  onBeforeUnmount(cancel);
  return { active, preview, start, cancel, move, place, leave };
}
