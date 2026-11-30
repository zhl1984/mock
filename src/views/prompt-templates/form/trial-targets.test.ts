import { describe, expect, it } from "vitest";
import { parseTrialTargets } from "./trial-targets";

describe("prompt trial targets", () => {
  it("maps valid boxes in fenced JSON and skips reversed and out-of-bounds boxes", () => {
    const output =
      "```json\n" +
      JSON.stringify({
        objects: [
          {
            label: "汽车",
            bbox: [20, 10, 100, 60],
            attributes: { 颜色: "红色" },
          },
          { bbox: [30, 20, 10, 50] },
          { bbox: [0, 0, 201, 80] },
        ],
      }) +
      "\n```";
    expect(parseTrialTargets(output, { width: 200, height: 100 })).toEqual([
      {
        label: "汽车",
        attributes: [["颜色", "红色"]],
        style: { left: "10%", top: "10%", width: "40%", height: "50%" },
      },
    ]);
  });

  it("leaves descriptive output without overlay boxes", () => {
    expect(
      parseTrialTargets("路上有一辆车", { width: 200, height: 100 }),
    ).toEqual([]);
  });
});
