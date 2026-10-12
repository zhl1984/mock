import type { Circle } from "./model";

/** 按样本身份插值圆半径；新增从零生长、移除收缩，不改变业务快照。 */
export function interpolateCoverage(
  previous: Circle[],
  next: Circle[],
  progress: number,
): Circle[] {
  const t = Math.max(0, Math.min(1, progress));
  const before = new Map(previous.map((circle) => [circle.sampleId, circle]));
  const after = new Map(next.map((circle) => [circle.sampleId, circle]));
  return [...new Set([...before.keys(), ...after.keys()])].flatMap((id) => {
    const old = before.get(id);
    const current = after.get(id);
    const radius2D =
      (old?.radius2D ?? 0) * (1 - t) + (current?.radius2D ?? 0) * t;
    // 零半径圆不参加并集，避免退化边界。
    return radius2D > 0 ? [{ ...(current ?? old!), radius2D }] : [];
  });
}
