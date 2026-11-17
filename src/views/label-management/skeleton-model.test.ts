import { describe, expect, it } from "vitest";
import {
  appendSkeletonEdge,
  appendEmptySkeletonEdge,
  appendSkeletonPoint,
  changeSkeletonEdge,
  changeSkeletonPoint,
  emptySkeleton,
  isSkeletonConfig,
  nextSkeletonConnection,
  removeSkeletonPoint,
} from "./skeleton-model";

/** 构造独立点供连线、编辑和存储校验，避免测试相互污染。 */
function fixture() {
  let config = emptySkeleton();
  for (let index = 0; index < 3; index++) {
    config = appendSkeletonPoint(
      config,
      { x: 100 + index * 100, y: 120 },
      `点${index + 1}`,
    );
  }
  return config;
}

describe("骨骼点结构编辑", () => {
  it("新增和表单坐标限制到画布范围并保留两位小数，不修改原草稿", () => {
    const original = emptySkeleton();
    const added = appendSkeletonPoint(original, { x: -20, y: 999 }, "左肩");
    expect(original.points).toEqual([]);
    expect(added.points[0]).toMatchObject({ x: 0, y: 400, name: "左肩" });
    const updated = changeSkeletonPoint(added, added.points[0]!.id, {
      x: 123.456,
      y: 200,
    });
    expect(updated.points[0]).toMatchObject({ x: 123.46, y: 200 });
    expect(added.points[0]!.x).toBe(0);
  });

  it("拒绝自连、失效端点和正反重复连线，默认增加寻找下一对点", () => {
    const original = fixture();
    const [a, b, c] = original.points;
    const linked = appendSkeletonEdge(original, a!.id, b!.id);
    expect(linked.edges).toHaveLength(1);
    expect(appendSkeletonEdge(linked, b!.id, a!.id)).toBe(linked);
    expect(appendSkeletonEdge(linked, a!.id, a!.id)).toBe(linked);
    expect(appendSkeletonEdge(linked, a!.id, "missing")).toBe(linked);
    expect(nextSkeletonConnection(linked)).toEqual([a!.id, c!.id]);
    const full = appendSkeletonEdge(
      appendSkeletonEdge(linked, a!.id, c!.id),
      b!.id,
      c!.id,
    );
    expect(nextSkeletonConnection(full)).toBeNull();
    expect(nextSkeletonConnection(emptySkeleton())).toBeNull();
  });

  it("点改名和移动保留关联，边可更改端点与颜色，删除点级联删除边", () => {
    const config = fixture();
    const [a, b, c] = config.points;
    const linked = appendSkeletonEdge(config, a!.id, b!.id);
    const renamed = changeSkeletonPoint(linked, b!.id, {
      name: "左手",
      x: 444,
      color: "#ff0000",
    });
    expect(renamed.edges[0]).toEqual(linked.edges[0]);
    const edge = renamed.edges[0]!;
    const replaced = changeSkeletonEdge(renamed, edge.id, {
      endId: c!.id,
      color: "#00ff00",
    });
    expect(replaced.edges[0]).toMatchObject({
      id: edge.id,
      endId: c!.id,
      color: "#00ff00",
    });
    expect(changeSkeletonEdge(replaced, edge.id, { startId: c!.id })).toBe(
      replaced,
    );
    const another = appendSkeletonEdge(replaced, b!.id, c!.id);
    expect(changeSkeletonEdge(another, edge.id, { startId: b!.id })).toBe(
      another,
    );
    expect(removeSkeletonPoint(another, c!.id).edges).toEqual([]);
    expect(removeSkeletonPoint(another, a!.id).edges).toHaveLength(1);
  });

  it("JSON边界拒绝越界、悬空端点、重复ID及重复连线", () => {
    const config = fixture();
    const [a, b] = config.points;
    const linked = appendSkeletonEdge(config, a!.id, b!.id);
    expect(isSkeletonConfig(JSON.parse(JSON.stringify(linked)))).toBe(true);
    expect(isSkeletonConfig({ ...linked, points: [...linked.points, a] })).toBe(
      false,
    );
    expect(
      isSkeletonConfig({
        ...linked,
        edges: [{ ...linked.edges[0], endId: "missing" }],
      }),
    ).toBe(false);
    expect(
      isSkeletonConfig({
        ...linked,
        points: [{ ...a, x: 900 }, ...linked.points.slice(1)],
      }),
    ).toBe(false);
    expect(
      isSkeletonConfig({
        ...linked,
        edges: [
          ...linked.edges,
          { ...linked.edges[0], id: "reversed", startId: b!.id, endId: a!.id },
        ],
      }),
    ).toBe(false);
    expect(isSkeletonConfig({ ...linked, showNames: "yes" })).toBe(false);
    expect(
      isSkeletonConfig({
        ...linked,
        syncPointColors: true,
        syncEdgeColors: false,
      }),
    ).toBe(true);
    expect(isSkeletonConfig({ ...linked, syncPointColors: "yes" })).toBe(false);
    expect(isSkeletonConfig({ ...linked, syncEdgeColors: 1 })).toBe(false);
  });

  it("新增边端点为空且颜色为黑色，逐项填写或清空仍可保存", () => {
    const original = fixture();
    const [a, b] = original.points;
    const blank = appendEmptySkeletonEdge(appendEmptySkeletonEdge(original));
    const edge = blank.edges[0]!;
    expect(edge).toMatchObject({ startId: "", endId: "", color: "#000000" });
    expect(original.edges).toEqual([]);
    expect(isSkeletonConfig(blank)).toBe(true);
    const partial = changeSkeletonEdge(blank, edge.id, { startId: a!.id });
    expect(partial.edges[0]!.endId).toBe("");
    expect(isSkeletonConfig(partial)).toBe(true);
    expect(changeSkeletonEdge(partial, edge.id, { endId: a!.id })).toBe(
      partial,
    );
    expect(changeSkeletonEdge(partial, edge.id, { endId: "missing" })).toBe(
      partial,
    );
    const filled = changeSkeletonEdge(partial, edge.id, { endId: b!.id });
    expect(isSkeletonConfig(filled)).toBe(true);
    expect(appendSkeletonEdge(filled, a!.id, b!.id)).toBe(filled);
    const cleared = changeSkeletonEdge(filled, edge.id, { startId: "" });
    expect(cleared.edges[0]).toMatchObject({
      startId: "",
      endId: b!.id,
      color: "#000000",
    });
    expect(isSkeletonConfig(cleared)).toBe(true);
    expect(isSkeletonConfig({ ...blank, edges: [...blank.edges, edge] })).toBe(
      false,
    );
    expect(removeSkeletonPoint(partial, a!.id).edges).toHaveLength(1);
  });
  it("新增点复制当前标签颜色，独立改色及再次增点不改已有颜色，新增边默认黑色", () => {
    let config = appendSkeletonPoint(
      emptySkeleton(),
      { x: 100, y: 120 },
      "点1",
      "#ff0000",
    );
    const first = config.points[0]!;
    config = changeSkeletonPoint(config, first.id, { color: "#00ff00" });
    config = appendSkeletonPoint(config, { x: 200, y: 120 }, "点2", "#0000ff");
    expect(config.points.map((point) => point.color)).toEqual([
      "#00ff00",
      "#0000ff",
    ]);
    const linked = appendSkeletonEdge(config, first.id, config.points[1]!.id);
    expect(linked.edges[0]!.color).toBe("#000000");
    const colored = changeSkeletonEdge(linked, linked.edges[0]!.id, {
      color: "#ff0000",
    });
    const added = appendEmptySkeletonEdge(colored);
    expect(added.edges.map((edge) => edge.color)).toEqual([
      "#ff0000",
      "#000000",
    ]);
  });
});
