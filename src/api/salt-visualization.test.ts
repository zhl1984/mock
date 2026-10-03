import { afterEach, describe, expect, it, vi } from "vitest";
import { getSaltVisualizationApi } from "./salt-visualization";

afterEach(() => vi.unstubAllEnvs());

describe("SALT 可视化设计数据", () => {
  it("同一项目固定投影，四轮累计标注为 4、24、44、64", async () => {
    vi.stubEnv("DEV", true);
    const data = await getSaltVisualizationApi("demo");
    expect(data).not.toBeNull();
    expect(data?.points).toHaveLength(1200);
    expect(data?.rounds.map((round) => round.annotations.length)).toEqual([
      4, 24, 44, 64,
    ]);
    expect(await getSaltVisualizationApi("demo")).toEqual(data);
    data?.rounds.forEach((round, index) => {
      const ids = round.annotations.map((item) => item.pointId);
      expect(new Set(ids).size).toBe(ids.length);
      const previous = data.rounds[index - 1];
      previous?.annotations.forEach((item) =>
        expect(ids).toContain(item.pointId),
      );
      const covered = data.points.filter((point) =>
        round.annotations.some((item) => {
          const center = data.points.find(
            (candidate) => candidate.id === item.pointId,
          );
          return (
            center &&
            Math.hypot(point.x - center.x, point.y - center.y) <= item.radius
          );
        }),
      ).length;
      expect(round.coveredCount).toBe(covered);
      expect(round.coveredCount).toBeLessThanOrEqual(data.points.length);
    });
  });

  it("医学影像项目生成可识别的分类和样本信息", async () => {
    vi.stubEnv("DEV", true);
    const data = await getSaltVisualizationApi("PJ202609230001");
    expect(data?.categories.map((item) => item.name)).toEqual([
      "胸部CT",
      "头颈CT",
      "腹部CT",
      "骨骼与关节",
      "其他影像",
    ]);
    expect(data?.points[0]).toMatchObject({
      sampleName: expect.stringMatching(/^CT-/),
      sliceNo: expect.any(Number),
      confidence: expect.any(Number),
    });
  });

  it("生产环境没有向量契约时返回空态，不伪装为实时数据", async () => {
    vi.stubEnv("DEV", false);
    expect(await getSaltVisualizationApi("demo")).toBeNull();
  });
});
