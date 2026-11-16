import { describe, expect, it } from "vitest";
import { createInitialState as initial } from "./test-fixtures";
import { applyDesignAction, createExport, sampleIsValid } from "./domain";
import { isDesignState } from "./validation";
import type { DesignSample, DesignState } from "./types";

/** 从当前配置完成试跑、正式生成和整批提交。 */
function reviewing(state = initial()): DesignState {
  state = applyDesignAction(state, { type: "trial" });
  state = applyDesignAction(state, { type: "confirm-trial" });
  state = applyDesignAction(state, { type: "create-batch" });
  const batchId = state.batches[state.batches.length - 1]!.id;
  state = applyDesignAction(state, { type: "run", batchId });
  while (state.batches[state.batches.length - 1]!.status === "running")
    state = applyDesignAction(state, { type: "advance", batchId });
  return applyDesignAction(state, { type: "submit-review", batchId });
}
/** 按配置的审核层数发布，不越过最后一级整批准入。 */
function publish(state: DesignState): DesignState {
  const batchId = state.batches[state.batches.length - 1]!.id;
  while (state.batches[state.batches.length - 1]!.status === "review")
    state = applyDesignAction(state, { type: "approve", batchId });
  return state;
}
/** 只提交当前样本修订，统一测试用到的当前帧作用范围。 */
function edit(state: DesignState, sample: DesignSample): DesignState {
  return applyDesignAction(state, {
    type: "edit-sample",
    batchId: state.batches[state.batches.length - 1]!.id,
    sample,
    scope: "frame",
    range: [0, 0],
  });
}
/** 构造可核对的历史来源；未覆盖的素材仍由本轮生成。 */
function withSource(): DesignState {
  const state = initial();
  const sample = structuredClone(state.sampleSets.image[0]!);
  sample.semantic = JSON.stringify({ 天气: "雨天", 道路风险: "历史风险" });
  sample.originalSemantic = sample.semantic;
  sample.status = "success";
  state.sources.push({
    id: "history",
    name: "历史",
    project: "历史项目",
    version: 1,
    status: "published",
    kind: "multimodal",
    aligned: true,
    inputMode: "image",
    fields: ["天气", "道路风险", "车辆", "道路", "关键点", "行人"],
    samples: [sample],
  });
  state.config.inheritSourceId = "history";
  return state;
}

