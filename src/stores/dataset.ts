import { onScopeDispose, readonly, ref, shallowRef } from "vue";

import { defineStore } from "pinia";

import { getSearchDesignDatasets } from "@/api/semantic-search/dataset-adapter";
import {
  getLlmDesignDataset,
  getLlmVideoDesignDataset,
  LLM_DEMO_DATASET_ID,
  LLM_VIDEO_DEMO_DATASET_ID,
} from "@/api/llm-image-project/demo-dataset";
import {
  getUnifiedImportState,
  type ImportDesignRecord,
} from "@/api/dataset-import-design";
import {
  getDatasetCatalog,
  applyDatasetCatalog,
  type DatasetReferenceCopy,
} from "@/api/dataset-catalog";
import { getDatasetListApi, type Dataset } from "@/api/dataset";

export type DatasetLoadStatus = "uninitialized" | "loading" | "initialized";

const STALE_DATASET_REFRESH_DELAY = 30_000;

export const useDatasetStore = defineStore("dataset", () => {
  const datasets = shallowRef<Dataset[]>([]);
  const referenceCopies = shallowRef<DatasetReferenceCopy[]>([]);
  // 新导入设计记录独立维护，既有服务数据仍按原模型加载。
  const importDesignRecords = shallowRef<ImportDesignRecord[]>([]);
  const status = ref<DatasetLoadStatus>("uninitialized");
  let loadingPromise: Promise<void> | null = null;
  let refreshTimer: ReturnType<typeof setTimeout> | null = null;

  /** 清除尚未执行的数据集延迟刷新任务。 */
  function clearRefreshTimer(): void {
    if (refreshTimer) {
      clearTimeout(refreshTimer);
      refreshTimer = null;
    }
  }

  /** 根据后端新鲜度标记安排一次强制刷新。 */
  function scheduleRefresh(): void {
    clearRefreshTimer();
    refreshTimer = setTimeout(() => {
      refreshTimer = null;
      status.value = "uninitialized";
      void loadDatasets().catch(() => undefined);
    }, STALE_DATASET_REFRESH_DELAY);
  }

  /** 请求完整数据集集合，并根据返回标记维护后续刷新任务。 */
  function loadDatasets(): Promise<void> {
    status.value = "loading";
    loadingPromise = Promise.allSettled([
      getDatasetListApi(),
      getSearchDesignDatasets(),
      getUnifiedImportState(),
      getDatasetCatalog(),
    ])
      .then(([platform, search, imports, catalog]) => {
        if (imports.status === "fulfilled")
          importDesignRecords.value = imports.value.records;
        // 两个服务独立加载；任一失败不阻止另一来源的已确认数据展示。
        const data =
          platform.status === "fulfilled" && platform.value.code === "0"
            ? platform.value.data
            : undefined;
        const design = search.status === "fulfilled" ? search.value : [];
        const previous = datasets.value;
        const platformRows =
          data?.list ?? previous.filter((item) => item.id < 910001);
        const sourceRows =
          search.status === "fulfilled"
            ? design
            : previous.filter((item) => item.id >= 910001);
        // 独立样例每次只追加一次；来源加载失败的旧集合可能已包含样例。
        const searchRows = sourceRows.filter(
          (item) =>
            item.id !== LLM_DEMO_DATASET_ID &&
            item.id !== LLM_VIDEO_DEMO_DATASET_ID,
        );
        datasets.value = [
          getLlmDesignDataset(),
          getLlmVideoDesignDataset(),
          ...platformRows.filter(
            (item) => !searchRows.some((row) => row.id === item.id),
          ),
          ...searchRows,
          ...importDesignRecords.value
            .map((record) => record.dataset)
            .filter(
              (item) =>
                !platformRows.some((row) => row.id === item.id) &&
                !searchRows.some((row) => row.id === item.id),
            ),
        ];
        if (catalog.status === "fulfilled") {
          datasets.value = applyDatasetCatalog(datasets.value, catalog.value);
          referenceCopies.value = catalog.value.copies;
        } else throw catalog.reason;
        if (platform.status === "rejected") throw platform.reason;
        if (platform.value.code !== "0")
          throw new Error(platform.value.message || "Err");
        if (search.status === "rejected") throw search.reason;
        status.value = "initialized";
        if (data?.hasRunningImport === true) scheduleRefresh();
        else clearRefreshTimer();
      })
      .catch((error: unknown) => {
        // 失败时停止自动刷新并允许下一次外部调用重试。
        clearRefreshTimer();
        status.value = "uninitialized";
        throw error;
      })
      .finally(() => {
        loadingPromise = null;
      });
    return loadingPromise;
  }

  /** 首次使用时加载数据集，并合并并发初始化请求。 */
  function initialize(): Promise<void> {
    if (loadingPromise) {
      return loadingPromise;
    }

    // 待刷新期间的外部初始化调用需要提前执行并取消原定时器。
    if (refreshTimer) {
      clearRefreshTimer();
      return loadDatasets();
    }

    if (status.value === "initialized") {
      return Promise.resolve();
    }

    return loadDatasets();
  }

  /** 设计设置变更只刷新其文件快照，不额外请求或替换真实数据。 */
  async function refreshImportDesignRecords(): Promise<void> {
    const [state, catalog] = await Promise.all([
      getUnifiedImportState(),
      getDatasetCatalog(),
    ]);
    const previousIds = new Set(
      importDesignRecords.value.map((record) => record.dataset.id),
    );
    importDesignRecords.value = state.records;
    const nextIds = new Set(state.records.map((record) => record.dataset.id));
    datasets.value = [
      ...datasets.value.filter(
        (item) => !previousIds.has(item.id) && !nextIds.has(item.id),
      ),
      ...state.records.map((record) => record.dataset),
    ];
    datasets.value = applyDatasetCatalog(datasets.value, catalog);
    referenceCopies.value = catalog.copies;
  }

  /** 副本保存后仅刷新目录，不因无关服务不可用隐藏已成功保存的记录。 */
  async function refreshCatalog(): Promise<void> {
    const catalog = await getDatasetCatalog();
    datasets.value = applyDatasetCatalog(datasets.value, catalog);
    referenceCopies.value = catalog.copies;
  }

  /** 强制重新获取数据集，供配置变更后同步所有使用方。 */
  async function refresh(): Promise<void> {
    clearRefreshTimer();
    if (loadingPromise) {
      await loadingPromise;
      return;
    }
    status.value = "uninitialized";
    await initialize();
  }

  onScopeDispose(clearRefreshTimer);

  // 获取 store 即开始懒加载，业务组件只需等待 initialized 状态。
  void initialize().catch(() => undefined);

  return {
    datasets,
    referenceCopies,
    importDesignRecords,
    initialize,
    refresh,
    refreshImportDesignRecords,
    refreshCatalog,
    status: readonly(status),
  };
});
