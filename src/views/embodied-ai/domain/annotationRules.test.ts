import { describe, expect, it } from "vitest";
import {
  changeKeyframe,
  changeRange,
  clipErrors,
  confirmClip,
  createClip,
  editClip,
  isClipComplete,
  splitClip,
} from "./clips";
import {
  boundaryTicks,
  frameAtSeconds,
  halfFrameTolerance,
  validateFrameTable,
} from "./frames";
import { EpisodeHistory } from "./history";
import { config, completeDraft, snapshot, table } from "./fixtures.test-helper";
import { replaceTaskConfig } from "./task";
import { coverageIssues, taskProgress } from "./timeline";

describe("source frame intervals", () => {
  it("includes both I and O and accepts one frame", () => {
    expect(createClip(10, 20, table).endFrameExclusive).toBe(20);
    expect(createClip(10, 11, table).startFrame).toBe(10);
    expect(boundaryTicks(table, 40)).toBe(2000);
  });
  it.each([
    [-1, 1],
    [2, 2],
    [3, 2],
    [0, 41],
    [NaN, 2],
    [0, Infinity],
    [0.5, 2],
  ])("rejects illegal range %s..%s", (start, end) => {
    expect(() => createClip(start, end, table)).toThrow();
  });
  it("uses VFR presentation times and local half-frame tolerance", () => {
    const vfr = {
      timescale: 1000,
      frames: [
        { ptsTicks: 0, durationTicks: 40 },
        { ptsTicks: 40, durationTicks: 100 },
        { ptsTicks: 140, durationTicks: 20 },
      ],
    };
    validateFrameTable(vfr);
    expect(frameAtSeconds(vfr, 0.139)).toBe(1);
    expect(frameAtSeconds(vfr, 0.14)).toBe(2);
    expect(frameAtSeconds(vfr, 1)).toBe(2);
    expect(halfFrameTolerance(vfr, 1, 2)).toBe(0.01);
    expect(boundaryTicks(vfr, 3)).toBe(160);
  });
  it("rejects ambiguous presentation times and unsafe timestamps", () => {
    expect(() =>
      validateFrameTable({
        timescale: 1000,
        frames: [
          { ptsTicks: 0, durationTicks: 10 },
          { ptsTicks: 0, durationTicks: 10 },
        ],
      }),
    ).toThrow();
    expect(() =>
      validateFrameTable({
        timescale: 1000,
        frames: [{ ptsTicks: 0, durationTicks: Number.MAX_SAFE_INTEGER + 1 }],
      }),
    ).toThrow();
  });
});