describe("review corrections", () => {
  it("runs representative samples through the real mock pipeline during trial", () => {
    const state = applyDesignAction(initial(), { type: "trial" });
    expect(state.trial?.samples?.length).toBeGreaterThan(0);
    expect(
      state.trial?.samples?.every((sample) =>
        sampleIsValid(sample, state.config),
      ),
    ).toBe(true);
    expect(JSON.parse(state.trial!.semantic)).toMatchObject({ 天气: "晴天" });
    expect(state.batches).toEqual([]);
  });
  it("blocks trial confirmation when inherited values violate the target type", () => {
    let state = withSource();
    state.config.fields[0]!.type = "number";
    state = applyDesignAction(state, { type: "trial" });
    expect(state.trial!.issues).toContain("invalidResult");
    expect(() => applyDesignAction(state, { type: "confirm-trial" })).toThrow(
      "trialRequired",
    );
  });
  it("maps the same field and category in the reverse direction without changing values", () => {
    let state = withSource();
    state.config.fields[0]!.name = "天候";
    state.config.categories[0]!.name = "汽车";
    state.config.mappings = [
      { source: "天气", target: "天候" },
      { source: "车辆", target: "汽车" },
    ];
    state = reviewing(state);
    expect(JSON.parse(state.batches[0]!.samples[0]!.semantic)).toMatchObject({
      天候: "雨天",
    });
    expect(
      JSON.parse(state.batches[0]!.samples[0]!.semantic),
    ).not.toHaveProperty("天气");
    expect(state.batches[0]!.samples[0]!.objects[0]).toMatchObject({
      category: "汽车",
      inherited: true,
    });
  });
  it("rejects unsupported string attribute conversion instead of approving a mapping", () => {
    let state = withSource();
    state.config.mappings = [{ source: "车型", target: "姿态" }];
    state = applyDesignAction(state, { type: "trial" });
    expect(state.trial!.issues).toContain("mappingUnsupported");
  });
  it("rejects two source fields mapped onto the same target instead of overwriting a value", () => {
    let state = withSource();
    state.config.mappings = [{ source: "天气", target: "道路风险" }];
    state = applyDesignAction(state, { type: "trial" });
    expect(state.trial!.issues).toContain("invalidResult");
  });
  it.each(["image", "videoId", "clipId", "name"] as const)(
    "rejects changed material identity: %s",
    (key) => {
      const state = reviewing();
      const sample = structuredClone(state.batches[0]!.samples[0]!);
      expect(() => edit(state, { ...sample, [key]: "replacement" })).toThrow(
        "invalidResult",
      );
    },
  );
  it("checks actual material identity when inheriting, even with aligned=true", () => {
    let state = withSource();
    state.sources[state.sources.length - 1]!.samples![0]!.image = "/other.svg";
    state = applyDesignAction(state, { type: "trial" });
    expect(state.trial!.issues).toContain("sourceUnaligned");
  });
  it.each([
    {
      tool: "rectangle",
      points: [
        [1, 1],
        [2, 2],
        [3, 3],
      ],
    },
    {
      tool: "polygon",
      points: [
        [1, 1],
        [2, 2],
        [3, 3],
      ],
    },
    {
      tool: "point",
      points: [
        [1, 1],
        [2, 2],
      ],
    },
    {
      tool: "skeleton",
      points: [
        [1, 1],
        [2, 2],
      ],
    },
  ] as const)("rejects invalid $tool geometry", ({ tool, points }) => {
    const state = reviewing();
    const sample = structuredClone(state.batches[0]!.samples[0]!);
    sample.objects[0]!.tool = tool;
    sample.objects[0]!.points = points.map(([x, y]) => [x, y]);
    expect(() => edit(state, sample)).toThrow("invalidResult");
  });
  it("keeps original geometry and each before/after revision in the fixed published export", () => {
    let state = reviewing();
    const original = structuredClone(state.batches[0]!.samples[0]!);
    let sample = structuredClone(original);
    sample.objects[0]!.points = [
      [1, 1],
      [10, 10],
    ];
    state = edit(state, sample);
    sample = structuredClone(state.batches[0]!.samples[0]!);
    sample.objects[0]!.points = [
      [20, 20],
      [30, 30],
    ];
    state = publish(edit(state, sample));
    const result = state.published[0]!;
    const edits = result.history?.filter(
      (item) => item.action === "edit-sample",
    );
    expect(edits).toHaveLength(2);
    expect(edits![0]!.changes![0]!.before.objects).toEqual(original.objects);
    expect(edits![0]!.changes![0]!.after.objects[0]!.points).toEqual([
      [1, 1],
      [10, 10],
    ]);
    expect(edits![1]!.changes![0]!.before.objects[0]!.points).toEqual([
      [1, 1],
      [10, 10],
    ]);
    expect(result.samples[0]!.original?.objects).toEqual(original.objects);
    expect(
      result.history
        ?.filter((item) => item.action === "approve")
        .map((item) => item.reviewLevel),
    ).toEqual([1, 2]);
    const data = createExport(result, "native");
    expect(data.payload).toEqual(result);
    state.history[0]!.actor = "later change";
    expect(result.history?.[0]?.actor).not.toBe("later change");
    expect(isDesignState(state)).toBe(true);
  });
  it("builds deterministic configured video frames, clip boundaries and the tail", () => {
    let state = initial();
    state.config.inputMode = "clips";
    state.config.frameInterval = 2;
    state.config.clipDuration = 5;
    state = reviewing(state);
    const samples = state.batches[0]!.samples;
    expect(samples.map((sample) => sample.time)).toEqual([
      0, 2, 4, 5, 7, 9, 10,
    ]);
    expect(samples.map((sample) => [sample.clipStart, sample.clipEnd])).toEqual(
      [
        [0, 5],
        [0, 5],
        [0, 5],
        [5, 10],
        [5, 10],
        [5, 10],
        [10, 12],
      ],
    );
    expect(samples[0]!.clipId).toBe(samples[2]!.clipId);
    expect(samples[2]!.clipId).not.toBe(samples[3]!.clipId);
    expect(samples[0]!.objects.map((o) => o.trackId)).toEqual(
      samples[2]!.objects.map((o) => o.trackId),
    );
    expect(state.batches).toHaveLength(1);
  });
  it("samples independent video frames at the configured interval", () => {
    let state = initial();
    state.config.inputMode = "frames";
    state.config.frameInterval = 4;
    state = reviewing(state);
    expect(state.batches[0]!.samples.map((sample) => sample.time)).toEqual([
      0, 4, 8,
    ]);
    expect(
      state.batches[0]!.samples.every((sample) => sample.clipId === ""),
    ).toBe(true);
  });
  it.each([
    [2, 3],
    [-1, 1],
    [0, 99],
    [1, 0],
    [0, 0.5],
  ])("rejects invalid or cross-clip ranges %j", (start, end) => {
    let state = initial();
    state.config.inputMode = "clips";
    state.config.clipDuration = 2;
    state = reviewing(state);
    const sample = structuredClone(state.batches[0]!.samples[0]!);
    sample.objects[0]!.category = "道路";
    expect(() =>
      applyDesignAction(state, {
        type: "edit-sample",
        batchId: state.batches[0]!.id,
        sample,
        scope: "range",
        range: [start, end],
      }),
    ).toThrow("scopeInvalid");
  });
  it("applies valid cross-frame attributes within the clip and preserves each geometry", () => {
    let state = initial();
    state.config.inputMode = "clips";
    state.config.clipDuration = 2;
    state = reviewing(state);
    const before = structuredClone(state.batches[0]!.samples);
    const sample = structuredClone(before[0]!);
    sample.objects[0]!.attributes = "车型: 客车; 遮挡: 无";
    sample.objects[0]!.points = [
      [1, 1],
      [10, 10],
    ];
    state = applyDesignAction(state, {
      type: "edit-sample",
      batchId: state.batches[0]!.id,
      sample,
      scope: "range",
      range: [0, 1],
    });
    expect(state.batches[0]!.samples[1]!.objects[0]!.attributes).toContain(
      "客车",
    );
    expect(state.batches[0]!.samples[1]!.objects[0]!.points).toEqual(
      before[1]!.objects[0]!.points,
    );
    expect(state.batches[0]!.samples[2]).toEqual(before[2]);
    expect(state.history[state.history.length - 1]?.range).toEqual([0, 1]);
    expect(state.history[state.history.length - 1]?.changes).toHaveLength(2);
  });
  it("exports polygon area rather than its bounding rectangle area", () => {
    let state = reviewing();
    const sample = structuredClone(state.batches[0]!.samples[0]!);
    sample.objects = [
      {
        ...sample.objects[1]!,
        points: [
          [0, 0],
          [100, 0],
          [0, 100],
        ],
      },
    ];
    state = publish(edit(state, sample));
    const data = createExport(state.published[0]!, "coco");
    expect(data.payload).toMatchObject({
      annotations: expect.arrayContaining([
        expect.objectContaining({ area: 5000, bbox: [0, 0, 100, 100] }),
      ]),
    });
  });
  it("validates optional persisted snapshots rather than accepting corrupt audit data", () => {
    const state = reviewing();
    expect(
      isDesignState({
        ...state,
        trial: { ...state.trial, samples: [{ id: "broken" }] },
      }),
    ).toBe(false);
  });
});
