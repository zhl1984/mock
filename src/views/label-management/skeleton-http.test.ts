import { afterEach, describe, expect, it, vi } from "vitest";
import {
  appendSkeletonPoint,
  appendSkeletonEdge,
  appendEmptySkeletonEdge,
  emptySkeleton,
  isSkeletonConfig,
} from "./skeleton-model";
import {
  createSkeletonPreset,
  SKELETON_PRESET_NAMES,
} from "./skeleton-presets";

afterEach(() => vi.unstubAllGlobals());

describe("普通HTTP环境下的骨骼模板编辑", () => {
  it("缺少randomUUID时可新增点、连边、增加空白边及加载预设，ID和关联仍有效", () => {
    // 普通HTTP仅提供getRandomValues，复现localhost未覆盖的浏览器能力差异。
    const getRandomValues = crypto.getRandomValues.bind(crypto);
    vi.stubGlobal("crypto", { getRandomValues });
    let config = appendSkeletonPoint(
      emptySkeleton(),
      { x: 100, y: 100 },
      "点1",
    );
    config = appendSkeletonPoint(config, { x: 200, y: 100 }, "点2");
    config = appendSkeletonEdge(
      config,
      config.points[0]!.id,
      config.points[1]!.id,
    );
    config = appendEmptySkeletonEdge(config);
    expect(config.points).toHaveLength(2);
    expect(config.edges).toHaveLength(2);
    expect(config.edges[0]).toMatchObject({
      startId: config.points[0]!.id,
      endId: config.points[1]!.id,
    });
    const configs = [
      config,
      ...SKELETON_PRESET_NAMES.map(
        (name) => createSkeletonPreset(name, "#1677ff")!,
      ),
    ];
    for (const current of configs) expect(isSkeletonConfig(current)).toBe(true);
    const ids = configs.flatMap((current) =>
      [...current.points, ...current.edges].map((item) => item.id),
    );
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids)
      expect(id).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
      );
  });
});
