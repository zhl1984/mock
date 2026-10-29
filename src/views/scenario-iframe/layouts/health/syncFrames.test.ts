import { describe, expect, it } from "vitest";

import { readSyncedFrames } from "./syncFrames";

describe("readSyncedFrames", () => {
  it("returns frames only from a full sync payload", () => {
    const frames = [{ frameId: 1, objects: [] }];
    expect(readSyncedFrames({ action: "sync", frames })).toBe(frames);
    expect(readSyncedFrames({ action: "add", frames })).toBeUndefined();
    expect(readSyncedFrames({ action: "sync" })).toBeUndefined();
    expect(readSyncedFrames(null)).toBeUndefined();
  });
});
