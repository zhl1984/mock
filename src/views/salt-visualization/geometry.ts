import type { Circle } from "./model";
export interface Arc {
  circle: Circle;
  start: number;
  end: number;
}
const tau = Math.PI * 2;
/** 圆域并集的暴露圆弧，保留分离分量与内部孔洞，不用凸包近似。 */
export function unionArcs(circles: Circle[]): Arc[] {
  const arcs: Arc[] = [];
  circles.forEach((circle, index) => {
    const hidden: [number, number][] = [];
    let contained = false;
    circles.forEach((other, otherIndex) => {
      if (index === otherIndex || contained) return;
      const dx = other.x - circle.x,
        dy = other.y - circle.y,
        distance = Math.hypot(dx, dy);
      // 包含或重复圆只留一个边界，避免重叠描边。
      if (
        distance + circle.radius2D <= other.radius2D &&
        (distance > 0 || circle.radius2D < other.radius2D || index > otherIndex)
      ) {
        contained = true;
        return;
      }
      if (
        distance >= circle.radius2D + other.radius2D ||
        distance <= Math.abs(circle.radius2D - other.radius2D)
      )
        return;
      const middle = (Math.atan2(dy, dx) + tau) % tau;
      const half = Math.acos(
        Math.max(
          -1,
          Math.min(
            1,
            (distance ** 2 + circle.radius2D ** 2 - other.radius2D ** 2) /
              (2 * distance * circle.radius2D),
          ),
        ),
      );
      const start = middle - half,
        end = middle + half;
      if (start < 0) hidden.push([start + tau, tau], [0, end]);
      else if (end > tau) hidden.push([start, tau], [0, end - tau]);
      else hidden.push([start, end]);
    });
    if (contained) return;
    hidden.sort((a, b) => a[0] - b[0]);
    let cursor = 0;
    hidden.forEach(([start, end]) => {
      if (start > cursor) arcs.push({ circle, start: cursor, end: start });
      cursor = Math.max(cursor, end);
    });
    if (cursor < tau) arcs.push({ circle, start: cursor, end: tau });
  });
  return arcs;
}
/** 圆相交图的连通分量，单独圆不形成连续覆盖区域。 */
export function connectedCircles(circles: Circle[]): Circle[][] {
  const remaining = new Set(circles);
  const groups: Circle[][] = [];
  for (const initial of circles) {
    if (!remaining.delete(initial)) continue;
    const group = [initial];
    for (let i = 0; i < group.length; i++)
      for (const other of remaining) {
        const current = group[i]!;
        if (
          Math.hypot(current.x - other.x, current.y - other.y) <=
          current.radius2D + other.radius2D
        ) {
          remaining.delete(other);
          group.push(other);
        }
      }
    if (group.length > 1) groups.push(group);
  }
  return groups;
}
