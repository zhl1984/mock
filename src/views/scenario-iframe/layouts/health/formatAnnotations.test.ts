import { describe, expect, it } from "vitest";

import type { ScenarioIframeAnnotationsResult } from "@/views/scenario-iframe/api";

import { formatHealthAnnotationResults } from "./formatAnnotations";

function result(
  list: unknown,
  patch: Partial<ScenarioIframeAnnotationsResult> = {},
): ScenarioIframeAnnotationsResult {
  return {
    itemId: 8,
    annotationResultId: 88,
    GLOBAL: [],
    scope: { targetTypes: ["GLOBAL", "FRAME"], frameIds: [] },
    FRAME: list as ScenarioIframeAnnotationsResult["FRAME"],
    ...patch,
  };
}

function object(
  patch: Record<string, unknown> = {},
  source: "HUMAN" | "MODEL" = "HUMAN",
) {
  return {
    id: 101,
    name: "肺结节 1",
    labelId: 9,
    labelAttributes: { "11": false, "12": 0, unknown: { nested: [1, 2] } },
    source,
    originObjectId: null,
    trackId: "object-a",
    reviewAction: "ADD",
    classAttributes: {
      frontObject: { annotationUID: "uid-a" },
      modelObject: {},
    },
    confidence: 1,
    createdBy: null,
    createdByName: null,
    createdAt: "",
    updatedAt: "",
    ...patch,
  };
}

describe("formatHealthAnnotationResults", () => {
  it("splits human frames from model geometry and keeps attribute values", () => {
    const formatted = formatHealthAnnotationResults(
      result([
        {
          frameId: 1,
          objects: [
            object({ classAttributes: { unsupported: true } }),
            object(
              {
                id: 90,
                labelId: 10,
                name: "结节1",
                labelAttributes: { "12": "123" },
                trackId: "2121212",
                originObjectId: null,
                reviewAction: null,
                classAttributes: {
                  modelObject: { type: "RectangleROI", points: [[1, 2, 3]] },
                  frontObject: {},
                },
              },
              "MODEL",
            ),
          ],
        },
      ]),
      "8",
    );

    expect(formatted.itemId).toBe("8");
    expect(formatted.annotationResultId).toBe("88");
    expect(formatted.frames).toEqual([
      {
        frameId: 1,
        objects: [
          expect.objectContaining({
            id: 101,
            labelAttributes: {
              "11": false,
              "12": 0,
              unknown: { nested: [1, 2] },
            },
            classAttributes: { unsupported: true },
          }),
        ],
      },
    ]);
    expect(formatted.list[0]?.model.objects[0]).toMatchObject({
      id: 90,
      labelId: 10,
      reviewAction: "ADD",
      classAttributes: {
        modelObject: { type: "RectangleROI", points: [[1, 2, 3]] },
      },
    });
  });

  it("keeps a delete tombstone without geometry", () => {
    const formatted = formatHealthAnnotationResults(
      result([
        {
          frameId: 1,
          objects: [
            object(),
            object({
              id: 102,
              reviewAction: "DELETE",
              classAttributes: null,
              originObjectId: 20,
            }),
          ],
        },
      ]),
      "8",
    );
    expect(formatted.frames[0]?.objects[1]).toMatchObject({
      id: 102,
      reviewAction: "DELETE",
      classAttributes: null,
      originObjectId: 20,
    });
  });

  it.each([
    result([], { itemId: 9 }),
    result([{ frameId: 1, objects: [object({ classAttributes: null })] }]),
    result([
      {
        frameId: 1,
        objects: [object(), { ...object({ id: 90 }), source: "OTHER" }],
      },
    ]),
    result([{ frameId: 1, objects: [object(), object()] }]),
    result([
      { frameId: 1, objects: [] },
      { frameId: 1, objects: [] },
    ]),
  ])("rejects a result that cannot be rendered %#", (data) => {
    expect(() => formatHealthAnnotationResults(data, "8")).toThrow();
  });
});
