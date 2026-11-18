import { computed, ref, type Ref } from "vue";
import {
  decodeMask,
  encodeMask,
  floodMask,
  maskBounds,
  maskContains,
  maskDimensions,
  paintMask,
  subtractMask,
} from "./mask";
import type {
  AnnotationMaskData,
  ImageAnnotationGeometry,
  ImageAnnotationPoint,
  ImageAnnotationResult,
  ImageAnnotationTool,
  MaskTool,
} from "./types";

interface MaskCanvasProps {
  tool: ImageAnnotationTool | null;
  selectedResultId?: string;
  readonly?: boolean;
  loading?: boolean;
  loadFailed?: boolean;
  imageWidth?: number;
  imageHeight?: number;
}
interface MaskEvents {
  canSelect?: (id: string) => boolean;
  select: (id: string) => void;
  create: (result: Omit<ImageAnnotationResult, "id" | "order">) => void;
  update: (id: string, geometry: ImageAnnotationGeometry) => void;
  remove: (id: string) => void;
  error: () => void;
}

/** Mask 像素手势与矩形编辑分离，草稿仅在指针释放时提交一次。 */
export function useMaskEditing(
  props: MaskCanvasProps,
  viewport: Ref<HTMLElement | undefined>,
  orderedResults: Ref<ImageAnnotationResult[]>,
  label: Ref<string>,
  events: MaskEvents,
) {
  const subtool = ref<MaskTool>("brush");
  const brushSize = ref(12);
  const tolerance = ref(24);
  const draft = ref<AnnotationMaskData>();
  const editingId = ref<string>();
  const editingLabel = ref<string>();
  const active = ref(false);
  let gesture:
    | {
        id?: string;
        width: number;
        height: number;
        pixels: Uint8Array;
        original: Uint8Array;
        previous: ImageAnnotationPoint;
        pointerId: number;
        target: HTMLElement;
      }
    | undefined;
  const results = computed(() => {
    const masks = orderedResults.value.filter(
      (result) =>
        result.visible &&
        !result.isGlobalTag &&
        result.shape === "mask" &&
        result.mask,
    );
    // 当前对象最后绘制，选择变化不会修改创建或列表顺序。
    return [
      ...masks.filter((result) => result.id !== props.selectedResultId),
      ...masks.filter((result) => result.id === props.selectedResultId),
    ];
  });
  // 覆盖在预览阶段同样执行，擦掉旧对象后不会在拖动时透出旧颜色。
  const previewResults = computed(() =>
    results.value.flatMap((result) => {
      if (
        !draft.value ||
        result.id === editingId.value ||
        subtool.value === "eraser"
      )
        return result.id === editingId.value ? [] : [result];
      const mask = subtractMask(result.mask!, draft.value);
      const box = maskBounds(mask);
      return box ? [{ ...result, ...box, mask }] : [];
    }),
  );

  /** 坐标允许拖到图像外，像素写入时裁切，避免沿边界产生额外笔迹。 */
  function position(
    event: PointerEvent,
    width: number,
    height: number,
  ): ImageAnnotationPoint {
    const bounds = viewport.value!.getBoundingClientRect();
    return {
      x: ((event.clientX - bounds.left) / bounds.width) * width,
      y: ((event.clientY - bounds.top) / bounds.height) * height,
    };
  }

  /** 每次笔迹更新预览；屏幕直径换算到当前图像工作栅格。 */
  function paint(point: ImageAnnotationPoint): void {
    if (!gesture) return;
    const bounds = viewport.value!.getBoundingClientRect();
    paintMask(
      gesture.pixels,
      gesture.width,
      gesture.height,
      gesture.previous,
      point,
      Math.max(0.5, (brushSize.value / 2 / bounds.width) * gesture.width),
      Math.max(0.5, (brushSize.value / 2 / bounds.height) * gesture.height),
      subtool.value === "eraser",
    );
    gesture.previous = point;
    draft.value = encodeMask(gesture.pixels, gesture.width, gesture.height);
  }

  /** 种子颜色来自原图，不含滤镜和其他标注，跨域/未加载失败必须显式反馈。 */
  function wand(point: ImageAnnotationPoint): void {
    if (!gesture) return;
    try {
      const image = viewport.value?.querySelector("img");
      if (!image?.complete || !image.naturalWidth)
        throw new Error("Image not ready");
      const canvas = document.createElement("canvas");
      canvas.width = gesture.width;
      canvas.height = gesture.height;
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) throw new Error("Canvas unavailable");
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      floodMask(
        gesture.pixels,
        canvas.width,
        canvas.height,
        context.getImageData(0, 0, canvas.width, canvas.height).data,
        point,
        tolerance.value,
      );
      draft.value = encodeMask(gesture.pixels, gesture.width, gesture.height);
    } catch {
      cancel();
      events.error();
    }
  }

  /** 同类型已有选中对象时继续覆盖绘制；选择工具及其他类型的首次命中只选中。 */
  function start(event: PointerEvent): boolean {
    // 一笔未结束时不接受第二个指针，避免替换捕获后丢失原草稿。
    if (gesture) {
      event.preventDefault();
      event.stopPropagation();
      return true;
    }
    if (
      event.button !== 0 ||
      event.isPrimary === false ||
      props.loading ||
      props.loadFailed
    )
      return false;
    const bounds = viewport.value?.getBoundingClientRect();
    if (!bounds?.width || !bounds.height) return false;
    const point = position(event, 100, 100);
    if (point.x < 0 || point.x >= 100 || point.y < 0 || point.y >= 100)
      return false;
    const hit = [...results.value]
      .reverse()
      // 视图隔离只限制像素命中，完整Mask集合仍参与后画覆盖。
      .find(
        (result) =>
          events.canSelect?.(result.id) !== false &&
          maskContains(result.mask!, point),
      );
    const maskMode = props.tool === "mask" && !props.readonly;
    // 其他绘制工具仍可以在 Mask 上绘制；选择及审核模式使用像素选择。
    if (!maskMode && props.tool !== "move" && !props.readonly) return false;
    if (!maskMode && !hit) return false;
    event.preventDefault();
    event.stopPropagation();
    viewport.value
      ?.closest<HTMLElement>(".annotation-canvas")
      ?.focus({ preventScroll: true });
    if (hit && !maskMode) {
      events.select(hit.id);
      return true;
    }
    const selected = results.value.find(
      (result) =>
        result.id === props.selectedResultId && result.label === label.value,
    );
    // 同类型目标由选中A继续操作；其余首次点击仍只选择，不把B误当成新笔迹。
    if (
      hit &&
      hit.id !== selected?.id &&
      (!selected || hit.label !== selected.label)
    ) {
      label.value = hit.label;
      events.select(hit.id);
      return true;
    }
    if (!maskMode) return true;
    if (!selected && subtool.value === "eraser") return true;
    const dimensions =
      selected?.mask ??
      maskDimensions(props.imageWidth ?? 2560, props.imageHeight ?? 1440);
    const pixels = selected?.mask
      ? decodeMask(selected.mask)
      : new Uint8Array(dimensions.width * dimensions.height);
    const target = event.currentTarget as HTMLElement;
    gesture = {
      id: selected?.id,
      width: dimensions.width,
      height: dimensions.height,
      pixels,
      original: pixels.slice(),
      previous: position(event, dimensions.width, dimensions.height),
      pointerId: event.pointerId,
      target,
    };
    editingId.value = selected?.id;
    active.value = true;
    editingLabel.value = selected?.label ?? label.value;
    target.setPointerCapture?.(event.pointerId);
    if (subtool.value === "wand") wand(gesture.previous);
    else paint(gesture.previous);
    return true;
  }

  /** 仅当前捕获指针能更新草稿，魔棒一击只搜索一次。 */
  function move(event: PointerEvent): boolean {
    if (!gesture) return false;
    if (event.pointerId !== gesture.pointerId) return true;
    if (event.pointerId === gesture.pointerId && subtool.value !== "wand")
      paint(position(event, gesture.width, gesture.height));
    return true;
  }

  /** 释放后先清除捕获状态，再提交；空白橡皮擦不会创建撤销记录。 */
  function finish(event: PointerEvent): boolean {
    if (!gesture) return false;
    if (event.pointerId !== gesture.pointerId) return true;
    move(event);
    const current = gesture;
    const mask = encodeMask(current.pixels, current.width, current.height);
    const changed = current.pixels.some(
      (pixel, index) => pixel !== current.original[index],
    );
    const selectedLabel = editingLabel.value ?? label.value;
    cancel();
    if (!changed) return true;
    const box = maskBounds(mask);
    if (current.id) {
      if (box) events.update(current.id, { ...box, mask });
      else events.remove(current.id);
    } else if (box)
      events.create({
        ...box,
        mask,
        label: selectedLabel,
        shape: "mask",
        visible: true,
        isAiSuggestion: false,
      });
    return true;
  }

  /** 中断不会写入对象或历史；先解除状态避免 lostpointercapture 重入。 */
  function cancel(): void {
    const previous = gesture;
    gesture = undefined;
    active.value = false;
    draft.value = undefined;
    editingId.value = undefined;
    editingLabel.value = undefined;
    if (previous?.target.hasPointerCapture?.(previous.pointerId))
      previous.target.releasePointerCapture(previous.pointerId);
  }
  return {
    subtool,
    active,
    brushSize,
    tolerance,
    draft,
    editingId,
    editingLabel,
    results,
    previewResults,
    start,
    move,
    finish,
    cancel,
  };
}
