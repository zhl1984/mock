import { describe, expect, it } from "vitest";
import { getPointCloudAiModels, runPointCloudAi } from "./point-cloud-ai";
import {
  useMockFileStorage,
  writeTestMockRecord,
} from "@/test/mock-file-storage";

useMockFileStorage();
describe("点云单帧预标注模型", () => {
  it("模型与阈值筛选候选，边界有效，返回值独立", async () => {
    const models = await getPointCloudAiModels();
    expect(models).toHaveLength(2);
    const request = { modelId: models[0]!.id, confidence: 0.5 };
    const result = await runPointCloudAi(request);
    expect(result).toHaveLength(2);
    result[0]!.position[0] = 999;
    expect((await runPointCloudAi(request))[0]!.position[0]).not.toBe(999);
    expect(await runPointCloudAi({ ...request, confidence: 1 })).toEqual([]);
    expect(
      await runPointCloudAi({ modelId: models[1]!.id, confidence: 0.5 }),
    ).toHaveLength(3);
    for (const confidence of [-1, 1.1, NaN]) {
      await expect(
        runPointCloudAi({ ...request, confidence }),
      ).rejects.toThrow();
    }
    await expect(
      runPointCloudAi({ ...request, modelId: "unknown" }),
    ).rejects.toThrow();
  });
  it("损坏几何不能写入画布", async () => {
    await writeTestMockRecord("point-cloud-ai-v1", {
      models: [
        {
          id: "bad",
          name: "bad",
          detections: [
            {
              classId: "car",
              confidence: 0.9,
              position: [1, 2],
              size: [4, 2, -1],
              yaw: 0,
            },
          ],
        },
      ],
    });
    await expect(getPointCloudAiModels()).rejects.toThrow("Invalid mock data");
  });
});
