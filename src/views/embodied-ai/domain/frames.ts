import type { FrameTable } from "./model";

/**
 * 原轨道 ticks 必须能无损表示；禁止 NaN、溢出及平均帧率伪造索引。
 * 适配器应先处理 edit list 和起点偏移；本层拒绝无法解释的空隙/重叠。
 * 验证该表只证明数据自洽，不证明它来自真实解码画面。
 */
export function validateFrameTable(table: FrameTable): void {
  if (
    !Number.isSafeInteger(table.timescale) ||
    table.timescale <= 0 ||
    !table.frames.length
  )
    throw new Error("Invalid frame timebase");
  let previousEnd = 0;
  for (const [index, frame] of table.frames.entries()) {
    const end = frame.ptsTicks + frame.durationTicks;
    if (
      !Number.isSafeInteger(frame.ptsTicks) ||
      !Number.isSafeInteger(frame.durationTicks) ||
      frame.durationTicks <= 0 ||
      !Number.isSafeInteger(end) ||
      frame.ptsTicks !== previousEnd
    )
      throw new Error(`Invalid frame presentation interval: ${index}`);
    previousEnd = end;
  }
}

/** 半开区间的结束端允许 frameCount，返回末帧结束 ticks。 */
export function boundaryTicks(table: FrameTable, boundary: number): number {
  if (
    !Number.isSafeInteger(boundary) ||
    boundary < 0 ||
    boundary > table.frames.length
  )
    throw new Error("Invalid frame boundary");
  const frame = table.frames[boundary];
  if (frame) return frame.ptsTicks;
  const last = table.frames.at(-1);
  if (!last) throw new Error("Empty frame table");
  return last.ptsTicks + last.durationTicks;
}

/** 帧区间至少含一帧，I/O 同帧由调用方转换为 [i,i+1)。 */
export function validFrameRange(
  table: FrameTable,
  start: number,
  end: number,
): boolean {
  return (
    Number.isSafeInteger(start) &&
    Number.isSafeInteger(end) &&
    start >= 0 &&
    start < end &&
    end <= table.frames.length
  );
}

/**
 * 二分查找给定呈现时间所属帧；末尾时间钳制到真实末帧。
 * 结果仅用于发起寻帧；标注命令还必须等待解码器确认画面已显示。
 */
export function frameAtSeconds(table: FrameTable, seconds: number): number {
  if (!Number.isFinite(seconds) || !table.frames.length)
    throw new Error("Invalid media time");
  const ticks = seconds * table.timescale;
  let low = 0;
  let high = table.frames.length - 1;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (table.frames[mid]!.ptsTicks <= ticks) low = mid;
    else high = mid - 1;
  }
  return low;
}

/** VFR 跨格式比较采用边界相邻最小间隔的一半，不吞掉真实一帧。 */
export function halfFrameTolerance(
  table: FrameTable,
  ...boundaries: number[]
): number {
  const durations = boundaries.flatMap((index) =>
    [table.frames[index - 1], table.frames[index]].flatMap((frame) =>
      frame ? [frame.durationTicks] : [],
    ),
  );
  if (!durations.length) throw new Error("Invalid tolerance boundary");
  return Math.min(...durations) / table.timescale / 2;
}

/**
 * 原生呈现回调以微秒舍入；如 24fps 的第二帧 0.083333 不能下取到第一帧。
 * 仅用于已解码画面的 mediaTime，选相邻真实 PTS 中最近项，不生成固定帧率。
 * 精确编辑仍须重新解码并确认 Canvas，而非把回调单独当作任意寻帧实现。
 */
export function frameAtPresentedTime(
  table: FrameTable,
  seconds: number,
): number {
  const lower = frameAtSeconds(table, seconds);
  const next = table.frames[lower + 1];
  if (!next) return lower;
  const ticks = seconds * table.timescale;
  return Math.abs(next.ptsTicks - ticks) <
    Math.abs(table.frames[lower]!.ptsTicks - ticks)
    ? lower + 1
    : lower;
}
