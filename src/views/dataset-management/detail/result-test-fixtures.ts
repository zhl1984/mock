import type { DatasetAnnotationResult } from "@/api/dataset-annotations";

/** 每条数据都是正式版本；配置映射不应改变其大模型来源。 */
export function publishedResult(
  id: string,
  projectCode = "P1",
  version = 1,
  publishedAt = "2026-11-16T09:00:00Z",
): DatasetAnnotationResult {
  return {
    id,
    sourceType: "llm",
    projectCode,
    projectName: projectCode,
    version,
    publishedAt,
    datasetId: 12,
    sampleId: "7",
    sample: {
      id: "7",
      name: "7.jpg",
      imageUrl: "/7.jpg",
      imageWidth: 800,
      imageHeight: 600,
    },
    result: {
      raw: { label: id },
      current: { label: id },
      objects: [
        {
          id: "object",
          label: id,
          mappedLabel: "模板类别",
          bbox: [10, 20, 100, 120],
          score: null,
          geometry: "rectangle",
          attributes: { color: "red" },
        },
      ],
      tags: { weather: "sunny" },
      caption: id,
      history: [],
    },
  };
}
