import {
  useMockFileStorage,
  writeTestMockRecord,
} from "@/test/mock-file-storage";
useMockFileStorage();
import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDatasetAnnotationResults } from "./dataset-annotations";
import { getLlmPublishedResults } from "./llm-image-project";
import {
  getLlmDesignSamples,
  getLlmVideoDesignSamples,
} from "./llm-image-project/demo-dataset";
import {
  MULTI_SOURCE_DEMO_DATASET_ID,
  MULTI_SOURCE_DEMO_SAMPLE_ID,
  getMultiSourceDemoSamples,
} from "./multi-source-demo-dataset";
vi.mock("./llm-image-project", () => ({
  getLlmPublishedResults: vi.fn(async () => []),
}));
beforeEach(() => setActivePinia(createPinia()));

describe("数据集样本多来源标注API", () => {
  it("仅保留已有大模型标注，其他来源和未生成样本不补造结果", async () => {
    const samples = getLlmDesignSamples(1, 20).list;
    const first = await getDatasetAnnotationResults(
      920011,
      String(samples[0]!.id),
    );
    expect(first).toHaveLength(1);
    expect(first[0]?.sourceType).toBe("llm");
    expect(first[0]?.sample.imageUrl).toBe(samples[0]!.imagePath);
    expect(first[0]?.result.caption).not.toContain("复核后保留");
    expect(first[0]?.version).toBe(1);
    expect(
      await getDatasetAnnotationResults(920011, String(samples[19]!.id)),
    ).toEqual([]);
    const frame = getLlmVideoDesignSamples(1, 20).list[0]!;
    expect(await getDatasetAnnotationResults(920012, String(frame.id))).toEqual(
      [],
    );
  });
  it("不混入另一素材或真实数据集，不自动发布模型任务", async () => {
    expect(await getDatasetAnnotationResults(920011, "missing")).toEqual([]);
    expect(await getDatasetAnnotationResults(1, "9200100")).toEqual([]);
    expect(getLlmPublishedResults).toHaveBeenCalledWith(1, "9200100");
  });
  it("有效空记录不重建，损坏存储直接报错", async () => {
    await writeTestMockRecord("dataset-annotation-results-v1", { results: [] });
    expect(await getDatasetAnnotationResults(920011, "9200100")).toEqual([]);
    await writeTestMockRecord("dataset-annotation-results-v1", {
      results: [{ sourceType: "invalid" }],
    });
    await expect(
      getDatasetAnnotationResults(920011, "9200100"),
    ).rejects.toThrow("Invalid mock data");
  });
  it("返回既有样本原文，修改返回值不污染下次读取", async () => {
    const first = (await getDatasetAnnotationResults(920011, "9200100"))[0]!;
    const original = structuredClone(first.result);
    first.result.caption = "临时改动";
    expect(
      (await getDatasetAnnotationResults(920011, "9200100"))[0]?.result,
    ).toEqual(original);
  });
  it("单样本 2D 多来源演示数据集返回标签模板、COCO 与大模型三类独立标注", async () => {
    const samplePage = getMultiSourceDemoSamples(
      MULTI_SOURCE_DEMO_DATASET_ID,
      1,
      20,
    );
    expect(samplePage?.total).toBe(1);
    expect(samplePage?.list[0]?.id).toBe(MULTI_SOURCE_DEMO_SAMPLE_ID);
    const records = await getDatasetAnnotationResults(
      MULTI_SOURCE_DEMO_DATASET_ID,
      String(MULTI_SOURCE_DEMO_SAMPLE_ID),
    );
    expect(records.map((item) => item.sourceType)).toEqual([
      "template",
      "coco",
      "llm",
    ]);
    expect(records.every((item) => item.result.objects.length > 0)).toBe(true);
    expect(
      records.every(
        (item) => item.sample.imageUrl === samplePage?.list[0]?.imagePath,
      ),
    ).toBe(true);
  });
});
