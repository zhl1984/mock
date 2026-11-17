import { computed, ref, watch } from "vue";
import type { SkeletonLabelOption } from "@/api/image-annotation-skeleton";
import type {
  AnnotationSkeleton,
  ImageAnnotationPoint,
  ImageAnnotationResult,
  SkeletonDrawingMethod,
} from "./types";

type Box = Pick<ImageAnnotationResult, "x" | "y" | "width" | "height">;
type CreatedSkeleton = Omit<ImageAnnotationResult, "id" | "order">;

/** 仅完整实例进入标注历史；逐点草稿和整体拖拽预览均留在画布。 */
export function useSkeletonDrawing(
  selected: () => SkeletonLabelOption | undefined,
  create: (result: CreatedSkeleton) => void,
) {
  const method = ref<SkeletonDrawingMethod>("point-by-point");
  const points = ref<ImageAnnotationPoint[]>([]);
  const config = computed(() => selected()?.skeleton);
  const nextPoint = computed(() => config.value?.points[points.value.length]);
  const definition = computed<AnnotationSkeleton | undefined>(() => {
    const label = selected();
    if (!label?.skeleton) return;
    return {
      labelId: label.id,
      color: label.color,
      points: label.skeleton.points.map(({ id, name, color }) => ({
        id,
        name,
        color,
      })),
      edges: label.skeleton.edges.map((edge) => ({ ...edge })),
    };
  });

  /** 中途切换模板/方式时丢弃草稿，防止混合两套点序和连接关系。 */
  function reset(): void {
    points.value = [];
  }
  watch([selected, method], reset);

  /** 模板仅定义点序和拓扑，实际坐标始终来自当前图像。 */
  function result(
    positions: ImageAnnotationPoint[],
  ): CreatedSkeleton | undefined {
    const label = selected();
    if (!label || !definition.value || !positions.length) return;
    const xs = positions.map((point) => point.x);
    const ys = positions.map((point) => point.y);
    const x = Math.min(...xs),
      y = Math.min(...ys);
    return {
      label: label.label,
      x,
      y,
      width: Math.min(100 - x, Math.max(0.01, Math.max(...xs) - x)),
      height: Math.min(100 - y, Math.max(0.01, Math.max(...ys) - y)),
      visible: true,
      isAiSuggestion: false,
      shape: "skeleton",
      points: positions.map((point) => ({ ...point })),
      skeleton: definition.value,
    };
  }

  /** 确认模板中的下一点，最后一点落下后只提交一次并开始下一对象。 */
  function append(point: ImageAnnotationPoint): void {
    if (!nextPoint.value) return;
    points.value = [...points.value, point];
    if (points.value.length !== config.value?.points.length) return;
    const completed = result(points.value);
    reset();
    if (completed) create(completed);
  }

  /** 把模板点的最小外接范围映射到拖出的范围，退化轴居中放置。 */
  function fit(box: Box): ImageAnnotationPoint[] {
    const source = config.value?.points ?? [];
    if (!source.length) return [];
    const xs = source.map((point) => point.x),
      ys = source.map((point) => point.y);
    const minX = Math.min(...xs),
      minY = Math.min(...ys);
    const width = Math.max(...xs) - minX,
      height = Math.max(...ys) - minY;
    return source.map((point) => ({
      x: box.x + (width ? (point.x - minX) / width : 0.5) * box.width,
      y: box.y + (height ? (point.y - minY) / height : 0.5) * box.height,
    }));
  }

  /** 整体绘制释放时创建完整模板，不写入空模板或无效草稿。 */
  function completeWhole(box: Box): void {
    const completed = result(fit(box));
    if (completed) create(completed);
  }
  return {
    method,
    points,
    nextPoint,
    definition,
    reset,
    append,
    fit,
    completeWhole,
  };
}
