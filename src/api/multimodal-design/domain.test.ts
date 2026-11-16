import { describe, expect, it } from "vitest";
import { createInitialState as initial } from "./test-fixtures";
import { applyDesignAction, getConfigIssues, createExport } from "./domain";
import type { DesignState } from "./types";

/** 按产品准入完成配置试跑确认，便于断言后续任务行为。 */
function prepared(): DesignState {
  let state = applyDesignAction(initial(), { type: "trial" });
  state = applyDesignAction(state, { type: "confirm-trial" });
  return applyDesignAction(state, { type: "create-batch" });
}
/** 完成有限个样例步骤，不把页面计时器当作业务正确性的依据。 */
function generated(): DesignState {
  let state = prepared();
  const id = state.batches[0]!.id;
  state = applyDesignAction(state, { type: "run", batchId: id });
  while (state.batches[0]!.status === "running")
    state = applyDesignAction(state, { type: "advance", batchId: id });
  return state;
}

describe("multimodal design lifecycle", () => {
  it("requires a confirmed matching trial before creating tasks", () => {
    expect(() =>
      applyDesignAction(initial(), { type: "create-batch" }),
    ).toThrow("trialRequired");
  });
  it("invalidates trial when configuration changes without changing existing batches", () => {
    const state = prepared();
    const config = { ...state.config, prompt: "新的标注指令" };
    const changed = applyDesignAction(state, { type: "save-config", config });
    expect(changed.trial).toBeNull();
    expect(changed.configVersion).toBe(2);
    expect(changed.batches[0]!.config.prompt).toBe(state.config.prompt);
  });
  it("rejects unaligned or unreviewed sources and incompatible model tools", () => {
    const state = initial();
    state.config.inheritSourceId = "unaligned";
    expect(
      getConfigIssues(state.config, state.models, state.sources),
    ).toContain("sourceUnaligned");
    state.config.inheritSourceId = "pending";
    expect(
      getConfigIssues(state.config, state.models, state.sources),
    ).toContain("sourceUnpublished");
    state.config.inheritSourceId = "";
    state.config.modelId = "semantic-only";
    expect(
      getConfigIssues(state.config, state.models, state.sources),
    ).toContain("modelCapability");
  });
  it("stops and resumes without overwriting successful results", () => {
    let state = prepared();
    const id = state.batches[0]!.id;
    state = applyDesignAction(state, { type: "run", batchId: id });
    state = applyDesignAction(state, { type: "advance", batchId: id });
    const first = structuredClone(state.batches[0]!.samples[0]);
    state = applyDesignAction(state, { type: "stop", batchId: id });
    expect(state.batches[0]!.status).toBe("stopped");
    state = applyDesignAction(state, { type: "resume", batchId: id });
    state = applyDesignAction(state, { type: "advance", batchId: id });
    expect(state.batches[0]!.samples[0]).toEqual(first);
  });
  it("blocks batch review when one item failed and retries only that item", () => {
    let state = generated();
    const batch = state.batches[0]!;
    const first = structuredClone(batch.samples[0]);
    state = applyDesignAction(state, {
      type: "simulate-failure",
      batchId: batch.id,
      sampleId: batch.samples[1]!.id,
    });
    expect(() =>
      applyDesignAction(state, { type: "submit-review", batchId: batch.id }),
    ).toThrow("batchNotReady");
    state = applyDesignAction(state, { type: "retry", batchId: batch.id });
    state = applyDesignAction(state, { type: "advance", batchId: batch.id });
    expect(state.batches[0]!.samples[0]).toEqual(first);
    expect(state.batches[0]!.samples.every((s) => s.status === "success")).toBe(
      true,
    );
  });
  it("publishes the whole batch only after the last review level", () => {
    let state = generated();
    const id = state.batches[0]!.id;
    state = applyDesignAction(state, { type: "submit-review", batchId: id });
    state = applyDesignAction(state, { type: "approve", batchId: id });
    expect(state.published).toHaveLength(0);
    expect(state.batches[0]!.reviewLevel).toBe(2);
    state = applyDesignAction(state, { type: "approve", batchId: id });
    expect(state.published).toHaveLength(1);
    expect(state.batches[0]!.status).toBe("published");
  });
  it("requires rejection reasons and restarts review from level one", () => {
    let state = generated();
    const id = state.batches[0]!.id;
    state = applyDesignAction(state, { type: "submit-review", batchId: id });
    state = applyDesignAction(state, { type: "approve", batchId: id });
    expect(() =>
      applyDesignAction(state, { type: "reject", batchId: id, reason: " " }),
    ).toThrow("reasonRequired");
    state = applyDesignAction(state, {
      type: "reject",
      batchId: id,
      reason: "修正车辆属性",
    });
    state = applyDesignAction(state, { type: "submit-review", batchId: id });
    expect(state.batches[0]!.reviewLevel).toBe(1);
  });
  it("exports published results with material references and never original media", () => {
    let state = generated();
    const id = state.batches[0]!.id;
    state = applyDesignAction(state, { type: "submit-review", batchId: id });
    state = applyDesignAction(state, { type: "approve", batchId: id });
    state = applyDesignAction(state, { type: "approve", batchId: id });
    const data = createExport(state.published[0]!, "native");
    expect(data.references).toHaveLength(3);
    expect(data).not.toHaveProperty("mediaBytes");
    expect(
      createExport(state.published[0]!, "coco").warnings.length,
    ).toBeGreaterThan(0);
  });
});

