import { expect, it } from "vitest";
import { annotateSearchImage, isImageAnnotation } from "./annotation";
import { searchImages } from "./seed";
/** 内置图像推理样例需满足业务坐标、标签和身份契约。 */
it("本地图文结果合法，未知样本明确失败", async () => {
  const request = {
    userId: "1",
    searchId: "preview",
    taskId: "mock-task",
    sampleId: searchImages[0]!.id,
  };
  const result = await annotateSearchImage(request);
  expect(isImageAnnotation(result)).toBe(true);
  expect(result.model).toContain("mock");
  expect(isImageAnnotation({ ...result, tags: {} })).toBe(false);
  expect(
    isImageAnnotation({
      ...result,
      objects: [{ ...result.objects[0], bbox: [-1, 0, 3, 3] }],
    }),
  ).toBe(false);
  await expect(
    annotateSearchImage({ ...request, sampleId: "missing" }),
  ).rejects.toThrow();
});
