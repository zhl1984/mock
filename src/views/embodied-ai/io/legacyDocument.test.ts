import { describe, expect, it } from "vitest";
import { snapshot } from "../domain/fixtures.test-helper";
import { parseLegacyDocument, migrateLegacyDocument } from "./legacyDocument";
import {
  exportAnnotationDocument,
  parseAnnotationDocument,
} from "./annotationDocument";
import { applyImport } from "./importPlan";
const legacy = {
  schemaVersion: 1,
  task: { name: "old", description: "review" },
  episode: { id: "old-episode" },
  config: { actionNames: ["pick"], targetClasses: ["cup"] },
  clips: [
    {
      id: "old-clip",
      label: "pick",
      start: 0.12,
      end: 0.49,
      reasoning: "pick cup",
      status: "completed",
      target: {
        className: "cup",
        name: "cup",
        keyframe: 0.3,
        bbox: [0.1, 0.1, 0.2, 0.2],
      },
    },
  ],
};
describe("explicit legacy review", () => {
  it("maps seconds through the selected real table but never carries old confirmation or boxes", () => {
    const migrated = migrateLegacyDocument(
      parseLegacyDocument(legacy),
      snapshot().episodes[0]!,
    );
    const clip = migrated.episodes[0]!.clips[0]!;
    expect([clip.startFrame, clip.endFrameExclusive]).toEqual([2, 10]);
    expect(clip.keyframe).toBeNull();
    expect(clip.confirmedRevision).toBeNull();
    expect(clip.targets[0]).toMatchObject({
      name: "cup",
      classValue: "cup",
      bbox: null,
    });
    expect(
      parseAnnotationDocument(
        exportAnnotationDocument(migrated, migrated.episodes[0]!.id),
      ).episode.source,
    ).toEqual({
      taskId: "old-episode",
      episodeId: "old-episode",
      schemaVersion: 1,
    });
    expect(legacy.clips[0]!.target.bbox).toEqual([0.1, 0.1, 0.2, 0.2]);
  });
  it("rejects invalid structures and out-of-video ranges without changing source", () => {
    expect(() =>
      parseLegacyDocument({ ...legacy, schemaVersion: 3 }),
    ).toThrow();
    expect(() =>
      parseLegacyDocument({
        ...legacy,
        clips: [{ ...legacy.clips[0], start: -1 }],
      }),
    ).toThrow();
    const parsed = parseLegacyDocument(legacy);
    parsed.clips[0]!.end = 99;
    const source = snapshot().episodes[0]!;
    expect(() => migrateLegacyDocument(parsed, source)).toThrow();
    expect(source.clips).toEqual([]);
  });
  it("retains original provenance after independent v2 import and export", () => {
    const data = snapshot(),
      doc = exportAnnotationDocument(data, "episode-a");
    const copy = applyImport(doc, data, "independent");
    expect(copy.task.id).not.toBe(data.task.id);
    expect(
      exportAnnotationDocument(copy, copy.episodes[0]!.id).episode.source,
    ).toEqual({ taskId: "task-a", episodeId: "episode-a", schemaVersion: 2 });
  });
});