describe("inheritance and edit boundaries", () => {
  it("applies explicit field and category mappings and preserves inherited values during generation", () => {
    let state = initial();
    const sample = structuredClone(state.sampleSets.image[0]!);
    sample.status = "success";
    sample.semantic = JSON.stringify({ 天候: "雨天" });
    sample.originalSemantic = sample.semantic;
    sample.objects = [{ ...sample.objects[0]!, category: "汽车" }];
    state.sources.push({
      id: "mapped",
      name: "映射来源",
      project: "传统项目",
      version: 1,
      status: "published",
      kind: "traditional",
      aligned: true,
      inputMode: "image",
      fields: ["天候", "汽车"],
      samples: [sample],
    });
    state.config.inheritSourceId = "mapped";
    state.config.mappings = [
      { source: "天候", target: "天气" },
      { source: "汽车", target: "车辆" },
    ];
    state = applyDesignAction(state, { type: "trial" });
    state = applyDesignAction(state, { type: "confirm-trial" });
    state = applyDesignAction(state, { type: "create-batch" });
    const id = state.batches[0]!.id;
    state = applyDesignAction(state, { type: "run", batchId: id });
    state = applyDesignAction(state, { type: "advance", batchId: id });
    const generated = state.batches[0]!.samples[0]!;
    expect(JSON.parse(generated.semantic)["天气"]).toBe("雨天");
    expect(generated.objects[0]).toMatchObject({
      category: "车辆",
      inherited: true,
    });
  });
  it("rejects edited material identity and preserves immutable model original text", () => {
    let state = generated();
    const id = state.batches[0]!.id;
    state = applyDesignAction(state, { type: "submit-review", batchId: id });
    const sample = structuredClone(state.batches[0]!.samples[0]!);
    expect(() =>
      applyDesignAction(state, {
        type: "edit-sample",
        batchId: id,
        sample: { ...sample, time: 99 },
        scope: "frame",
        range: [0, 0],
      }),
    ).toThrow("invalidResult");
    state = applyDesignAction(state, {
      type: "edit-sample",
      batchId: id,
      sample: { ...sample, originalSemantic: "篡改模型原始结果" },
      scope: "frame",
      range: [0, 0],
    });
    expect(state.batches[0]!.samples[0]!.originalSemantic).toBe(
      sample.originalSemantic,
    );
  });
  it("rejects zero-area rectangles and point counts that violate the selected skeleton", () => {
    let state = generated();
    const id = state.batches[0]!.id;
    state = applyDesignAction(state, { type: "submit-review", batchId: id });
    const sample = structuredClone(state.batches[0]!.samples[0]!);
    sample.objects[0]!.points = [
      [100, 100],
      [100, 100],
    ];
    expect(() =>
      applyDesignAction(state, {
        type: "edit-sample",
        batchId: id,
        sample,
        scope: "frame",
        range: [0, 0],
      }),
    ).toThrow("invalidResult");
  });
});
