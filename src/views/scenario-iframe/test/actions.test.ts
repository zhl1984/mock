import { describe, expect, it } from "vitest";
import { validateCollection } from "./actions";

// 必需面板不接受握手时，SDK 会跳过；宿主必须识别遗漏而不是误报成功。
describe("workbench collection validation", () => {
  it("rejects missing participants even when another participant succeeds", () => {
    expect(() =>
      validateCollection(
        [
          {
            iframeId: 0,
            platformType: "label",
            status: true,
            message: "",
            data: { FRAME: [] },
          },
        ],
        [0, 1],
      ),
    ).toThrow();
  });
  it("accepts explicit empty partitions but rejects malformed partitions", () => {
    expect(() =>
      validateCollection(
        [
          {
            iframeId: 0,
            platformType: "label",
            status: true,
            message: "",
            data: { FRAME: [] },
          },
        ],
        [0],
      ),
    ).not.toThrow();
    expect(() =>
      validateCollection(
        [
          {
            iframeId: 0,
            platformType: "label",
            status: true,
            message: "",
            data: { FRAME: null },
          },
        ],
        [0],
      ),
    ).toThrow();
  });
  it("does not hide a business validation failure", () => {
    expect(() =>
      validateCollection(
        [
          {
            iframeId: 0,
            platformType: "object",
            status: false,
            message: "pending",
          },
        ],
        [0],
      ),
    ).toThrow("pending");
    expect(() => validateCollection([], [])).toThrow();
  });
});
