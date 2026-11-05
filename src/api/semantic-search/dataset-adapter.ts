import type { Dataset, DatasetSampleListResult } from "@/api/dataset";
import { loadSearchState, searchImages, resolveSearchImageUrl } from "./index";
/** 仅附加隔离ID的设计数据集，不将真实请求整体替换成Mock。 */
export async function getSearchDesignDatasets(): Promise<Dataset[]> {
  const state = await loadSearchState();
  return state.datasets
    .filter((d) => d.id >= 910001)
    .map((d) => ({
      id: d.id,
      name: d.name,
      dataType: "IMAGE",
      status: "SUCCESS",
      itemCount: d.imported,
      projectReferenceCount: 0,
      description: d.description,
      isDeleted: false,
      createdAt: d.createdAt,
      updatedAt: d.createdAt,
    }));
}
/** 已注册设计数据集直接读取项目样例，真实ID返回null继续真实请求。 */
export async function getSearchDesignSamples(
  id: number,
  page: number,
  pageSize: number,
): Promise<DatasetSampleListResult | null> {
  if (id < 910001) return null;
  const state = await loadSearchState();
  const dataset = state.datasets.find((d) => d.id === id);
  if (!dataset) return null;
  return {
    list: dataset.sampleIds
      .slice((page - 1) * pageSize, page * pageSize)
      .flatMap((sampleId) => {
        const image = (state.images ?? searchImages).find(
          (i) => i.id === sampleId,
        );
        return image
          ? [
              {
                id: Number.parseInt(image.hash.slice(0, 12), 16),
                name: image.name,
                imagePath: resolveSearchImageUrl(image.url),
              },
            ]
          : [];
      }),
    total: dataset.sampleIds.length,
    page,
    pageSize,
  };
}
