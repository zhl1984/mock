import { describe, expect, it } from "vitest";
import { useMockFileStorage } from "@/test/mock-file-storage";
import {
  cloneEditorData,
  getLabelTemplateEditorData,
  parseLabelTemplateEditorJson,
  saveLabelTemplateEditorData,
} from "./editor-model";
import {
  appendSkeletonEdge,
  appendEmptySkeletonEdge,
  changeSkeletonEdge,
  appendSkeletonPoint,
  emptySkeleton,
} from "./skeleton-model";

useMockFileStorage();

describe("模板骨骼配置持久化", () => {
  it("保存重读及JSON导入保留完整配置，复制草稿保持独立", async () => {
    const draft = await getLabelTemplateEditorData("0001");
    let config = appendSkeletonPoint(
      emptySkeleton(),
      { x: 120, y: 80 },
      "头部",
      "#c00000",
    );
    config = appendSkeletonPoint(config, { x: 200, y: 200 }, "肩部");
    config = appendSkeletonEdge(
      config,
      config.points[0]!.id,
      config.points[1]!.id,
    );
    draft.labels[0]!.tool = "skeleton";
    draft.labels[0]!.skeleton = {
      ...config,
      showNames: false,
      syncPointColors: true,
      syncEdgeColors: false,
    };
    await saveLabelTemplateEditorData("skeleton-test", draft);
    const saved = await getLabelTemplateEditorData("skeleton-test");
    expect(saved.labels[0]!.skeleton).toEqual(draft.labels[0]!.skeleton);
    expect(saved.labels[0]!.skeleton!.points[0]!.color).toBe("#c00000");
    expect(saved.labels[0]!.skeleton!.edges[0]!.color).toBe("#000000");
    expect(
      parseLabelTemplateEditorJson(JSON.stringify(saved))?.labels[0]!.skeleton,
    ).toEqual(draft.labels[0]!.skeleton);
    const copied = cloneEditorData(saved);
    copied.labels[0]!.skeleton!.syncPointColors = false;
    expect(saved.labels[0]!.skeleton!.syncPointColors).toBe(true);
    copied.labels[0]!.skeleton!.points[0]!.name = "复制后改名";
    expect(saved.labels[0]!.skeleton!.points[0]!.name).toBe("头部");
    saved.labels[0]!.skeleton!.edges[0]!.endId = "missing";
    expect(parseLabelTemplateEditorJson(JSON.stringify(saved))).toBeNull();
  });
  it("新增空白边与只选择一端的边可以保存重读及JSON导入", async () => {
    const draft = await getLabelTemplateEditorData("0001");
    let config = appendSkeletonPoint(
      emptySkeleton(),
      { x: 120, y: 100 },
      "肩部",
    );
    config = appendEmptySkeletonEdge(appendEmptySkeletonEdge(config));
    config = changeSkeletonEdge(config, config.edges[0]!.id, {
      endId: config.points[0]!.id,
    });
    draft.labels[0]!.skeleton = config;
    await saveLabelTemplateEditorData("skeleton-empty-edge-test", draft);
    const saved = await getLabelTemplateEditorData("skeleton-empty-edge-test");
    expect(saved.labels[0]!.skeleton).toEqual(config);
    expect(
      parseLabelTemplateEditorJson(JSON.stringify(saved))?.labels[0]!.skeleton,
    ).toEqual(config);
  });
});
