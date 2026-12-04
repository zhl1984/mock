import type {
  AnnotationLineRange,
  ImageAnnotationPoint,
  ImageAnnotationResult,
} from "./types";

/** 计算折线各控制点的累计弧长，比例用于统一百分比坐标的横纵尺度。 */
function pathDistances(
  points: ImageAnnotationPoint[],
  aspect: number,
): number[] {
  let length = 0;
  return points.map((point, index) => {
    const previous = points[index - 1];
    if (previous)
      length += Math.hypot(
        (point.x - previous.x) * aspect,
        point.y - previous.y,
      );
    return length;
  });
}

/** 取鼠标在各段上的最近投影，并记下它在整条基线中的位置。 */
export function projectLineCut(
  points: ImageAnnotationPoint[],
  cursor: ImageAnnotationPoint,
  aspect: number,
) {
  const distances = pathDistances(points, aspect);
  const length = distances.at(-1) ?? 0;
  if (!length) return;
  let nearest:
    | { point: ImageAnnotationPoint; position: number; distance: number }
    | undefined;
  for (let index = 1; index < points.length; index++) {
    const start = points[index - 1]!;
    const end = points[index]!;
    const dx = (end.x - start.x) * aspect;
    const dy = end.y - start.y;
    const squaredLength = dx * dx + dy * dy;
    if (!squaredLength) continue;
    const x = (cursor.x - start.x) * aspect;
    const y = cursor.y - start.y;
    const fraction = Math.max(
      0,
      Math.min(1, (dx * x + dy * y) / squaredLength),
    );
    const distance = Math.hypot(x - dx * fraction, y - dy * fraction);
    if (!nearest || distance < nearest.distance) {
      nearest = {
        point: {
          x: start.x + (dx * fraction) / aspect,
          y: start.y + dy * fraction,
        },
        position:
          (distances[index - 1]! + Math.sqrt(squaredLength) * fraction) /
          length,
        distance,
      };
    }
  }
  return nearest;
}

/** 截取两端之间的路径并保留中间控制点，结果沿用基线方向。 */
export function sliceLineRange(
  points: ImageAnnotationPoint[],
  aspect: number,
  range?: AnnotationLineRange,
): ImageAnnotationPoint[] {
  if (!range) return points;
  const distances = pathDistances(points, aspect);
  const length = distances.at(-1) ?? 0;
  if (!length) return [];
  const interpolate = (target: number) => {
    const index = distances.findIndex((distance) => distance >= target);
    if (index <= 0) return points[index < 0 ? points.length - 1 : 0]!;
    const a = points[index - 1]!;
    const b = points[index]!;
    const ratio =
      (target - distances[index - 1]!) /
      (distances[index]! - distances[index - 1]!);
    return { x: a.x + (b.x - a.x) * ratio, y: a.y + (b.y - a.y) * ratio };
  };
  const start = range[0] * length;
  const end = range[1] * length;
  return [
    interpolate(start),
    ...points.filter(
      (_, index) => distances[index]! > start && distances[index]! < end,
    ),
    interpolate(end),
  ];
}

/** 旧样本中的中心线也保持只读几何，即使没有记录基线。 */
export function isCenterLine(result: ImageAnnotationResult): boolean {
  return (
    result.shape === "line" &&
    (result.centerLineSource !== undefined ||
      result.singleCenterLineSource !== undefined ||
      result.label === "中心线")
  );
}

