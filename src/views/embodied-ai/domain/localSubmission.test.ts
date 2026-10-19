import { describe, expect, it, vi } from "vitest";
import { completeDraft, snapshot } from "./fixtures.test-helper";
import { submitLocalEpisode } from "./localSubmission";

/** 完整草稿必须先被显式确认才具备本地提交资格。 */
function ready() {
  const state = snapshot();
  const clip = completeDraft();
  clip.confirmedRevision = clip.editRevision;
  state.episodes[0]!.clips = [clip];
  return state;
}
describe("local Episode submission", () => {
  it("requires both task fields without writing an incomplete task", async () => {
    for (const field of ["name", "description"] as const) {
      const state = ready();
      state.task[field] = " ";
      const save = vi.fn(async () => true);
      expect(await submitLocalEpisode(state, "episode-a", save)).toBe("task");
      expect(save).not.toHaveBeenCalled();
    }
  });
  it("rejects absent, empty and unconfirmed clips", async () => {
    const state = ready();
    const save = vi.fn(async () => true);
    expect(await submitLocalEpisode(state, "missing", save)).toBe("clips");
    expect(await submitLocalEpisode(state, "episode-b", save)).toBe("clips");
    state.episodes[0]!.clips[0]!.confirmedRevision = null;
    expect(await submitLocalEpisode(state, "episode-a", save)).toBe("clips");
    expect(save).not.toHaveBeenCalled();
  });
  it("rechecks completeness and does not confirm invalid annotations", async () => {
    const state = ready();
    state.episodes[0]!.clips[0]!.reasoning = "";
    const save = vi.fn(async () => true);
    expect(await submitLocalEpisode(state, "episode-a", save)).toBe("clips");
    expect(save).not.toHaveBeenCalled();
  });
  it("waits for persistence and reports failures without a success result", async () => {
    const state = ready();
    const before = structuredClone(state);
    expect(
      await submitLocalEpisode(state, "episode-a", async () => false),
    ).toBe("saveFailed");
    await expect(
      submitLocalEpisode(state, "episode-a", async () => {
        throw new Error("disk");
      }),
    ).rejects.toThrow("disk");
    expect(state).toEqual(before);
  });
  it("submits only the current Episode and does not mutate or mark cloud status", async () => {
    const state = ready();
    const before = structuredClone(state);
    const save = vi.fn(async () => true);
    expect(await submitLocalEpisode(state, "episode-a", save)).toBe("saved");
    expect(save).toHaveBeenCalledTimes(1);
    expect(state).toEqual(before);
  });
});
