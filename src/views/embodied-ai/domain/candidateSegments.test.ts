import { describe, expect, it } from "vitest";
import { candidateSegments, canSplitCandidate } from "./candidateSegments";
import { snapshot, completeDraft } from "./fixtures.test-helper";
import {
  exportAnnotationDocument,
  parseAnnotationDocument,
} from "../io/annotationDocument";
import { visibleVideoEpisodes } from "./videoIdentity";

describe("candidate action segments", () => {
  it("starts with a whole-video candidate without creating an annotation", () => {
    const episode = snapshot().episodes[0]!;
    expect(candidateSegments(episode)).toEqual([
      { startFrame: 0, endFrameExclusive: 40 },
    ]);
    expect(episode.clips).toEqual([]);
    expect(candidateSegments()).toEqual([]);
  });
  it("cuts without gaps or overlapping boundary frames and rejects duplicate/outer cuts", () => {
    const episode = snapshot().episodes[0]!;
    episode.splitFrames = [10, 25];
    expect(candidateSegments(episode)).toEqual([
      { startFrame: 0, endFrameExclusive: 10 },
      { startFrame: 10, endFrameExclusive: 25 },
      { startFrame: 25, endFrameExclusive: 40 },
    ]);
    for (const frame of [0, 10, 25, 40, -1, 1.5])
      expect(canSplitCandidate(episode, frame)).toBe(false);
    expect(canSplitCandidate(episode, 39)).toBe(true);
  });
  it("excludes created annotations from candidates", () => {
    const episode = snapshot().episodes[0]!;
    episode.splitFrames = [5, 20, 35];
    episode.clips = [completeDraft()];
    expect(candidateSegments(episode)).toEqual([
      { startFrame: 0, endFrameExclusive: 5 },
      { startFrame: 5, endFrameExclusive: 10 },
      { startFrame: 30, endFrameExclusive: 35 },
      { startFrame: 35, endFrameExclusive: 40 },
    ]);
    expect(canSplitCandidate(episode, 20)).toBe(false);
  });
  it("round-trips cuts in v2 and accepts older documents without cuts", () => {
    const value = snapshot();
    value.episodes[0]!.splitFrames = [10, 25];
    const document = exportAnnotationDocument(value, "episode-a");
    expect(
      parseAnnotationDocument(JSON.parse(JSON.stringify(document))).episode
        .splitFrames,
    ).toEqual([10, 25]);
    delete document.episode.splitFrames;
    expect(
      parseAnnotationDocument(document).episode.splitFrames,
    ).toBeUndefined();
    for (const cuts of [[0], [40], [2, 2], [1.5], [-1]]) {
      document.episode.splitFrames = cuts;
      expect(() => parseAnnotationDocument(document)).toThrow();
    }
  });
  it("keeps split work visible when folding empty duplicate imports", () => {
    const value = snapshot();
    value.episodes[1]!.splitFrames = [10];
    expect(visibleVideoEpisodes(value.episodes).map((e) => e.id)).toEqual([
      "episode-b",
    ]);
  });
});
