/** 最后一帧从零计数；不足一帧的有效片段仍显示第零帧。 */
export function lastFrameIndex(durationMs: number, fps: number): number {
  return Math.max(0, Math.ceil((durationMs * fps) / 1000) - 1);
}

/** 最近源帧用于显示与显式选择；末端不可产生不存在的下一帧。 */
export function frameIndex(
  ms: number,
  durationMs: number,
  fps: number,
): number {
  return Math.max(
    0,
    Math.min(lastFrameIndex(durationMs, fps), Math.round((ms * fps) / 1000)),
  );
}

/** 返回帧起始毫秒，保留小数精度，避免逐帧累积漂移。 */
export function frameTime(frame: number, fps: number): number {
  return (frame * 1000) / fps;
}

/**
 * 从任意毫秒向指定方向寻找相邻源帧；direction 正数前进，负数后退。
 * 浮点容差保护整帧边界；首尾保留原位，避免“下一帧”反而倒退。
 */
export function stepFrameTime(
  ms: number,
  direction: number,
  durationMs: number,
  fps: number,
): number {
  const current = Math.max(0, Math.min(durationMs, ms));
  const position = (current * fps) / 1000;
  const index =
    direction > 0
      ? Math.floor(position + 1e-7) + 1
      : Math.ceil(position - 1e-7) - 1;
  const next = frameTime(
    Math.max(0, Math.min(lastFrameIndex(durationMs, fps), index)),
    fps,
  );
  // 标注终点可能在最后一帧之后，此时前进一步也不能回跳。
  return direction > 0 ? Math.max(current, next) : Math.min(current, next);
}
