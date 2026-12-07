import { describe, expect, it } from "vitest";
import {
  formatCocoOutput,
  formatDetectionOutput,
  parseTrialTargets,
} from "./trial-targets";

describe("COCO trial output", () => {
  const sample = {
    name: "road.jpg",
    width: 756,
    height: 420,
    original: { width: 2000, height: 1000 },
  };

  it("keeps object attributes and image tags when converting normalized boxes", () => {
    const result = JSON.parse(
      formatCocoOutput(
        JSON.stringify({
          objects: [
            {
              label: "汽车",
              bbox: [200, 250, 600, 750],
              attributes: { color: "白色" },
            },
          ],
          tags: { lighting: "白天" },
          caption: "道路上有汽车",
        }),
        sample,
        1000,
      ),
    );
    expect(result.images).toEqual([
      {
        id: 1,
        file_name: "road.jpg",
        width: 2000,
        height: 1000,
        tags: { lighting: "白天" },
      },
    ]);
    expect(result.categories).toEqual([{ id: 1, name: "汽车" }]);
    expect(result.annotations).toEqual([
      {
        id: 1,
        image_id: 1,
        category_id: 1,
        bbox: [400, 250, 800, 500],
        area: 400000,
        iscrowd: 0,
        attributes: { color: "白色" },
      },
    ]);
    expect(result.captions).toEqual([
      { id: 1, image_id: 1, caption: "道路上有汽车" },
    ]);
  });

  it("links plain-text descriptions to an image without inventing boxes", () => {
    const result = JSON.parse(formatCocoOutput("一条道路", sample));
    expect(result.annotations).toEqual([]);
    expect(result.captions).toEqual([
      { id: 1, image_id: 1, caption: "一条道路" },
    ]);
  });

  it("recovers complete COCO annotations from truncated objects JSON instead of stuffing raw JSON into captions", () => {
    const truncated =
      '{"objects":[{"label":"人体","labelName":"人体1","bbox":[180,290,340,895],"score":0.95,"attributes":{"性别":"女性"}},{"label":"机动车","labelName":"机动车1","bbox":[400,500,700,900],"score":0.9,"attributes":{"车门状态":"关闭"}},{"label":"人体","labelName":"人体2","bbox":[10,20,30,40],"attributes":{"是否有手提物';
    const result = JSON.parse(formatCocoOutput(truncated, sample, 1000));
    expect(result.captions).toBeUndefined();
    expect(result.categories).toEqual([
      { id: 1, name: "人体" },
      { id: 2, name: "机动车" },
    ]);
    expect(result.annotations).toHaveLength(2);
    expect(result.annotations[0]).toMatchObject({
      id: 1,
      image_id: 1,
      category_id: 1,
      labelName: "人体1",
      bbox: [360, 290, 320, 605],
      iscrowd: 0,
    });
    expect(
      parseTrialTargets(truncated, { width: 756, height: 420 }, 1000),
    ).toHaveLength(2);
  });

  it("handles trailing commas and prose wrappers cleanly into COCO annotations and overlays", () => {
    const wrapped = [
      "以下是识别结果：",
      "```json",
      "{",
      '  "objects": [',
      '    { "label": "行人", "bbox": [100, 200, 300, 600], "attributes": { "性别": "男", }, },',
      "  ],",
      '  "tags": { "weather": "晴天", },',
      "}",
      "```",
      "已按要求输出。",
    ].join("\n");
    const result = JSON.parse(formatCocoOutput(wrapped, sample, 1000));
    expect(result.captions).toBeUndefined();
    expect(result.images[0]?.tags).toEqual({ weather: "晴天" });
    expect(result.categories).toEqual([{ id: 1, name: "行人" }]);
    expect(result.annotations).toEqual([
      {
        id: 1,
        image_id: 1,
        category_id: 1,
        bbox: [200, 200, 400, 400],
        area: 160000,
        iscrowd: 0,
        attributes: { 性别: "男" },
      },
    ]);
    expect(
      parseTrialTargets(wrapped, { width: 756, height: 420 }, 1000),
    ).toHaveLength(1);
  });

  it("unwraps double-encoded JSON strings into COCO annotations and categories", () => {
    const doubleEncoded = JSON.stringify(
      JSON.stringify({
        objects: [{ label: "小轿车", bbox: [100, 100, 500, 500] }],
        caption: "车辆画面",
      }),
    );
    const result = JSON.parse(formatCocoOutput(doubleEncoded, sample, 1000));
    expect(result.categories).toEqual([{ id: 1, name: "小轿车" }]);
    expect(result.annotations).toHaveLength(1);
    expect(result.captions).toEqual([
      { id: 1, image_id: 1, caption: "车辆画面" },
    ]);
  });
});

