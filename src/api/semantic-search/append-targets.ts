import { loadSearchState } from "./index";
import { getDatasetCatalog } from "@/api/dataset-catalog";

/** 只返回已接入真实追加能力的图像集，业务编号用于展示和搜索，主键用于提交。 */
export interface AppendDatasetTarget {
  id: number;
  datasetCode: string;
  name: string;
  itemCount: number;
  disabled: boolean;
}

/** 读取同源检索目录及已有业务编号，不把仅有元数据的生产记录当作可写目标。 */
export async function getAppendDatasetTargets(): Promise<
  AppendDatasetTarget[]
> {
  const [state, catalog] = await Promise.all([
    loadSearchState(),
    getDatasetCatalog(),
  ]);
  return state.datasets.map((dataset) => ({
    id: dataset.id,
    datasetCode:
      catalog.identities[String(dataset.id)]?.datasetCode ?? String(dataset.id),
    name: dataset.name,
    itemCount: dataset.sampleIds.length,
    disabled: dataset.vectorState === "running",
  }));
}
