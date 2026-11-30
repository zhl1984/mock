import type {
  Dataset,
  DatasetSample,
  DatasetSampleListResult,
} from "@/api/dataset";
import { loadSearchState, searchImages, resolveSearchImageUrl } from "./index";
import {
  datasetSearchTransport,
  liveSearchEnabled,
  loadRemoteState,
} from "./remote";
import type { SearchDataset, SearchImage } from "./types";

/** 数据集目录和图库固定读取演示服务，不随本机重排试点代理切换。 */
function loadDatasetSearchState() {
  return liveSearchEnabled
    ? loadRemoteState(datasetSearchTransport)
    : loadSearchState();
}

/** 复制记录时取得同源的场景和向量快照。 */
export async function getSearchDatasetSnapshot(
  id: number,
): Promise<SearchDataset | undefined> {
  return (await loadDatasetSearchState()).datasets.find(
    (dataset) => dataset.id === id,
  );
}
/** 服务端可选图片元数据；不假定存储路径或入库时间总是存在。 */
type DatasetSearchImage = SearchImage & {
  objectKey?: string | null;
  ingestedAt?: string | null;
};

/** 仅附加隔离ID的设计数据集，不将真实请求整体替换成Mock。 */
export async function getSearchDesignDatasets(): Promise<Dataset[]> {
  const state = await loadDatasetSearchState();
  return state.datasets
    .filter((d) => d.id >= 910001)
    .map((d) => ({
      id: d.id,
      dataSource: "search",
      name: d.name,
      dataType: "IMAGE",
      sceneIds: d.sceneIds,
      vectorCount: d.vectorIds.length,
      status: "SUCCESS",
      itemCount: d.imported,
      projectReferenceCount: 0,
      description: d.description,
      isDeleted: false,
      createdAt: d.createdAt,
      updatedAt: d.createdAt,
    }));
}
/** 按当前数据集成员计算单图状态，已有向量优先于历史失败和批任务运行状态。 */
function getSampleVectorState(
  dataset: SearchDataset,
  sampleId: string,
): NonNullable<DatasetSample["vectorState"]> {
  if (dataset.vectorIds.includes(sampleId)) return "ready";
  // 错误必须明确关联该样本，不能按文件名或其他数据集的状态推断。
  if (dataset.errors?.some((error) => error.sampleId === sampleId))
    return "failed";
  return dataset.vectorState === "running" ? "running" : "none";
}

/**
 * 按数据集 ID、页码和页大小读取语义来源样本及实际图片元数据。
 * 未注册 ID 返回 null 继续生产请求；缺失元数据返回 null，不从 URL 或数据集时间推断。
 */
export async function getSearchDesignSamples(
  id: number,
  page: number,
  pageSize: number,
): Promise<DatasetSampleListResult | null> {
  if (id < 910001) return null;
  const state = await loadDatasetSearchState();
  const dataset = state.datasets.find((d) => d.id === id);
  if (!dataset) return null;
  return {
    list: dataset.sampleIds
      .slice((page - 1) * pageSize, page * pageSize)
      .flatMap((sampleId) => {
        const image: DatasetSearchImage | undefined = (
          state.images ?? searchImages
        ).find((i) => i.id === sampleId);
        return image
          ? [
              {
                id: Number.parseInt(image.hash.slice(0, 12), 16),
                name: image.name,
                imagePath: resolveSearchImageUrl(image.url),
                filePath: image.objectKey ?? null,
                width: image.width ?? null,
                height: image.height ?? null,
                ingestedAt: image.ingestedAt ?? null,
                vectorState: getSampleVectorState(dataset, sampleId),
              },
            ]
          : [];
      }),
    total: dataset.sampleIds.length,
    page,
    pageSize,
  };
}
