export interface DisplayGeometry {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Video、Canvas 和框共用原图矩形；填充只改变裁切，不改变归一化框。
 * sourceWidth/sourceHeight 应为已处理轨道旋转后的显示图像尺寸。
 * 全屏只需重算容器尺寸，不能把现有框从旧屏幕像素反推保存。
 */
export function displayGeometry(
  containerWidth: number,
  containerHeight: number,
  sourceWidth: number,
  sourceHeight: number,
  mode: "contain" | "cover",
): DisplayGeometry {
  if (
    ![containerWidth, containerHeight, sourceWidth, sourceHeight].every(
      (value) => Number.isFinite(value) && value > 0,
    )
  )
    throw new Error("Invalid display dimensions");
  const ratios = [containerWidth / sourceWidth, containerHeight / sourceHeight];
  const scale = mode === "contain" ? Math.min(...ratios) : Math.max(...ratios);
  const width = sourceWidth * scale;
  const height = sourceHeight * scale;
  return {
    width,
    height,
    left: (containerWidth - width) / 2,
    top: (containerHeight - height) / 2,
  };
}

/**
 * 黑边起笔拒绝；已开始拖动时可选择钳制边界，保证框不越界。
 * x/y 相对容器左上角，调用层先减去 DOM rect 的视口偏移。
 */
export function sourcePoint(
  geometry: DisplayGeometry,
  x: number,
  y: number,
  clamp = false,
): [number, number] | null {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  const nx = (x - geometry.left) / geometry.width;
  const ny = (y - geometry.top) / geometry.height;
  if (!clamp && (nx < 0 || ny < 0 || nx > 1 || ny > 1)) return null;
  return [Math.max(0, Math.min(1, nx)), Math.max(0, Math.min(1, ny))];
}
