import { describe, expect, it } from "vitest";
import {
  createSamples,
  createSnapshots,
  dimensions,
  emptyFilters,
  samples,
  snapshots,
  type Circle,
} from "./model";
import { facets, isCovered, matches, sortSamples } from "./selectors";
import { connectedCircles, unionArcs } from "./geometry";
/** 几何夹具将实际边界/孔洞与UI动画解耦验证。 */
function circle(
  x: number,
  y: number,
  radius2D: number,
  sampleId = "test",
): Circle {
  return { x, y, radius2D, sampleId };
}
describe("SALT deterministic data and snapshots", () => {
  it("keeps 10000 unique stable IDs and projections across regeneration", () => {
    const second = createSamples();
    expect(samples).toHaveLength(10000);
    expect(new Set(samples.map((s) => s.id)).size).toBe(10000);
    expect(second.map((s) => [s.id, s.x, s.y])).toEqual(
      samples.map((s) => [s.id, s.x, s.y]),
    );
  });
  it("maps five weather categories to balanced spatial clusters", () => {
    const categories = dimensions.find((d) => d.key === "weather")!.values;
    expect(categories).toHaveLength(5);
    expect(new Set(samples.map((s) => s.clusterId)).size).toBe(5);
    expect(new Set(samples.map((s) => s.weather))).toEqual(new Set(categories));
    expect(samples.every((s) => s.weather === categories[s.clusterId])).toBe(
      true,
    );
    expect(
      categories.reduce(
        (total, category) =>
          total + samples.filter((s) => s.weather === category).length,
        0,
      ),
    ).toBe(10000);
  });
  it("has locally generated varied thumbnails and separates night from weather", () => {
    expect(new Set(samples.slice(0, 24).map((s) => s.thumbnailUrl)).size).toBe(
      24,
    );
    expect(
      samples.every((s) => s.thumbnailUrl.startsWith("data:image/svg+xml")),
    ).toBe(true);
    expect(
      samples
        .filter((s) => s.timeOfDay === "夜间")
        .every((s) => ["弱光", "人工照明"].includes(s.lighting)),
    ).toBe(true);
    expect(samples.some((s) => s.weather === "夜间")).toBe(false);
  });
  it("adds reproducible varied counts between 80 and 100 without duplicate IDs", () => {
    expect(snapshots).toHaveLength(10);
    const counts = snapshots.map((s) => s.newlySelectedIds.length);
    expect(counts.every((count) => count >= 80 && count <= 100)).toBe(true);
    expect(new Set(counts).size).toBeGreaterThan(1);
    expect(createSnapshots(samples).map((s) => s.newlySelectedIds)).toEqual(
      snapshots.map((s) => s.newlySelectedIds),
    );
    expect(new Set(snapshots.flatMap((s) => s.newlySelectedIds)).size).toBe(
      counts.reduce((a, b) => a + b, 0),
    );
    snapshots.forEach((snapshot, index) =>
      expect(snapshot.annotatedIds.length).toBe(
        counts.slice(0, index + 1).reduce((a, b) => a + b, 0),
      ),
    );
  });
  it("fills all four quadrants and keeps each weather spatially concentrated", () => {
    for (const sx of [-1, 1])
      for (const sy of [-1, 1]) {
        const count = samples.filter(
          (sample) => sample.x * sx > 0 && sample.y * sy > 0,
        ).length;
        expect(count / samples.length).toBeGreaterThan(0.18);
        expect(count / samples.length).toBeLessThan(0.32);
      }
    for (const weather of dimensions[0].values) {
      const rows = samples.filter((sample) => sample.weather === weather);
      const x = rows.reduce((sum, sample) => sum + sample.x, 0) / rows.length;
      const y = rows.reduce((sum, sample) => sum + sample.y, 0) / rows.length;
      expect(
        rows.filter((sample) => Math.hypot(sample.x - x, sample.y - y) < 130)
          .length / rows.length,
      ).toBeGreaterThan(0.65);
    }
  });
  it("fills the four former gaps with overlapping weather values inside an ellipse", () => {
    const regions = [
      samples.filter((s) => Math.abs(s.x) < 55 && s.y < -120),
      samples.filter((s) => Math.abs(s.x) < 55 && s.y > 120),
      samples.filter((s) => s.x < -190 && Math.abs(s.y) < 50),
      samples.filter((s) => s.x > 190 && Math.abs(s.y) < 50),
    ];
    for (const rows of regions) {
      expect(rows.length).toBeGreaterThan(20);
      expect(new Set(rows.map((s) => s.weather)).size).toBeGreaterThanOrEqual(
        3,
      );
    }
    expect(samples.every((s) => (s.x / 280) ** 2 + (s.y / 195) ** 2 <= 1)).toBe(
      true,
    );
    const edge = samples.filter(
      (s) => (s.x / 280) ** 2 + (s.y / 195) ** 2 > 0.95,
    );
    expect(edge.length / samples.length).toBeLessThan(0.08);
  });
  it("does not leak future reasons or status on rollback", () => {
    const id = snapshots[4]!.newlySelectedIds[0]!;
    expect(snapshots[4]!.samples[id]!.status).toBe("annotated");
    expect(snapshots[1]!.samples[id]).toEqual({
      status: "candidate",
      selectionScore: null,
      reasons: [],
    });
    expect(snapshots[1]!.coverageCircles.some((c) => c.sampleId === id)).toBe(
      false,
    );
  });
  it("keeps varied per-sample coverage radii reproducible across regeneration", () => {
    expect(
      createSnapshots(samples).map((snapshot) => snapshot.coverageCircles),
    ).toEqual(snapshots.map((snapshot) => snapshot.coverageCircles));
    for (const snapshot of snapshots.slice(1)) {
      const added = new Set(snapshot.newlySelectedIds);
      const radii = snapshot.coverageCircles
        .filter((circle) => added.has(circle.sampleId))
        .map((circle) => circle.radius2D);
      expect(Math.max(...radii) / Math.min(...radii)).toBeGreaterThan(2);
      expect(radii.every((radius) => radius > 0 && radius <= 52.5)).toBe(true);
    }
  });
  it("retains every previous coverage circle and only expands its radius", () => {
    for (let round = 1; round < snapshots.length; round++) {
      const current = new Map(
        snapshots[round]!.coverageCircles.map((c) => [c.sampleId, c]),
      );
      for (const previous of snapshots[round - 1]!.coverageCircles) {
        const next = current.get(previous.sampleId)!;
        expect(next.x).toBe(previous.x);
        expect(next.y).toBe(previous.y);
        expect(next.radius2D).toBeGreaterThan(previous.radius2D);
      }
    }
  });
  it("computes real coverage growth on irregular five-class data", () => {
    const counts = snapshots.map(
      (snapshot) =>
        samples.filter((s) => isCovered(s, snapshot.coverageCircles)).length,
    );
    expect(counts[0]!).toBeLessThan(samples.length * 0.2);
    for (let round = 1; round < counts.length; round++)
      expect(counts[round]!).toBeGreaterThan(counts[round - 1]!);
    expect(counts[9]! / samples.length).toBeGreaterThanOrEqual(0.945);
    expect(counts[9]! / samples.length).toBeLessThanOrEqual(0.955);
    for (let round = 1; round < snapshots.length; round++) {
      for (const sample of samples) {
        if (isCovered(sample, snapshots[round - 1]!.coverageCircles))
          expect(isCovered(sample, snapshots[round]!.coverageCircles)).toBe(
            true,
          );
      }
    }
    expect(counts.every((count) => count > 0 && count <= 10000)).toBe(true);
  });
});
describe("facets and stable index mapping", () => {
  it("supports all accident levels and combines accident filters with weather", () => {
    expect(new Set(samples.map((s) => s.trafficAccident))).toEqual(
      new Set(["无", "轻微", "一般", "重大", "特大"]),
    );
    const f = emptyFilters();
    f.trafficAccident = ["重大", "特大"];
    f.weather = ["雨"];
    const expected = samples.filter(
      (s) => ["重大", "特大"].includes(s.trafficAccident) && s.weather === "雨",
    );
    expect(expected.length).toBeGreaterThan(0);
    expect(samples.filter((s) => matches(s, f))).toEqual(expected);
    const accident = facets(samples, f).find(
      (facet) => facet.key === "trafficAccident",
    )!;
    expect(accident.total).toBe(
      samples.filter((s) => s.weather === "雨").length,
    );
    expect(accident.rows.reduce((sum, row) => sum + row.count, 0)).toBe(
      accident.total,
    );
  });
  it("uses OR within and AND across dimensions", () => {
    const f = emptyFilters();
    f.weather = ["雨", "雾"];
    f.roadType = ["城市道路"];
    const rows = samples.filter((s) => matches(s, f));
    expect(rows.length).toBeGreaterThan(0);
    expect(
      rows.every(
        (s) => ["雨", "雾"].includes(s.weather) && s.roadType === "城市道路",
      ),
    ).toBe(true);
  });
  it("excludes its own facet from the denominator", () => {
    const f = emptyFilters();
    f.weather = ["雨"];
    const weather = facets(samples, f)[0]!;
    expect(weather.total).toBe(10000);
    expect(weather.rows.reduce((sum, r) => sum + r.count, 0)).toBe(10000);
    expect(facets(samples, f)[1]!.total).toBe(
      samples.filter((s) => s.weather === "雨").length,
    );
  });
  it("preserves zero values and supports impossible combinations", () => {
    const f = emptyFilters();
    f.timeOfDay = ["夜间"];
    f.lighting = ["光照充足"];
    expect(samples.filter((s) => matches(s, f))).toHaveLength(0);
    expect(
      facets(samples, f)[3]!.rows.find((r) => r.value === "光照充足")!.count,
    ).toBe(0);
  });
  it("locates ID across sorting and pagination without changing source", () => {
    const original = samples[0]!.id;
    const sorted = sortSamples(samples, "frameCount", true);
    const index = sorted.findIndex((s) => s.id === original);
    expect(
      sorted
        .slice(Math.floor(index / 20) * 20, Math.floor(index / 20) * 20 + 20)
        .some((s) => s.id === original),
    ).toBe(true);
    expect(samples[0]!.id).toBe(original);
    expect(sorted[0]!.frameCount).toBeGreaterThanOrEqual(sorted[1]!.frameCount);
  });
});
describe("circle union geometry", () => {
  it("includes exact boundaries but excludes outside and does not double-count", () => {
    const circles = [circle(0, 0, 5), circle(0, 0, 5)];
    expect(isCovered({ x: 3, y: 4 }, circles)).toBe(true);
    expect(isCovered({ x: 3, y: 4.01 }, circles)).toBe(false);
    expect(
      [
        { x: 0, y: 0 },
        { x: 10, y: 10 },
      ].filter((p) => isCovered(p, circles)),
    ).toHaveLength(1);
  });
  it("keeps disconnected regions separate", () => {
    expect(
      connectedCircles([
        circle(0, 0, 3),
        circle(3, 0, 3),
        circle(30, 0, 3),
        circle(33, 0, 3),
      ]),
    ).toHaveLength(2);
  });
  it("removes internal edges and keeps only exposed boundary arcs", () => {
    const circles = [circle(0, 0, 10, "a"), circle(10, 0, 10, "b")];
    const arcs = unionArcs(circles);
    expect(arcs.length).toBeGreaterThan(0);
    for (const arc of arcs) {
      const angle = (arc.start + arc.end) / 2;
      const point = {
        x: arc.circle.x + Math.cos(angle) * 10,
        y: arc.circle.y + Math.sin(angle) * 10,
      };
      expect(
        circles
          .filter((c) => c !== arc.circle)
          .some(
            (c) => Math.hypot(point.x - c.x, point.y - c.y) < c.radius2D - 1e-6,
          ),
      ).toBe(false);
    }
  });
  it("drops contained and duplicate circles from the outer boundary", () => {
    const arcs = unionArcs([
      circle(0, 0, 10, "a"),
      circle(0, 0, 10, "b"),
      circle(0, 0, 2, "c"),
    ]);
    expect(arcs).toHaveLength(1);
    expect(arcs[0]!.circle.sampleId).toBe("a");
  });
});
