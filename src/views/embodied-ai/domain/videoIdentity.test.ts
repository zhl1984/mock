import { describe, expect, it } from "vitest";
import { completeDraft, snapshot } from "./fixtures.test-helper";
import { reusableVideoEpisode, visibleVideoEpisodes } from "./videoIdentity";

describe("duplicate local videos", () => {
  it("collapses empty duplicate content without changing stored records", () => {
    const state = snapshot();
    const before = structuredClone(state);
    expect(visibleVideoEpisodes(state.episodes).map((e) => e.id)).toEqual([
      "episode-a",
    ]);
    expect(state).toEqual(before);
  });
  it("prefers an annotated record over empty historical copies", () => {
    const state = snapshot();
    state.episodes[1]!.clips = [completeDraft()];
    expect(visibleVideoEpisodes(state.episodes).map((e) => e.id)).toEqual([
      "episode-b",
    ]);
    expect(
      reusableVideoEpisode(
        state.episodes,
        state.episodes[0]!.media,
        "episode-a",
      )?.id,
    ).toBe("episode-b");
  });
  it("keeps every annotated copy and reuses the selected one", () => {
    const state = snapshot();
    state.episodes.forEach((e) => {
      e.clips = [completeDraft(e.id)];
    });
    expect(visibleVideoEpisodes(state.episodes)).toHaveLength(2);
    expect(
      reusableVideoEpisode(
        state.episodes,
        state.episodes[0]!.media,
        "episode-b",
      )?.id,
    ).toBe("episode-b");
  });
  it("does not mistake the same filename for the same video", () => {
    const state = snapshot();
    state.episodes[1]!.media.fingerprint = "b".repeat(64);
    state.episodes[1]!.name = state.episodes[0]!.name;
    expect(visibleVideoEpisodes(state.episodes)).toHaveLength(2);
    expect(
      reusableVideoEpisode(
        state.episodes,
        { ...state.episodes[0]!.media, fingerprint: "c".repeat(64) },
        "episode-a",
      ),
    ).toBeUndefined();
  });
  it("recognizes renamed copies but keeps different byte sizes separate", () => {
    const state = snapshot();
    expect(
      reusableVideoEpisode(
        state.episodes,
        {
          ...state.episodes[0]!.media,
          fileName: "renamed.mp4",
          lastModified: 999,
        },
        "episode-a",
      )?.id,
    ).toBe("episode-a");
    state.episodes[1]!.media.size++;
    expect(visibleVideoEpisodes(state.episodes)).toHaveLength(2);
  });
});
