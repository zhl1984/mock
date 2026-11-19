import type { AnnotationMaskData, ImageAnnotationPoint } from "./types";

/** 工作栅格保留图片比例，限制大图的绘制和颜色连通搜索成本。 */
export function maskDimensions(width: number, height: number) {
  const scale = Math.min(1, 1600 / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/** 序列化数据必须有有效尺寸、有序且不越界的非空游程。 */
export function isMaskData(value: unknown): value is AnnotationMaskData {
  if (!value || typeof value !== "object") return false;
  const mask = value as Partial<AnnotationMaskData>;
  if (
    !Number.isInteger(mask.width) ||
    !Number.isInteger(mask.height) ||
    !mask.width ||
    !mask.height ||
    mask.width < 1 ||
    mask.height < 1 ||
    mask.width > 1600 ||
    mask.height > 1600 ||
    !Array.isArray(mask.runs) ||
    mask.runs.length % 2 !== 0
  )
    return false;
  let end = 0;
  for (let i = 0; i < mask.runs.length; i += 2) {
    const start = mask.runs[i];
    const count = mask.runs[i + 1];
    if (
      !Number.isInteger(start) ||
      !Number.isInteger(count) ||
      start < end ||
      count <= 0 ||
      start + count > mask.width * mask.height
    )
      return false;
    end = start + count;
  }
  return true;
}

/** 游程恢复为独立缓冲区，所有编辑只修改草稿，避免污染撤销快照。 */
export function decodeMask(mask: AnnotationMaskData): Uint8Array {
  const pixels = new Uint8Array(mask.width * mask.height);
  for (let i = 0; i < mask.runs.length; i += 2)
    pixels.fill(1, mask.runs[i], mask.runs[i] + mask.runs[i + 1]);
  return pixels;
}

/** 将一笔完成的像素压缩为纯 JSON，可沿用工作台现有的保存机制。 */
export function encodeMask(
  pixels: Uint8Array,
  width: number,
  height: number,
): AnnotationMaskData {
  const runs: number[] = [];
  for (let i = 0; i < pixels.length; i++) {
    if (!pixels[i]) continue;
    const start = i;
    while (i < pixels.length && pixels[i]) i++;
    runs.push(start, i - start);
  }
  return { width, height, runs };
}

/** 二分命中真实像素，空洞和包围框留白不拦截其他对象。 */
export function maskContains(
  mask: AnnotationMaskData,
  point: ImageAnnotationPoint,
): boolean {
  if (point.x < 0 || point.y < 0 || point.x >= 100 || point.y >= 100)
    return false;
  const index =
    Math.floor((point.y * mask.height) / 100) * mask.width +
    Math.floor((point.x * mask.width) / 100);
  let left = 0;
  let right = mask.runs.length / 2 - 1;
  while (left <= right) {
    const middle = (left + right) >>> 1;
    const start = mask.runs[middle * 2];
    if (index < start) right = middle - 1;
    else if (index >= start + mask.runs[middle * 2 + 1]) left = middle + 1;
    else return true;
  }
  return false;
}

/** 从像素求准确百分比边界，擦空后返回空值由页面执行当前帧删除。 */
export function maskBounds(mask: AnnotationMaskData) {
  if (!mask.runs.length) return undefined;
  let x0 = mask.width;
  let y0 = mask.height;
  let x1 = 0;
  let y1 = 0;
  for (let i = 0; i < mask.runs.length; i += 2) {
    const start = mask.runs[i];
    const end = start + mask.runs[i + 1] - 1;
    const firstRow = Math.floor(start / mask.width);
    const lastRow = Math.floor(end / mask.width);
    x0 = Math.min(x0, firstRow === lastRow ? start % mask.width : 0);
    x1 = Math.max(x1, firstRow === lastRow ? end % mask.width : mask.width - 1);
    y0 = Math.min(y0, firstRow);
    y1 = Math.max(y1, lastRow);
  }
  return {
    x: (x0 / mask.width) * 100,
    y: (y0 / mask.height) * 100,
    width: ((x1 - x0 + 1) / mask.width) * 100,
    height: ((y1 - y0 + 1) / mask.height) * 100,
  };
}

/** 后画覆盖移除旧对象相交像素；返回原引用表示没有变化，兼容不同工作栅格。 */
export function subtractMask(
  base: AnnotationMaskData,
  cover: AnnotationMaskData,
): AnnotationMaskData {
  const a = maskBounds(base);
  const b = maskBounds(cover);
  // 大部分对象互不接触，不需要分配整张图的像素缓冲区。
  if (
    !a ||
    !b ||
    a.x + a.width <= b.x ||
    b.x + b.width <= a.x ||
    a.y + a.height <= b.y ||
    b.y + b.height <= a.y
  )
    return base;
  const pixels = decodeMask(base);
  const coverage = decodeMask(cover);
  let changed = false;
  for (let run = 0; run < base.runs.length; run += 2) {
    const end = base.runs[run] + base.runs[run + 1];
    for (let i = base.runs[run]; i < end; i++) {
      const x = i % base.width;
      const y = Math.floor(i / base.width);
      const x0 = Math.floor((x * cover.width) / base.width);
      const y0 = Math.floor((y * cover.height) / base.height);
      const x1 = Math.ceil(((x + 1) * cover.width) / base.width);
      const y1 = Math.ceil(((y + 1) * cover.height) / base.height);
      // 任一面积相交的像素都属于新对象，避免不同分辨率缓存留下半像素重叠。
      for (let cy = y0; cy < y1 && pixels[i]; cy++) {
        for (let cx = x0; cx < x1; cx++) {
          if (!coverage[cy * cover.width + cx]) continue;
          pixels[i] = 0;
          changed = true;
          break;
        }
      }
    }
  }
  return changed ? encodeMask(pixels, base.width, base.height) : base;
}

/** 沿指针轨迹插值椭圆印章；半径按屏幕宽高分别换算，缩放时仍是圆形笔刷。 */
export function paintMask(
  pixels: Uint8Array,
  width: number,
  height: number,
  from: ImageAnnotationPoint,
  to: ImageAnnotationPoint,
  radiusX: number,
  radiusY: number,
  erase: boolean,
): void {
  const distance = Math.hypot(
    (to.x - from.x) / radiusX,
    (to.y - from.y) / radiusY,
  );
  const steps = Math.max(1, Math.ceil(distance * 2));
  for (let step = 0; step <= steps; step++) {
    const cx = from.x + ((to.x - from.x) * step) / steps;
    const cy = from.y + ((to.y - from.y) * step) / steps;
    // 仅写入图像内像素，边缘笔刷自然裁切，不产生画布外几何。
    for (
      let y = Math.max(0, Math.floor(cy - radiusY));
      y <= Math.min(height - 1, Math.ceil(cy + radiusY));
      y++
    ) {
      for (
        let x = Math.max(0, Math.floor(cx - radiusX));
        x <= Math.min(width - 1, Math.ceil(cx + radiusX));
        x++
      ) {
        if (
          ((x + 0.5 - cx) / radiusX) ** 2 + ((y + 0.5 - cy) / radiusY) ** 2 <=
          1
        )
          pixels[y * width + x] = erase ? 0 : 1;
      }
    }
    // 低缩放及1px笔刷至少覆盖种子所在像素，避免圆心落在像素交点时完全画不出。
    const centerX = Math.floor(cx);
    const centerY = Math.floor(cy);
    if (centerX >= 0 && centerY >= 0 && centerX < width && centerY < height)
      pixels[centerY * width + centerX] = erase ? 0 : 1;
  }
}

/** 魔棒按种子颜色做四邻域搜索，不跨越不相连的同色区域。 */
export function floodMask(
  pixels: Uint8Array,
  width: number,
  height: number,
  image: Uint8ClampedArray,
  seed: ImageAnnotationPoint,
  tolerance: number,
): void {
  const startX = Math.max(0, Math.min(width - 1, Math.floor(seed.x)));
  const startY = Math.max(0, Math.min(height - 1, Math.floor(seed.y)));
  const start = startY * width + startX;
  const color = image.slice(start * 4, start * 4 + 3);
  const visited = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  queue[0] = start;
  visited[start] = 1;
  let head = 0;
  let tail = 1;
  while (head < tail) {
    const index = queue[head++];
    const offset = index * 4;
    // 以种子为固定参照，避免渐变颜色逐步漂移造成全图误选。
    if (
      [0, 1, 2].some(
        (channel) =>
          Math.abs(image[offset + channel] - color[channel]) > tolerance,
      )
    )
      continue;
    pixels[index] = 1;
    const x = index % width;
    const neighbors = [index - width, index + width];
    if (x > 0) neighbors.push(index - 1);
    if (x < width - 1) neighbors.push(index + 1);
    for (const neighbor of neighbors) {
      if (neighbor < 0 || neighbor >= pixels.length || visited[neighbor])
        continue;
      visited[neighbor] = 1;
      queue[tail++] = neighbor;
    }
  }
}
