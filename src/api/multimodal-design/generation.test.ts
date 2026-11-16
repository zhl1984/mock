import { describe, expect, it } from "vitest";
import { applyDesignAction } from "./domain";
import { createInitialState } from "./test-fixtures";

/** 通过正式模拟操作生成全部样本，便于检查失败输出也保留原始事实。 */
function generated() {
  let state = createInitialState();
  state.sampleSets.image[1]!.objects[0]!.points = [
    [1, 1],
    [1, 1],
  ];
  state = applyDesignAction(state, { type: "trial" });
  state = applyDesignAction(state, { type: "confirm-trial" });
  state = applyDesignAction(state, { type: "create-batch" });
  const batchId = state.batches[0]!.id;
  state = applyDesignAction(state, { type: "run", batchId });
  while (state.batches[0]!.status === "running")
    state = applyDesignAction(state, { type: "advance", batchId });
  return state;
}

describe("generation result contracts", () => {
  it("generates the configured skeleton point count for non-inherited objects", () => {
    const state = createInitialState();
    state.config.skeletonPoints = "头,肩,髋";
    state.config.skeletonEdges = "0-1,1-2";
    const tried = applyDesignAction(state, { type: "trial" });
    expect(tried.trial!.issues).toEqual([]);
    expect(
      tried.trial!.samples![0]!.objects.find(
        (object) => object.tool === "skeleton",
      )?.points,
    ).toHaveLength(3);
  });
  it("rejects attribute conversion even when metadata lists that attribute as a source field", () => {
    let state = createInitialState();
    const sample = structuredClone(state.sampleSets.image[0]!);
    sample.status = "success";
    sample.semantic = JSON.stringify({ 天气: "雨天", 道路风险: "湿滑" });
    state.sources.push({
      id: "attribute",
      name: "属性来源",
      project: "历史项目",
      version: 1,
      status: "published",
      kind: "traditional",
      aligned: true,
      inputMode: "image",
      fields: ["天气", "道路风险", "车型"],
      samples: [sample],
    });
    state.config.inheritSourceId = "attribute";
    state.config.mappings = [{ source: "车型", target: "道路风险" }];
    state = applyDesignAction(state, { type: "trial" });
    expect(state.trial!.issues).toContain("mappingUnsupported");
    expect(() => applyDesignAction(state, { type: "confirm-trial" })).toThrow(
      "trialRequired",
    );
  });
  it("preserves raw invalid output for diagnosis and never submits it as success", () => {
    const state = generated();
    const failed = state.batches[0]!.samples[1]!;
    expect(failed.status).toBe("failed");
    expect(failed.error).toBe("invalidResult");
    expect(failed.original?.objects[0]!.points).toEqual([
      [1, 1],
      [1, 1],
    ]);
    expect(failed.originalSemantic).toBe(failed.semantic);
    expect(() =>
      applyDesignAction(state, {
        type: "submit-review",
        batchId: state.batches[0]!.id,
      }),
    ).toThrow("batchNotReady");
  });
});

it("records the actual frame or whole-clip scope instead of unused UI range values", () => {
  let state = createInitialState();
  state.config.inputMode = "clips";
  state.config.clipDuration = 2;
  state = applyDesignAction(state, { type: "trial" });
  state = applyDesignAction(state, { type: "confirm-trial" });
  state = applyDesignAction(state, { type: "create-batch" });
  const batchId = state.batches[0]!.id;
  state = applyDesignAction(state, { type: "run", batchId });
  while (state.batches[0]!.status === "running")
    state = applyDesignAction(state, { type: "advance", batchId });
  state = applyDesignAction(state, { type: "submit-review", batchId });
  const sample = structuredClone(state.batches[0]!.samples[1]!);
  sample.objects[0]!.attributes = "车型: 客车; 遮挡: 无";
  state = applyDesignAction(state, {
    type: "edit-sample",
    batchId,
    sample,
    scope: "frame",
    range: [0, 0],
  });
  expect(state.history[state.history.length - 1]!.range).toEqual([1, 1]);
  state = applyDesignAction(state, {
    type: "edit-sample",
    batchId,
    sample,
    scope: "clip",
    range: [1, 1],
  });
  expect(state.history[state.history.length - 1]!.range).toEqual([0, 1]);
});
