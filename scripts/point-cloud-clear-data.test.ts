// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import {
  clearDemoTaskData,
  getInitialDemoUrl,
} from "../point-cloud-designer/src/common/clearDemoData";
import { annotationStorageKey } from "../point-cloud-designer/src/common/demoStore";
import { qcCommentsStorageKey } from "../point-cloud-designer/src/common/qcComments";
import type { IDemoClip } from "../point-cloud-designer/src/common/demoTypes";

/** Use isolated storage so reset tests cannot touch browser drafts or login state. */
function createStorage(initial: Record<string, string> = {}): Storage {
  const values = new Map(Object.entries(initial));
  return {
    get length() {
      return values.size;
    },
    getItem(key) {
      return values.get(key) ?? null;
    },
    setItem(key, value) {
      values.set(key, value);
    },
    removeItem(key) {
      values.delete(key);
    },
    clear() {
      values.clear();
    },
    key(index) {
      return [...values.keys()][index] ?? null;
    },
  };
}

/** Provide a real manifest-shaped sample for both task profiles. */
function clip(id: string, frameIds: string[]): IDemoClip {
  return {
    id,
    name: id,
    frames: frameIds.map((frameId, index) => ({
      id: frameId,
      name: frameId,
      timestamp: index,
      pcd: `/points/${frameId}.pcd`,
    })),
  };
}

const emptyBundle = { objectsMap: {}, classificationMap: {}, frameFlags: {} };

describe("point-cloud task reset", () => {
  it("persists empty results for all samples and both task profiles while preserving unrelated data", () => {
    const storage = createStorage({
      "platform-auth": "login-session",
      "car-demo-annotations-v1": "other-dataset",
      "car-demo-stack-mode": "1",
      "car-demo-roi-v1": "custom-range",
      [annotationStorageKey("trial", "sample-a")]: "saved-objects",
      [qcCommentsStorageKey("trial", "sample-a")]: "review-comments",
    });
    clearDemoTaskData(storage, "trial", [
      clip("sample-a", ["a0", "a1"]),
      clip("sample-b", ["b0"]),
    ]);
    for (const id of [
      "sample-a",
      "sample-a__a0",
      "sample-a__a1",
      "sample-b",
      "sample-b__b0",
    ]) {
      expect(
        JSON.parse(storage.getItem(annotationStorageKey("trial", id))!),
      ).toEqual(emptyBundle);
      expect(storage.getItem(qcCommentsStorageKey("trial", id))).toBe("[]");
    }
    expect(storage.getItem("car-demo-stack-mode")).toBeNull();
    expect(storage.getItem("car-demo-roi-v1")).toBeNull();
    expect(storage.getItem("platform-auth")).toBe("login-session");
    expect(storage.getItem("car-demo-annotations-v1")).toBe("other-dataset");
  });

  it("clears original sequences when reset starts from a derived single-frame task", () => {
    const storage = createStorage();
    clearDemoTaskData(storage, "trial", [
      clip("sample-a__a0", ["a0"]),
      clip("sample-a__a1", ["a1"]),
    ]);
    for (const id of ["sample-a", "sample-a__a0", "sample-a__a1"]) {
      expect(
        JSON.parse(storage.getItem(annotationStorageKey("trial", id))!),
      ).toEqual(emptyBundle);
    }
  });

  it("rolls back earlier writes if saving the reset fails", () => {
    const initial = {
      [annotationStorageKey("trial", "sample-a")]: "saved-objects",
      [qcCommentsStorageKey("trial", "sample-a")]: "comments",
      "car-demo-stack-mode": "1",
    };
    const storage = createStorage(initial);
    const write = storage.setItem.bind(storage);
    vi.spyOn(storage, "setItem")
      .mockImplementationOnce(write)
      .mockImplementationOnce(() => {
        throw new Error("quota exceeded");
      });
    expect(() =>
      clearDemoTaskData(storage, "trial", [clip("sample-a", ["a0", "a1"])]),
    ).toThrow("quota exceeded");
    expect(storage.length).toBe(Object.keys(initial).length);
    for (const [key, value] of Object.entries(initial))
      expect(storage.getItem(key)).toBe(value);
  });

  it("returns to the first sample while preserving task and mode in normal and hash queries", () => {
    const url = new URL(
      getInitialDemoUrl(
        "https://example.test/point-cloud-designer/?clip=2&dataset=trial&taskType=4d#/?mode=qc&clipIndex=1",
      ),
    );
    expect(url.searchParams.has("clip")).toBe(false);
    expect(url.searchParams.get("dataset")).toBe("trial");
    expect(url.searchParams.get("taskType")).toBe("4d");
    expect(url.hash).toBe("#/?mode=qc");
  });
});