describe("detection trial output", () => {
  it("copies the canonical label and box values without extra fields", () => {
    const output = formatDetectionOutput(
      '```json\n[{"bbox_2d": 218, 100, 300, 423], "labelName": "人体", "bbox": [218,100,300,423], "score": 0.9}, {"label":"人脸","bbox_2d":[232,117,251,162]}]\n```',
    );
    expect(output).toBe(
      JSON.stringify(
        [
          { labelName: "人体", bbox: [218, 100, 300, 423] },
          { labelName: "人脸", bbox: [232, 117, 251, 162] },
        ],
        null,
        2,
      ),
    );
  });

  it("preserves an empty result and accepts a legacy objects wrapper", () => {
    expect(formatDetectionOutput("[]")).toBe("[]");
    expect(formatDetectionOutput('{"objects":[]}')).toBe("[]");
    expect(formatDetectionOutput("{}")).toBeUndefined();
  });

  it.each([
    '[{"labelName":"人体","bbox":[0,0,10,10]}',
    '[{"labelName":"人体","bbox":[0,0,10]}]',
    '[{"labelName":"人体","bbox":[0,0,"10",10]}]',
    '[{"labelName":"人体","bbox":[0,0,1e400,10]}]',
    '[{"labelName":" ","bbox":[0,0,10,10]}]',
    '[{"labelName":"人体","bbox":[0,0,10,10]},{}]',
  ])("rejects an incomplete or invalid result: %s", (output) => {
    expect(formatDetectionOutput(output)).toBeUndefined();
  });
});

describe("prompt trial targets", () => {
  it.each([
    { width: 756, height: 420 },
    { width: 392, height: 756 },
  ])("uses the same grid for a structured result at %j", (input) => {
    const output = JSON.stringify({
      caption: "一辆汽车",
      objects: [
        {
          label: "汽车",
          bbox_2d: [200, 250, 600, 750],
          attributes: { 颜色: "白色" },
        },
        { label: "边缘", bbox: [900, 800, 1000, 1000] },
      ],
    });
    const boxes = parseTrialTargets(output, input, 1000);
    expect(boxes).toHaveLength(2);
    expect(boxes[0]).toMatchObject({
      label: "汽车",
      attributes: [["颜色", "白色"]],
      style: { left: "20%", top: "25%", width: "40%", height: "50%" },
    });
    expect(boxes[1]?.style).toEqual({
      left: "90%",
      top: "80%",
      width: "10%",
      height: "20%",
    });
  });

  it("maps the demo model's normalized face box to the original image preview", () => {
    // A 16:9 original is sent as a 756×420 request, then shown at its original ratio.
    const input = { width: 756, height: 420 };
    const output = formatDetectionOutput(
      '[{"labelName":"人脸","bbox":[232,117,251,162]},{"labelName":"人体","bbox":[932,820,1000,1000]}]',
      { ...input, grid: 1000 },
    );
    expect(output).toBeDefined();
    const boxes = parseTrialTargets(output ?? "", input);
    expect(boxes).toHaveLength(2);
    const face = boxes[0]!.style;
    expect(parseFloat(face.left)).toBeCloseTo(23.2);
    expect(parseFloat(face.top)).toBeCloseTo(11.7);
    expect(parseFloat(face.width)).toBeCloseTo(1.9);
    expect(parseFloat(face.height)).toBeCloseTo(4.5);
    const edge = boxes[1]!.style;
    expect(parseFloat(edge.left) + parseFloat(edge.width)).toBeCloseTo(100);
    expect(parseFloat(edge.top) + parseFloat(edge.height)).toBeCloseTo(100);
  });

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
