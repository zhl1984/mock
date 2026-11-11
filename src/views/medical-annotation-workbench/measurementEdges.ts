import type { ImageAnnotationPoint as Point } from "@/views/image-annotation-workbench/types";

/** 128²灰度网格限制交互计算量，使用真实图像梯度而非模型或伪造轮廓。 */
const SIZE = 128;
type Entry = { index: number; cost: number };

/** 二叉最小堆让每个锚点的全图寻路在浏览器内完成，鼠标移动仅回溯。 */
function push(heap: Entry[], entry: Entry): void {
  heap.push(entry);
  let i = heap.length - 1;
  while (i > 0) {
    const parent = (i - 1) >> 1;
    if (heap[parent]!.cost <= entry.cost) break;
    heap[i] = heap[parent]!;
    i = parent;
  }
  heap[i] = entry;
}
/** 弹出最低代价节点，保留队列中其余候选路径。 */
function pop(heap: Entry[]): Entry | undefined {
  const first = heap[0],
    last = heap.pop();
  if (!heap.length || !last) return first;
  let i = 0;
  while (i * 2 + 1 < heap.length) {
    let child = i * 2 + 1;
    if (child + 1 < heap.length && heap[child + 1]!.cost < heap[child]!.cost)
      child++;
    if (heap[child]!.cost >= last.cost) break;
    heap[i] = heap[child]!;
    i = child;
  }
  heap[i] = last;
  return first;
}
/** 智能边缘每个锚点建立一次梯度最短路径树，后续点预览复用同一树。 */
export function createEdgeTracer(image: ImageData) {
  const gray = new Float32Array(SIZE * SIZE),
    gradient = new Float32Array(SIZE * SIZE);
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const index =
        (Math.min(image.height - 1, y * 4 + 2) * image.width +
          Math.min(image.width - 1, x * 4 + 2)) *
        4;
      gray[y * SIZE + x] =
        image.data[index]! * 0.299 +
        image.data[index + 1]! * 0.587 +
        image.data[index + 2]! * 0.114;
    }
  for (let y = 1; y < SIZE - 1; y++)
    for (let x = 1; x < SIZE - 1; x++) {
      const i = y * SIZE + x;
      gradient[i] = Math.hypot(
        gray[i + 1]! - gray[i - 1]!,
        gray[i + SIZE]! - gray[i - SIZE]!,
      );
    }
  let source = -1;
  const previous = new Int32Array(SIZE * SIZE),
    costs = new Float64Array(SIZE * SIZE);
  /** 百分比转网格端点，确保100%的边界不会越界。 */
  function indexOf(p: Point): number {
    return (
      Math.max(0, Math.min(SIZE - 1, Math.round((p.y / 100) * (SIZE - 1)))) *
        SIZE +
      Math.max(0, Math.min(SIZE - 1, Math.round((p.x / 100) * (SIZE - 1))))
    );
  }
  /** 新锚点以梯度高的像素为低代价，避免轮廓直接穿越大片均匀组织。 */
  function anchor(point: Point): void {
    source = indexOf(point);
    costs.fill(Infinity);
    previous.fill(-1);
    costs[source] = 0;
    const heap: Entry[] = [];
    push(heap, { index: source, cost: 0 });
    while (heap.length) {
      const current = pop(heap)!;
      if (current.cost !== costs[current.index]) continue;
      const x = current.index % SIZE,
        y = Math.floor(current.index / SIZE);
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          if (
            (!dx && !dy) ||
            x + dx < 0 ||
            x + dx >= SIZE ||
            y + dy < 0 ||
            y + dy >= SIZE
          )
            continue;
          const next = (y + dy) * SIZE + x + dx;
          const weight =
            (dx && dy ? Math.SQRT2 : 1) * (1 + 12 / (1 + gradient[next]! / 12));
          const cost = current.cost + weight;
          if (cost >= costs[next]!) continue;
          costs[next] = cost;
          previous[next] = current.index;
          push(heap, { index: next, cost });
        }
    }
  }
  /** 回溯到当前鼠标位置；保持精确终点并限制回溯次数以防异常环。 */
  function path(point: Point): Point[] {
    const output: Point[] = [];
    let current = indexOf(point);
    for (
      let step = 0;
      current !== source && current >= 0 && step < SIZE * SIZE;
      step++
    ) {
      output.push({
        x: ((current % SIZE) / (SIZE - 1)) * 100,
        y: (Math.floor(current / SIZE) / (SIZE - 1)) * 100,
      });
      current = previous[current]!;
    }
    output.reverse();
    if (output.length) output[output.length - 1] = point;
    return output;
  }
  return { anchor, path };
}
