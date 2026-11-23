import { describe, expect, it } from "vitest";
import {
  getImageAnnotationAiModels,
  runImageAnnotationAi,
} from "./image-annotation-ai";
import {
  useMockFileStorage,
  writeTestMockRecord,
} from "@/test/mock-file-storage";

useMockFileStorage();
describe("2D AI 模拟标注", () => {
  it("模型与阈值决定结果，边界有效并保留 AI 来源", async () => {
    const models = await getImageAnnotationAiModels();
    expect(models.map((model) => model.name)).toEqual([
      "YOLOv8",
      "YOLOv11",
      "Faster R-CNN",
      "RetinaNet",
    ]);
    for (const model of models) {
      const results = await runImageAnnotationAi({
        modelId: model.id,
        confidence: 0.5,
      });
      expect(results.length).toBeGreaterThan(0);
      expect(
        results.every((result) => model.labels?.includes(result.label)),
      ).toBe(true);
    }
    const run = (confidence: number) =>
      runImageAnnotationAi({ modelId: models[0]!.id, confidence });
    expect(await run(0)).toHaveLength(3);
    expect(await run(0.81)).toHaveLength(2);
    expect(await run(1)).toEqual([]);
    expect(
      await runImageAnnotationAi({ modelId: models[1]!.id, confidence: 0.5 }),
    ).toMatchObject([
      { label: "公交车", isAiSuggestion: true },
      { label: "卡车", isAiSuggestion: true },
    ]);
    await expect(run(-0.01)).rejects.toThrow();
    await expect(run(NaN)).rejects.toThrow();
    await expect(run(1.01)).rejects.toThrow();
    await expect(
      runImageAnnotationAi({ modelId: "missing", confidence: 0.5 }),
    ).rejects.toThrow();
  });
  it("损坏的框不能进入画布，不用默认结果掩盖文件错误", async () => {
    await writeTestMockRecord("image-annotation-ai-v1", {
      models: [
        {
          id: "broken",
          name: "broken",
          detections: [
            {
              label: "小轿车",
              confidence: 0.9,
              x: 99,
              y: 10,
              width: 10,
              height: 10,
            },
          ],
        },
      ],
    });
    await expect(getImageAnnotationAiModels()).rejects.toThrow(
      "Invalid mock data",
    );
  });
});