describe("annotation confirmation and split", () => {
  it("counts a multi-target clip once and invalidates every edit", () => {
    const draft = completeDraft();
    expect(isClipComplete(draft, table, config)).toBe(false);
    const saved = confirmClip(draft, table, config);
    expect(isClipComplete(saved, table, config)).toBe(true);
    const changed = editClip(saved, { reasoning: "changed" });
    expect(isClipComplete(changed, table, config)).toBe(false);
    expect(saved.reasoning).toBe("pick the cup");
  });
  it.each(["name", "classValue", "bbox"] as const)(
    "requires every target's %s",
    (field) => {
      const draft = completeDraft();
      if (field === "bbox") draft.targets[1]!.bbox = null;
      else draft.targets[1]![field] = "";
      expect(() => confirmClip(draft, table, config)).toThrow();
    },
  );
  it("explicit none waives targets but retains action/keyframe/reasoning requirements", () => {
    const draft = editClip(completeDraft(), {
      targetMode: "none",
      targets: [],
    });
    expect(clipErrors(draft, table, config)).toEqual([]);
    expect(clipErrors({ ...draft, reasoning: " " }, table, config)).toContain(
      "reasoning",
    );
    expect(clipErrors({ ...draft, keyframe: null }, table, config)).toContain(
      "keyframe",
    );
    expect(clipErrors({ ...draft, actionValue: "" }, table, config)).toContain(
      "action",
    );
    expect(
      clipErrors({ ...draft, targetMode: "objects" }, table, config),
    ).toContain("targetMode");
  });
  it("splits atomically with keyframe and boxes only on the containing side", () => {
    let id = 0;
    const original = confirmClip(completeDraft(), table, config);
    const [left, right] = splitClip(original, 20, table, () => `new-${++id}`);
    expect([
      left.startFrame,
      left.endFrameExclusive,
      right.startFrame,
      right.endFrameExclusive,
    ]).toEqual([10, 20, 20, 30]);
    expect(left.keyframe).toEqual(original.keyframe);
    expect(right.keyframe).toBeNull();
    expect(right.targets.every((target) => target.bbox === null)).toBe(true);
    expect(right.targets.map((target) => target.name)).toEqual(
      original.targets.map((target) => target.name),
    );
    expect(left.confirmedRevision).toBeNull();
    expect(right.confirmedRevision).toBeNull();
    expect(original.targets[0]!.bbox).not.toBeNull();
    const history = new EpisodeHistory();
    history.record(
      { clips: [original], selectedId: original.id },
      { clips: [left, right], selectedId: left.id },
    );
    expect(history.undo()?.clips).toEqual([original]);
    expect(history.redo()?.clips).toEqual([left, right]);
  });
  it.each([10, 30])("rejects empty split at %s", (frame) => {
    expect(() => splitClip(completeDraft(), frame, table)).toThrow();
  });
  it("preserves none on split and only retains its keyframe on the right", () => {
    const draft = {
      ...completeDraft(),
      targetMode: "none" as const,
      targets: [],
      keyframe: { index: 25, ptsTicks: 1250 },
    };
    const [left, right] = splitClip(draft, 20, table);
    expect(left.targetMode).toBe("none");
    expect(right.targetMode).toBe("none");
    expect(left.keyframe).toBeNull();
    expect(right.keyframe?.index).toBe(25);
  });
  it("clears boxes when boundary excludes keyframe or keyframe changes", () => {
    const original = completeDraft();
    const changed = changeRange(original, 20, 30, table);
    expect(changed.keyframe).toBeNull();
    expect(changed.targets[0]!.name).toBe(original.targets[0]!.name);
    expect(changed.targets[0]!.bbox).toBeNull();
    expect(changeKeyframe(original, 16, table).targets[0]!.bbox).toBeNull();
    expect(changeKeyframe(original, 15, table)).toEqual(original);
  });
});

describe("quality and task progress", () => {
  it("keeps nested union coverage and reports involved IDs", () => {
    const clips = [
      createClip(0, 20, table, "a"),
      createClip(5, 10, table, "b"),
      createClip(25, 40, table, "c"),
    ];
    expect(coverageIssues(clips, table)).toEqual([
      {
        type: "overlap",
        startFrame: 5,
        endFrameExclusive: 10,
        clipIds: ["a", "b"],
      },
      { type: "gap", startFrame: 20, endFrameExclusive: 25, clipIds: [] },
    ]);
    expect(
      coverageIssues(
        [createClip(0, 20, table), createClip(20, 40, table)],
        table,
      ),
    ).toEqual([]);
  });
  it("detects head, tail, empty coverage and fixed 250ms threshold", () => {
    expect(
      coverageIssues([createClip(10, 30, table)], table).map((issue) => [
        issue.startFrame,
        issue.endFrameExclusive,
      ]),
    ).toEqual([
      [0, 10],
      [30, 40],
    ]);
    expect(coverageIssues([], table)[0]).toMatchObject({
      type: "gap",
      startFrame: 0,
      endFrameExclusive: 40,
    });
    expect(
      coverageIssues([createClip(0, 5, table)], table).some(
        (issue) => issue.type === "short",
      ),
    ).toBe(false);
    expect(
      coverageIssues([createClip(0, 4, table)], table).some(
        (issue) => issue.type === "short",
      ),
    ).toBe(true);
  });
  it("uses clip counts, not averaged episode percentages", () => {
    const state = snapshot();
    state.episodes[0]!.clips = [confirmClip(completeDraft("a"), table, config)];
    state.episodes[1]!.clips = [
      confirmClip(completeDraft("b"), table, config),
      confirmClip(completeDraft("c"), table, config),
      completeDraft("d"),
      completeDraft("e"),
    ];
    expect(taskProgress(state).percent).toBe(60);
    state.episodes[1]!.clips.pop();
    expect(taskProgress(state).percent).toBe(75);
    state.episodes[0]!.clips[0] = editClip(state.episodes[0]!.clips[0]!, {
      reasoning: "edited",
    });
    expect(taskProgress(state).percent).toBe(50);
    state.episodes.forEach((episode) => {
      episode.clips = [];
    });
    expect(taskProgress(state)).toEqual({
      total: 0,
      completed: 0,
      incomplete: 0,
      percent: 0,
    });
  });
  it("replaces config atomically across episodes and preserves invalid values", () => {
    const state = snapshot();
    state.episodes.forEach((episode, i) => {
      episode.clips = [confirmClip(completeDraft(`c-${i}`), table, config)];
    });
    expect(() => replaceTaskConfig(state, { actionNames: [] })).toThrow();
    const changed = replaceTaskConfig(state, {
      actionNames: ["other"],
      targetClasses: ["cup"],
    });
    expect(
      changed.episodes.every(
        (episode) => episode.clips[0]!.confirmedRevision === null,
      ),
    ).toBe(true);
    expect(changed.episodes[0]!.clips[0]!.actionValue).toBe("pick");
    expect(state.episodes[0]!.clips[0]!.confirmedRevision).toBe(0);
  });
});