/** 使用相同的基线范围计算拖动预览和保存后的中心线。 */
export function resizeCenterLine(
  result: ImageAnnotationResult,
  ranges: AnnotationLineRange[],
  results: ImageAnnotationResult[],
): ImageAnnotationResult | undefined {
  if (
    ranges.some(
      ([start, end]) =>
        !Number.isFinite(start) ||
        !Number.isFinite(end) ||
        start < 0 ||
        end > 1 ||
        start >= end,
    )
  )
    return;

  const single = result.singleCenterLineSource;
  const bilateral = result.centerLineSource;
  const [first, second] = ranges;
  const pointsFor = (id: string) =>
    results.find((item) => item.id === id)?.points;
  if (single && first && ranges.length === 1) {
    const baseline = pointsFor(single.boundaryId);
    if (!baseline) return;
    const source = { ...single, range: first };
    const points = createSingleCenterLine(baseline, source);
    if (points.length >= 2)
      return {
        ...result,
        ...pointBounds(points, 3),
        points,
        singleCenterLineSource: source,
      };
  }
  if (bilateral && first && second && ranges.length === 2) {
    const left = pointsFor(bilateral.boundaryIds[0]);
    const right = pointsFor(bilateral.boundaryIds[1]);
    if (!left || !right) return;
    const source = {
      ...bilateral,
      ranges: [first, second] as [AnnotationLineRange, AnnotationLineRange],
    };
    const points = createCenterLine(
      left,
      right,
      source.imageAspectRatio,
      source.ranges,
    );
    if (points.length >= 2)
      return {
        ...result,
        ...pointBounds(points, 3),
        points,
        centerLineSource: source,
      };
  }
}

/** 在原图像素坐标中沿有向基线偏移，外角用圆弧连接，内角取偏移边交点。 */
export function createSingleCenterLine(
  points: ImageAnnotationPoint[],
  source: NonNullable<ImageAnnotationResult["singleCenterLineSource"]>,
): ImageAnnotationPoint[] {
  const scaleX = source.imageWidth / 100;
  const scaleY = source.imageHeight / 100;
  const distance = source.side === "left" ? source.distance : -source.distance;
  const pixels = sliceLineRange(points, scaleX / scaleY, source.range).map(
    ({ x, y }) => ({ x: x * scaleX, y: y * scaleY }),
  );
  const segments = pixels.slice(1).flatMap((end, index) => {
    const start = pixels[index]!;
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    return dx || dy ? [{ start, end, angle: Math.atan2(dy, dx) }] : [];
  });
  const first = segments[0];
  const last = segments.at(-1);
  if (!first || !last) return [];
  const offset = (
    point: ImageAnnotationPoint,
    angle: number,
    radius = distance,
  ) => ({
    x: (point.x + Math.sin(angle) * radius) / scaleX,
    y: (point.y - Math.cos(angle) * radius) / scaleY,
  });
  const result = [offset(first.start, first.angle)];
  for (const [index, next] of segments.slice(1).entries()) {
    const previous = segments[index]!;
    const delta = next.angle - previous.angle;
    const turn = Math.atan2(Math.sin(delta), Math.cos(delta));
    const half = turn / 2;
    // 限制极尖内角的交点距离，避免偏移线产生长尖刺。
    if (turn * distance <= 0 && Math.cos(half) >= 0.25) {
      result.push(
        offset(next.start, previous.angle + half, distance / Math.cos(half)),
      );
      continue;
    }
    const steps = Math.ceil(Math.abs(turn) / (Math.PI / 36));
    for (let step = 0; step <= steps; step++) {
      result.push(offset(next.start, previous.angle + (turn * step) / steps));
    }
  }
  result.push(offset(last.end, last.angle));
  return result;
}

/** 派生线的几何由来源线决定。 */
export function hasDerivedGeometry(result: ImageAnnotationResult): boolean {
  return isCenterLine(result) || result.guideLineSource !== undefined;
}

