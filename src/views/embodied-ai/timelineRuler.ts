export interface RulerTick {
  value: number;
  left: string;
  label: string;
  major: boolean;
}
/** 按像素密度生成秒/帧混合刻度，避免长视频逐帧遍历。 */
export function buildRulerTicks(
  duration: number,
  fps: number,
  width: number,
): RulerTick[] {
  if (!(duration > 0 && fps > 0 && width > 0)) return [];
  const pixelsPerSecond = width / duration;
  const minimumSeconds = 60 / pixelsPerSecond;
  const power = 10 ** Math.floor(Math.log10(Math.max(1, minimumSeconds)));
  const secondStep =
    [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1800, 3600].find(
      (n) => n >= minimumSeconds,
    ) ?? Math.ceil(minimumSeconds / power) * power;
  const result: RulerTick[] = [];
  /** 末端留出文字空间；细刻度不带标签。 */
  function add(value: number, label: string, major: boolean): void {
    if (value > duration) return;
    result.push({
      value,
      left: `${(value / duration) * 100}%`,
      label: width - value * pixelsPerSecond < 32 ? "" : label,
      major,
    });
  }
  for (let second = 0; second <= duration; second += secondStep) {
    const label = `${String(Math.floor(second / 60)).padStart(2, "0")}:${String(second % 60).padStart(2, "0")}`;
    add(second, label, true);
    if (secondStep > 1) {
      // 缩小时按五等分绘制细刻度，计算量与屏幕宽度成正比。
      for (let i = 1; i < 5; i++) add(second + (secondStep * i) / 5, "", false);
      continue;
    }
    const pixelsPerFrame = pixelsPerSecond / fps;
    const minorStep = Math.max(1, Math.ceil(8 / pixelsPerFrame));
    const labelStep = [5, 10, 15, 20, 30, 60].find(
      (n) => n < fps && n * pixelsPerFrame >= 36,
    );
    const frames = new Set<number>();
    for (let frame = minorStep; frame < fps; frame += minorStep)
      frames.add(frame);
    if (labelStep)
      for (let frame = labelStep; frame < fps; frame += labelStep)
        frames.add(frame);
    for (const frame of [...frames].sort((a, b) => a - b)) {
      const labeled =
        labelStep &&
        frame % labelStep === 0 &&
        (fps - frame) * pixelsPerFrame >= 36;
      add(second + frame / fps, labeled ? `${frame}f` : "", false);
    }
  }
  return result;
}
