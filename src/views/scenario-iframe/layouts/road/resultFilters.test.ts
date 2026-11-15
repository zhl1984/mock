import { describe, expect, it } from "vitest";
import {
  buildResultFilters,
  resolveResultFilters,
  isResultFilterData,
} from "./resultFilters";
import type { RoadResultFilterData } from "./types";

/** 完整原始帧快照用于验证来源规则，避免从已过滤对象推导选项。 */
function data(): RoadResultFilterData {
  return {
    sources: [
      { sourceId: "human", sourceType: "HUMAN" },
      { sourceId: "model", sourceType: "MODEL" },
    ],
    sourceFilters: ["ALL"],
    filterAll: "ALL",
    withoutTaskId: "-1",
    activeSourceData: "human",
    qualityFilters: { confidence: "all", occlusion: "all", annotator: "all" },
    objects: [
      { sourceType: "HUMAN", createdBy: 0, createdByName: "甲" },
      { sourceType: "MODEL", createdBy: "robot" },
    ],
    disabled: false,
  };
}

describe("road 结果筛选业务", () => {
  it("拒绝缺少集合和非法对象的跨窗口快照，允许未启用筛选的旧面板", () => {
    expect(isResultFilterData(undefined)).toBe(true);
    expect(isResultFilterData(data())).toBe(true);
    expect(isResultFilterData(null)).toBe(false);
    expect(isResultFilterData({ ...data(), sources: undefined })).toBe(false);
    expect(isResultFilterData({ ...data(), objects: [null] })).toBe(false);
    expect(isResultFilterData({ ...data(), objects: [[]] })).toBe(false);
    expect(isResultFilterData({ ...data(), sourceFilters: [1] })).toBe(false);
    expect(isResultFilterData({ ...data(), disabled: "false" })).toBe(false);
  });
  it("从未过滤人工对象生成标注人选项，保留数字零身份", () => {
    expect(buildResultFilters(data(), "human").annotators).toEqual([
      { value: "0", label: "甲" },
    ]);
  });
  it("AI 无来源仍保持 AI 类别；清除筛选一次解析完整条件", () => {
    const input = data();
    input.sources = [];
    const ai = buildResultFilters(input, "ai");
    expect(ai.sourceCategory).toBe("ai");
    expect(resolveResultFilters(input, ai).sourceFilters).toEqual([]);
    const all = resolveResultFilters(input, {
      ...ai,
      sourceCategory: "all",
      confidence: "all",
      occlusion: "all",
      annotator: "all",
    });
    expect(all.sourceFilters).toEqual(["ALL"]);
  });
  it("清理失效标注人并按可用来源修正活动来源，不修改输入", () => {
    const input = data();
    input.qualityFilters.annotator = "missing";
    const view = buildResultFilters(input, "ai");
    expect(view.annotator).toBe("all");
    expect(resolveResultFilters(input, view).activeSourceData).toBe("model");
    expect(input.activeSourceData).toBe("human");
    expect(input.qualityFilters.annotator).toBe("missing");
  });
});
