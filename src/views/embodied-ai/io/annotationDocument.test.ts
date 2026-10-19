import { describe, expect, it } from "vitest";
import { confirmClip } from "../domain/clips";
import {
  completeDraft,
  config,
  snapshot,
  table,
} from "../domain/fixtures.test-helper";
import {
  exportAnnotationDocument,
  parseAnnotationDocument,
} from "./annotationDocument";
import { applyImport, inspectImport } from "./importPlan";

/** 测试构造完整 v2，不将该合成元数据用于真实视频精度证明。 */
function documentFixture() {
  const state = snapshot();
  state.episodes[0]!.clips = [
    confirmClip(completeDraft(), table, config),
    { ...completeDraft("none"), targetMode: "none", targets: [] },
    { ...completeDraft("draft"), keyframe: null, targets: [] },
  ];
  return exportAnnotationDocument(
    state,
    "episode-a",
    new Date("2026-09-21T00:00:00Z"),
  );
}

describe("v2 document contract", () => {
  it("round-trips multiple targets, explicit none and incomplete drafts", () => {
    const document = documentFixture();
    const restored = parseAnnotationDocument(
      JSON.parse(JSON.stringify(document)),
    );
    expect(restored).toEqual(document);
    expect(
      restored.episode.clips.map((clip) => clip.confirmedRevision),
    ).toEqual([0, null, null]);
    expect(JSON.stringify(restored)).not.toContain("episode-b");
    expect(restored.task).not.toHaveProperty("episodeIds");
    expect(restored.task).not.toHaveProperty("revision");
  });
  it.each([
    "version",
    "duplicateClip",
    "duplicateTarget",
    "taskReference",
    "range",
    "unsafeTicks",
    "box",
    "keyframe",
    "path",
  ])("rejects malformed %s before application", (kind) => {
    const document = documentFixture();
    const clip = document.episode.clips[0]!;
    const value: Record<string, unknown> = document as unknown as Record<
      string,
      unknown
    >;
    if (kind === "version") value.schemaVersion = 9;
    if (kind === "duplicateClip")
      document.episode.clips.push(structuredClone(clip));
    if (kind === "duplicateTarget")
      clip.targets.push(structuredClone(clip.targets[0]!));
    if (kind === "taskReference") document.episode.taskId = "wrong";
    if (kind === "range") clip.endFrameExclusive = 999;
    if (kind === "unsafeTicks")
      document.episode.media.frameTable.frames[0]!.durationTicks =
        Number.MAX_SAFE_INTEGER + 1;
    if (kind === "box") clip.targets[0]!.bbox = [0.9, 0, 0.2, 1];
    if (kind === "keyframe") clip.keyframe!.ptsTicks++;
    if (kind === "path") document.episode.media.fileName = "/private/video.mp4";
    expect(() => parseAnnotationDocument(document)).toThrow();
  });
  it("retains invalid enums as a draft and never trusts external completion flags", () => {
    const document = documentFixture();
    document.episode.clips[0]!.actionValue = "removed";
    const parsed = parseAnnotationDocument(document);
    expect(parsed.episode.clips[0]!.actionValue).toBe("removed");
    expect(parsed.episode.clips[0]!.confirmedRevision).toBeNull();
    expect(document.episode.clips[0]!.confirmedRevision).toBe(0);
  });
  it("export reflects unsaved edits without changing original revision", () => {
    const state = snapshot();
    state.task.name = "not persisted";
    state.episodes[0]!.clips = [completeDraft()];
    const before = structuredClone(state);
    expect(exportAnnotationDocument(state, "episode-a").task.name).toBe(
      "not persisted",
    );
    expect(state).toEqual(before);
    expect(() => exportAnnotationDocument(state, "missing")).toThrow();
  });
  it("never interprets old 30Hz single-target files as v2 source frames", () => {
    expect(() =>
      parseAnnotationDocument({ schemaVersion: 1, episode: { fps: 30 } }),
    ).toThrow(/legacy/);
  });
});

describe("import conflict protection", () => {
  it("requires explicit replacement and leaves other episodes untouched", () => {
    const state = snapshot();
    const document = documentFixture();
    expect(inspectImport(document, state)).toBe("replace-episode");
    expect(() => applyImport(document, state, "normal")).toThrow();
    expect(state.episodes[0]!.clips).toEqual([]);
    const changed = applyImport(document, state, "replace");
    expect(changed.episodes[0]!.clips).toEqual(document.episode.clips);
    expect(changed.episodes[1]).toEqual(state.episodes[1]);
    expect(changed.task.revision).toBe(1);
  });
  it("isolates shared task conflicts rather than changing existing configuration", () => {
    const state = snapshot();
    const document = documentFixture();
    document.task.name = "conflict";
    expect(inspectImport(document, state)).toBe("task-conflict");
    expect(() => applyImport(document, state, "replace")).toThrow();
    let id = 0;
    const imported = applyImport(
      document,
      state,
      "independent",
      () => `independent-${++id}`,
    );
    expect(imported.task.id).not.toBe(state.task.id);
    expect(imported.episodes[0]!.taskId).toBe(imported.task.id);
    expect(state.task.name).toBe("Task A");
  });
});
