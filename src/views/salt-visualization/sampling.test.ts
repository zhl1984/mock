import { describe, expect, it } from "vitest";
import { samples, snapshots, randomSource } from "./model";
import { stagedSelection } from "./sampling";

const byId = new Map(samples.map((row) => [row.id, row]));
const rounds = snapshots.map((snapshot) =>
  snapshot.newlySelectedIds.map((id) => byId.get(id)!),
);
/** 用全量真实类别中心独立衡量选样集中程度，不使用策略内部评分。 */
const centers = [...new Set(samples.map((row) => row.weather))].map(
  (weather) => {
    const group = samples.filter((row) => row.weather === weather);
    return {
      x: group.reduce((sum, row) => sum + row.x, 0) / group.length,
      y: group.reduce((sum, row) => sum + row.y, 0) / group.length,
    };
  },
);
/** 计算一组样本的均值指标，比较阶段行为而非绑定随机序列。 */
function mean(
  rows: typeof samples,
  measure: (row: (typeof samples)[number]) => number,
): number {
  return rows.reduce((sum, row) => sum + measure(row), 0) / rows.length;
}
/** 类中心距离差越小，说明越接近交界。 */
function boundaryGap(row: (typeof samples)[number]): number {
  const distances = centers
    .map((center) => Math.hypot(row.x - center.x, row.y - center.y))
    .sort((a, b) => a - b);
  return distances[1]! - distances[0]!;
}

describe("progressive mock selection", () => {
  it("explores all quadrants and labels in both initial random rounds", () => {
    for (const rows of rounds.slice(0, 2)) {
      expect(new Set(rows.map((row) => row.weather)).size).toBe(5);
      for (const sx of [-1, 1])
        for (const sy of [-1, 1])
          expect(
            rows.filter((row) => row.x * sx > 0 && row.y * sy > 0).length,
          ).toBeGreaterThan(10);
      expect(
        rows.some((row) => Math.hypot(row.x / 280, row.y / 195) > 0.85),
      ).toBe(true);
    }
  });
  it("progressively focuses on class interiors, then favors mixed boundaries", () => {
    const coreDistance = (row: (typeof samples)[number]) =>
      Math.min(
        ...centers.map((center) =>
          Math.hypot(row.x - center.x, row.y - center.y),
        ),
      );
    expect(mean(rounds[2]!, coreDistance)).toBeLessThan(
      mean(rounds[0]!, coreDistance),
    );
    expect(mean(rounds[3]!, coreDistance)).toBeLessThan(
      mean(rounds[2]!, coreDistance),
    );
    expect(mean(rounds[7]!, boundaryGap)).toBeLessThan(
      mean(samples, boundaryGap) * 0.5,
    );
  });
  it("makes the boundary round visibly concentrate along multiple class interfaces", () => {
    // 潜在边界由已发现样本决定，允许与全量真实中心存在估计偏差。
    const observed = rounds.slice(0, 7).flat();
    const discovered = [...new Set(observed.map((row) => row.weather))].map(
      (weather) => {
        const group = observed.filter((row) => row.weather === weather);
        return {
          x: mean(group, (row) => row.x),
          y: mean(group, (row) => row.y),
        };
      },
    );
    const nearBoundary = (row: (typeof samples)[number]) => {
      const distances = discovered
        .map((center) => Math.hypot(row.x - center.x, row.y - center.y))
        .sort((a, b) => a - b);
      return distances[1]! - distances[0]! < 20 ? 1 : 0;
    };
    expect(mean(rounds[7]!, nearBoundary)).toBeGreaterThan(0.75);
    // 边界红点需要分布在各方向，不能仅堆积于某一段交界。
    for (const sx of [-1, 1])
      for (const sy of [-1, 1])
        expect(
          rounds[7]!.filter((row) => row.x * sx > 0 && row.y * sy > 0).length,
        ).toBeGreaterThan(8);
  });
  it("shows five distinct local groups in each focused round", () => {
    for (let round = 4; round < 7; round++) {
      const rows = rounds[round]!;
      // 发现中心来自已选样本；扩充数据后不能把全量均值当作模型已知答案。
      const observed = rounds.slice(0, round).flat();
      const discovered = [...new Set(observed.map((row) => row.weather))].map(
        (weather) => {
          const group = observed.filter((row) => row.weather === weather);
          return {
            x: mean(group, (row) => row.x),
            y: mean(group, (row) => row.y),
          };
        },
      );
      expect(discovered).toHaveLength(5);
      const grouped = discovered.map(() => 0);
      let nearCore = 0;
      for (const row of rows) {
        const distances = discovered.map((center) =>
          Math.hypot(row.x - center.x, row.y - center.y),
        );
        const nearest = Math.min(...distances);
        grouped[distances.indexOf(nearest)]!++;
        if (nearest < 45) nearCore++;
      }
      expect(nearCore / rows.length).toBeGreaterThan(0.7);
      expect(Math.min(...grouped)).toBeGreaterThan(8);
    }
  });
  it("keeps both late boundary rounds closer to interfaces than global exploration", () => {
    for (const rows of rounds.slice(7, 9))
      expect(mean(rows, boundaryGap)).toBeLessThan(
        mean(samples, boundaryGap) * 0.6,
      );
  });
  it("finishes with underrepresented gaps rather than repeating dense cores", () => {
    const prior = rounds.slice(0, 9).flat();
    const ids = new Set(prior.map((row) => row.id));
    const nearest = (row: (typeof samples)[number]) =>
      Math.min(
        ...prior.map((chosen) =>
          Math.hypot(row.x - chosen.x, row.y - chosen.y),
        ),
      );
    expect(mean(rounds[9]!, nearest)).toBeGreaterThan(
      mean(
        samples.filter((row) => !ids.has(row.id)),
        nearest,
      ) * 1.3,
    );
  });
  it("is reproducible, handles empty or exhausted datasets, and never repeats IDs", () => {
    const rows = samples.slice(0, 12);
    const counts = [3, 3, 3, 3, 3, 3];
    const result = stagedSelection(rows, counts, randomSource(42));
    expect(result).toEqual(stagedSelection(rows, counts, randomSource(42)));
    expect(new Set(result.map((row) => row.id)).size).toBe(12);
    expect(stagedSelection([], counts, randomSource(42))).toEqual([]);
    expect(stagedSelection(rows, [], randomSource(42))).toEqual([]);
  });
});
