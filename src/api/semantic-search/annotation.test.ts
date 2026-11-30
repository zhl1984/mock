import { expect, it, vi } from "vitest";
const api = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock("./remote", () => ({ remoteRequest: api.request }));
import {
  ROAD_TAG_KEYS,
  annotateSearchImage,
  isImageAnnotation,
} from "./annotation";
const result = {
  sampleId: "a",
  model: "deployment-selected-vision-model",
  revision: "v",
  schemaVersion: "road-v1",
  width: 100,
  height: 50,
  caption: "道路上可见汽车",
  tags: Object.fromEntries(ROAD_TAG_KEYS.map((key) => [key, "不确定"])),
  objects: [{ id: "box", label: "car", bbox: [10, 10, 30, 30], score: 0.8 }],
};
it("checks all 18 fields, coordinates, identity and uncalibrated score shape", async () => {
  expect(isImageAnnotation(result)).toBe(true);
  for (const invalid of [
    null,
    { ...result, tags: {} },
    { ...result, model: "" },
    { ...result, model: "   " },
    { ...result, model: undefined },
    { ...result, objects: [{ ...result.objects[0], bbox: [-1, 0, 30, 30] }] },
    { ...result, objects: [{ ...result.objects[0], score: 2 }] },
  ])
    expect(isImageAnnotation(invalid)).toBe(false);
  api.request.mockResolvedValue(result);
  const request = { userId: "u", searchId: "s", taskId: "t", sampleId: "a" };
  await expect(annotateSearchImage(request)).resolves.toEqual(result);
  expect(api.request).toHaveBeenLastCalledWith(
    "POST",
    "/multimodal/annotate",
    request,
    { timeout: 660000 },
  );
  api.request.mockResolvedValue({ ...result, sampleId: "other" });
  await expect(annotateSearchImage(request)).rejects.toThrow();
});

it("accepts explicit section failures without hiding valid content, but rejects malformed partial results", async () => {
  const partial = {
    ...result,
    objects: [],
    sectionErrors: { objects: "模型目标检测列表无效" },
  };
  expect(isImageAnnotation(partial)).toBe(true);
  api.request.mockResolvedValue(partial);
  await expect(
    annotateSearchImage({
      userId: "u",
      searchId: "s",
      taskId: "t",
      sampleId: "a",
    }),
  ).resolves.toEqual(partial);
  expect(
    isImageAnnotation({
      ...result,
      tags: {},
      sectionErrors: { tags: "标签无效" },
    }),
  ).toBe(true);
  expect(
    isImageAnnotation({
      ...result,
      caption: "",
      sectionErrors: { caption: "描述无效" },
    }),
  ).toBe(true);
  for (const invalid of [
    { ...partial, objects: result.objects },
    { ...partial, tags: {} },
    { ...partial, sectionErrors: { objects: "" } },
    { ...partial, sectionErrors: { unknown: "错误" } },
    {
      ...partial,
      tags: {},
      caption: "",
      sectionErrors: { objects: "错误", caption: "错误", tags: "错误" },
    },
  ])
    expect(isImageAnnotation(invalid)).toBe(false);
});