/** 从入口末端到出口起点构造三次贝塞尔曲线，使两端切线与中心线同向。 */
export function createGuideLine(
  first: ImageAnnotationPoint[],
  second: ImageAnnotationPoint[],
  aspect: number,
  handleScales: [number, number] = [1, 1],
): ImageAnnotationPoint[] {
  const start = first.at(-1);
  const end = second[0];
  if (!start || !end) return [];
  const before = [...first]
    .reverse()
    .find(({ x, y }) => x !== start.x || y !== start.y);
  const after = second.find(({ x, y }) => x !== end.x || y !== end.y);
  const length = Math.hypot((end.x - start.x) * aspect, end.y - start.y);
  if (!before || !after || length < 1e-8) return [];
  const handle = length / 3;
  const outgoing = { x: start.x - before.x, y: start.y - before.y };
  const incoming = { x: after.x - end.x, y: after.y - end.y };
  const a =
    (handle * handleScales[0]) / Math.hypot(outgoing.x * aspect, outgoing.y);
  const b =
    (handle * handleScales[1]) / Math.hypot(incoming.x * aspect, incoming.y);
  return [
    start,
    { x: start.x + a * outgoing.x, y: start.y + a * outgoing.y },
    { x: end.x - b * incoming.x, y: end.y - b * incoming.y },
    end,
  ];
}

/** 折线的包围框沿用画布创建图形时的最小范围。 */
export function pointBounds(points: ImageAnnotationPoint[], minimum: number) {
  const xs = points.map(({ x }) => x);
  const ys = points.map(({ y }) => y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return {
    x,
    y,
    width: Math.min(100 - x, Math.max(minimum, Math.max(...xs) - x)),
    height: Math.min(100 - y, Math.max(minimum, Math.max(...ys) - y)),
  };
}

/** 按底图宽高比计算距离，使斜边与水平、竖直边在同一尺度上配对。 */
export function createCenterLine(
  first: ImageAnnotationPoint[],
  second: ImageAnnotationPoint[],
  imageAspectRatio: number,
  ranges?: [AnnotationLineRange, AnnotationLineRange],
): ImageAnnotationPoint[] {
  first = sliceLineRange(first, imageAspectRatio, ranges?.[0]);
  second = sliceLineRange(second, imageAspectRatio, ranges?.[1]);
  const distance = (a: ImageAnnotationPoint, b: ImageAnnotationPoint) =>
    Math.hypot((a.x - b.x) * imageAspectRatio, a.y - b.y);
  const start = first[0];
  const end = first.at(-1);
  const otherStart = second[0];
  const otherEnd = second.at(-1);
  if (!start || !end || !otherStart || !otherEnd) return [];

  // 保留第一条边界的方向，通过两端距离决定第二条是否需要反转。
  const aligned =
    distance(start, otherEnd) + distance(end, otherStart) <
    distance(start, otherStart) + distance(end, otherEnd)
      ? [...second].reverse()
      : second;
  const measure = (points: ImageAnnotationPoint[]) => {
    let length = 0;
    const vertices = [{ point: points[0]!, distance: 0 }];
    for (const point of points.slice(1)) {
      const step = distance(vertices.at(-1)!.point, point);
      if (step === 0) continue;
      length += step;
      vertices.push({ point, distance: length });
    }
    return vertices.map(({ point, distance }) => ({
      point,
      progress: length ? distance / length : 0,
    }));
  };
  const left = measure(first);
  const right = measure(aligned);
  if (left.length < 2 || right.length < 2) return [];

  // 在两侧所有拐点处采样，避免控制点密度不同导致折线转角被跳过。
  const progress = [
    ...new Set([...left, ...right].map((vertex) => vertex.progress)),
  ].sort((a, b) => a - b);
  const sample = (vertices: typeof left) => {
    let index = 1;
    return (position: number): ImageAnnotationPoint => {
      while (vertices[index]!.progress < position) index++;
      const a = vertices[index - 1]!;
      const b = vertices[index]!;
      const ratio = (position - a.progress) / (b.progress - a.progress);
      return {
        x: a.point.x + (b.point.x - a.point.x) * ratio,
        y: a.point.y + (b.point.y - a.point.y) * ratio,
      };
    };
  };
  const sampleLeft = sample(left);
  const sampleRight = sample(right);
  const center: ImageAnnotationPoint[] = [];
  for (const position of progress) {
    const a = sampleLeft(position);
    const b = sampleRight(position);
    const point = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const previous = center.at(-1);
    if (!previous || distance(previous, point) > 1e-8) center.push(point);
  }
  return center;
}
