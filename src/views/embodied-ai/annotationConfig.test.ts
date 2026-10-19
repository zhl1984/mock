import { describe, expect, it } from "vitest";
import { parseAnnotationConfig } from "./annotationConfig";
describe("annotation configuration", () => {
  it("normalizes strings and named enum options with default frequent actions", () => {
    expect(
      parseAnnotationConfig({
        actionNames: ["抓取", { value: "place", label: "放置" }],
        targetClasses: ["箱体"],
      }),
    ).toEqual({
      actionNames: [
        { value: "抓取", label: "抓取" },
        { value: "place", label: "放置" },
      ],
      targetClasses: [{ value: "箱体", label: "箱体" }],
      frequentActions: ["抓取", "place"],
    });
  });
  it.each([
    null,
    { actionNames: [], targetClasses: ["物体"] },
    { actionNames: ["抓取"], targetClasses: [] },
    { actionNames: ["抓取", " 抓取 "], targetClasses: ["物体"] },
    { actionNames: [{ value: "grasp", label: "" }], targetClasses: ["物体"] },
    {
      actionNames: ["抓取"],
      targetClasses: ["物体"],
      frequentActions: ["移动"],
    },
    {
      actionNames: ["抓取"],
      targetClasses: ["物体"],
      frequentActions: ["抓取", "抓取"],
    },
  ])("rejects invalid configuration %#", (value) => {
    expect(() => parseAnnotationConfig(value)).toThrow();
  });
});