describe("per-episode history", () => {
  it("retains 50 steps and clears redo only on an actual new edit", () => {
    const history = new EpisodeHistory();
    const other = new EpisodeHistory();
    for (let i = 0; i < 51; i++)
      history.record(
        { clips: [], selectedId: `${i}` },
        { clips: [], selectedId: `${i + 1}` },
      );
    for (let i = 50; i >= 1; i--)
      expect(history.undo()?.selectedId).toBe(`${i}`);
    expect(history.undo()).toBeNull();
    expect(other.canUndo).toBe(false);
    expect(
      history.record(
        { clips: [], selectedId: "1" },
        { clips: [], selectedId: "1" },
      ),
    ).toBe(false);
    expect(history.canRedo).toBe(true);
    history.record(
      { clips: [], selectedId: "1" },
      { clips: [], selectedId: "new" },
    );
    expect(history.canRedo).toBe(false);
  });
});

describe("TCD exact coverage fixtures", () => {
  it("TC-023 checks adjacent intervals and nested union independently of tail gaps", () => {
    const adjacent = coverageIssues(
      [createClip(0, 10, table, "a"), createClip(10, 20, table, "b")],
      table,
    );
    expect(adjacent).toEqual([
      { type: "gap", startFrame: 20, endFrameExclusive: 40, clipIds: [] },
    ]);
    const nested = coverageIssues(
      [
        createClip(0, 20, table, "a"),
        createClip(5, 10, table, "b"),
        createClip(25, 30, table, "c"),
      ],
      table,
    );
    expect(nested).toEqual([
      {
        type: "overlap",
        startFrame: 5,
        endFrameExclusive: 10,
        clipIds: ["a", "b"],
      },
      { type: "gap", startFrame: 20, endFrameExclusive: 25, clipIds: [] },
      { type: "gap", startFrame: 30, endFrameExclusive: 40, clipIds: [] },
    ]);
  });
  it.each([200, 250, 300])(
    "TC-025 evaluates %sms equally for CFR and VFR",
    (duration) => {
      const cfrClip = createClip(0, duration / 50, table);
      const vfr = {
        timescale: 1000,
        frames: [
          { ptsTicks: 0, durationTicks: 70 },
          { ptsTicks: 70, durationTicks: duration - 70 },
        ],
      };
      const vfrClip = createClip(0, 2, vfr);
      expect(
        coverageIssues([cfrClip], table).some(
          (issue) => issue.type === "short",
        ),
      ).toBe(duration < 250);
      expect(
        coverageIssues([vfrClip], vfr).some((issue) => issue.type === "short"),
      ).toBe(duration < 250);
    },
  );
});
