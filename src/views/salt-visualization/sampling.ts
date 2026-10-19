import type { ClipSample } from "./model";

type Position = { x: number; y: number };

/** 使用投影距离模拟代表性与尚未覆盖的空间，不代表真实模型置信度。 */
function distance(a: Position, b: Position): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** 仅从此前已选样本估计类别中心，避免探索阶段提前使用全量类别答案。 */
function discoverCenters(selected: ClipSample[]): Position[] {
  const groups = new Map<string, ClipSample[]>();
  for (const row of selected) {
    const group = groups.get(row.weather) ?? [];
    group.push(row);
    groups.set(row.weather, group);
  }
  return [...groups.values()].map((group) => ({
    x: group.reduce((sum, row) => sum + row.x, 0) / group.length,
    y: group.reduce((sum, row) => sum + row.y, 0) / group.length,
  }));
}

/** 十轮Mock：随机探索、渐进聚焦、交界探索、长尾补漏；随机源由调用方固定种子。 */
export function stagedSelection(
  rows: ClipSample[],
  counts: number[],
  random: () => number,
): ClipSample[] {
  const selected: ClipSample[] = [];
  // 去重并保留输入顺序，空输入及请求数超过总量均自然结束。
  const remaining = [...new Map(rows.map((row) => [row.id, row])).values()].map(
    (row) => ({ row, nearest: Infinity, weight: 1 }),
  );
  for (let round = 0; round < counts.length; round++) {
    const centers = discoverCenters(selected);
    // 软权重保留所有区域的机会，避免最近中心/等距线硬排序造成规则边界。
    for (const item of remaining) {
      const distances = centers
        .map((center) => distance(item.row, center))
        .sort((a, b) => a - b);
      const nearest = distances[0] ?? 0;
      const second = distances[1] ?? nearest;
      const core = Math.exp(-0.5 * (nearest / 38) ** 2);
      // 收窄交界带并降低全域底权重，让该轮红点明显勾勒类别交界。
      const boundary =
        Math.exp(-0.5 * ((second - nearest) / 9) ** 2) *
        Math.exp(-0.5 * (nearest / 130) ** 2);
      item.weight =
        round < 2
          ? 1
          : round < 4
            ? (round === 2 ? 0.45 : 0.2) + 2 * core
            : round < 7
              ? 0.12 + 5 * core
              : 0.015 + 8 * boundary;
    }
    for (let count = 0; count < counts[round]! && remaining.length; count++) {
      // 最后一轮动态偏向覆盖空隙，概率抽取而非固定最远点，避免规则网格。
      // 集中阶段轮流关注五个潜在中心，窄核形成可辨识的类内点群。
      // 保留小概率外围选样，避免硬圆边界；中心仍仅从历史样本估计。
      const focus =
        round >= 4 && round <= 6 && centers.length
          ? centers[count % centers.length]
          : undefined;
      const weights = remaining.map((item) =>
        focus
          ? 0.002 + Math.exp(-0.5 * (distance(item.row, focus) / 18) ** 2)
          : round >= 9
            ? 0.1 + (item.nearest / 12) ** 3
            : round >= 7
              ? // 在交界带内适度分散，避免同一区域反复扎堆遮挡边界走向。
                item.weight * Math.max(0.25, Math.min(2, item.nearest / 10))
              : item.weight,
      );
      let ticket = random() * weights.reduce((sum, weight) => sum + weight, 0);
      let index = 0;
      while (index < remaining.length - 1 && ticket >= weights[index]!) {
        ticket -= weights[index]!;
        index++;
      }
      const next = remaining.splice(index, 1)[0]!.row;
      selected.push(next);
      // 随每次选样更新空隙，避免末轮一次性选中同一片长尾。
      for (const item of remaining)
        item.nearest = Math.min(item.nearest, distance(item.row, next));
    }
  }
  return selected;
}
