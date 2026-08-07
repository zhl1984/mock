import { readonly, ref } from "vue";

import { defineStore } from "pinia";

import { getDatasetListApi, type Dataset } from "@/api/dataset";

export type DatasetLoadStatus = "uninitialized" | "loading" | "initialized";

export const useDatasetStore = defineStore("dataset", () => {
  const datasets = ref<Dataset[]>([]);
  const status = ref<DatasetLoadStatus>("uninitialized");
  let loadingPromise: Promise<void> | null = null;

  /** 首次使用时加载数据集，并合并并发初始化请求。 */
  function initialize(): Promise<void> {
    if (status.value === "initialized") {
      return Promise.resolve();
    }

    if (loadingPromise) {
      return loadingPromise;
    }

    status.value = "loading";
    loadingPromise = getDatasetListApi()
      .then((data) => {
        datasets.value = data;
        status.value = "initialized";
      })
      .catch((error: unknown) => {
        // 失败回到未初始化，下一次使用时允许重试。
        status.value = "uninitialized";
        throw error;
      })
      .finally(() => {
        loadingPromise = null;
      });

    return loadingPromise;
  }

  /** 强制重新获取数据集，供配置变更后同步所有使用方。 */
  async function refresh(): Promise<void> {
    status.value = "uninitialized";
    await initialize();
  }

  // 获取 store 即开始懒加载，业务组件只需等待 initialized 状态。
  void initialize().catch(() => undefined);

  return {
    datasets: readonly(datasets),
    initialize,
    refresh,
    status: readonly(status),
  };
});
