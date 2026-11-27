import images from "@/mock/semantic-search/images.json";
import type {
  AnnotationSource,
  SearchImage,
  SearchState,
} from "@/api/semantic-search/types";
export const searchImages: SearchImage[] = images;
// 示例数据与真实数据集ID隔离，避免覆盖已有生产条目。
const ids = searchImages.map((image) => image.id);
export const initialSearchState: SearchState = {
  schema: 1,
  datasets: [
    {
      id: 910001,
      name: "道路驾驶图像样例集",
      description: "城市道路、高速与路口的公开RGB图像",
      sceneIds: [1],
      autoVector: true,
      sampleIds: ids.slice(0, 24),
      vectorIds: ids.slice(0, 24),
      vectorState: "ready",
      source: "example",
      createdAt: "2026-11-04T08:00:00.000Z",
      imported: 24,
      failed: 0,
      inherited: {},
    },
    {
      id: 910002,
      name: "道路补充样例集",
      description: "包含重复来源及夜间图像，供联合检索演示",
      sceneIds: [1, 4],
      autoVector: false,
      sampleIds: ids.slice(12),
      vectorIds: ids.slice(12, 32),
      vectorState: "partial",
      source: "example",
      createdAt: "2026-11-04T08:10:00.000Z",
      imported: 24,
      failed: 4,
      inherited: {},
    },
    {
      id: 910003,
      name: "待建向量样例集",
      description: "数据已导入，可普通标注，尚未生成检索向量",
      sceneIds: [1],
      autoVector: false,
      sampleIds: ids.slice(0, 12),
      vectorIds: [],
      vectorState: "none",
      source: "example",
      createdAt: "2026-11-04T08:20:00.000Z",
      imported: 12,
      failed: 0,
      inherited: {},
    },
  ],
  candidates: [],
  histories: [],
  settings: {
    endpoint: "mock://semantic-search/vector",
    model: "Qwen3-VL-Embedding-2B · 9f2f7e7",
    threshold: 0.6,
    historyDays: 30,
    connections: [
      {
        id: "connection-1",
        name: "平台图片存储（样例）",
        endpoint: "",
        bucket: "annotation-images",
        prefix: "road-images/",
        enabled: true,
      },
    ],
  },
};
/** 只供审核结果选择交互；不将这些设计框当作真实项目已审核标注。 */
export const annotationSources: AnnotationSource[] = searchImages
  .slice(0, 18)
  .flatMap((image, index) => [
    {
      id: `annotation-${index}-a`,
      sampleId: image.id,
      projectId: "search-demo-project-a",
      projectName: "道路目标标注演示项目",
      templateId: "0001",
      status: "passed" as const,
      compatible: true,
      labels: [{ category: "vehicle", box: [0.3, 0.35, 0.25, 0.3] }],
    },
    {
      id: `annotation-${index}-b`,
      sampleId: image.id,
      projectId: "search-demo-project-b",
      projectName: "道路复核演示项目",
      templateId: "0001",
      status: index % 4 === 0 ? ("pending" as const) : ("passed" as const),
      compatible: index % 3 !== 0,
      labels: [{ category: "vehicle", box: [0.32, 0.34, 0.24, 0.3] }],
    },
  ]);
