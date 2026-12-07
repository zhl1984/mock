import { computed, onScopeDispose, readonly, ref, shallowRef } from "vue";

import { defineStore } from "pinia";

import { getSearchDesignDatasets } from "@/api/semantic-search/dataset-adapter";
import {
  getLlmDesignDataset,
  getLlmVideoDesignDataset,
} from "@/api/llm-image-project/demo-dataset";
import {
  getUnifiedImportState,
  type ImportDesignRecord,
} from "@/api/dataset-import-design";
import {
  getDatasetCatalog,
  applyDatasetCatalog,
  type DatasetCatalog,
  type DatasetReferenceCopy,
} from "@/api/dataset-catalog";
import { getDatasetListApi, type Dataset } from "@/api/dataset";
import { getEmbodiedVideoDataset } from "@/api/embodied-video-dataset";
import { getMultiSourceDemoDataset } from "@/api/multi-source-demo-dataset";

export type DatasetLoadStatus = "uninitialized" | "loading" | "initialized";

const STALE_DATASET_REFRESH_DELAY = 30_000;

export const useDatasetStore = defineStore("dataset", () => {
  const datasets = shallowRef<Dataset[]>([]);
  const referenceCopies = shallowRef<DatasetReferenceCopy[]>([]);
  // 新导入设计记录独立维护，既有服务数据仍按原模型加载。
  const importRecords = shallowRef<ImportDesignRecord[]>([]);
  const deletedLocalIds = shallowRef<number[]>([]);
  const importDesignRecords = computed(() =>
    importRecords.value.filter(
      ({ dataset }) => !deletedLocalIds.value.includes(dataset.id),
    ),
  );
  const status = ref<DatasetLoadStatus>("uninitialized");
  const searchStatus = ref<"loading" | "ready" | "failed">("loading");
  let loadingPromise: Promise<void> | null = null;
  let searchPromise: Promise<void> | null = null;
  let refreshTimer: ReturnType<typeof setTimeout> | null = null;
  let platformRows: Dataset[] = [];
  let searchRows: Dataset[] = [];
  let catalog: DatasetCatalog | undefined;

  /** 每个来源独立更新，按既有优先级合并，保留副本和身份信息。 */
  function publishDatasets(): void {
    const demos = [
      getMultiSourceDemoDataset(),
      getLlmDesignDataset(),
      getLlmVideoDesignDataset(),
      getEmbodiedVideoDataset(),
    ];
    const searchIds = new Set(searchRows.map(({ id }) => id));
    const rows = new Map(
      demos.filter(({ id }) => !searchIds.has(id)).map((row) => [row.id, row]),
    );
    // 演示服务器记录优先于同 ID 的本地样例和平台记录。
    for (const row of platformRows
      .filter(({ id }) => !searchIds.has(id))
      .concat(
        searchRows,
        importDesignRecords.value.map(({ dataset }) => dataset),
      )) {
      if (!rows.has(row.id)) rows.set(row.id, row);
    }
    const list = [...rows.values()];
    datasets.value = catalog ? applyDatasetCatalog(list, catalog) : list;
  }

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

  /** 演示目录独立重试；多个入口同时读取时共用同一次请求。 */
  function refreshSearchDatasets(): Promise<void> {
    if (searchPromise) return searchPromise;
    searchStatus.value = "loading";
    searchPromise = getSearchDesignDatasets()
      .then((rows) => {
        searchRows = rows;
        publishDatasets();
        searchStatus.value = "ready";
      })
      .catch((error: unknown) => {
        searchStatus.value = "failed";
        throw error;
      })
      .finally(() => {
        searchPromise = null;
      });
    return searchPromise;
  }

  /** 请求完整数据集集合，并根据返回标记维护后续刷新任务。 */
  function loadDatasets(): Promise<void> {
    status.value = "loading";
    publishDatasets();
    loadingPromise = Promise.allSettled([
      getDatasetListApi().then((response) => {
        if (String(response.code) !== "0")
          throw new Error(response.message || "Err");
        platformRows = response.data?.list ?? [];
        publishDatasets();
        return response.data;
      }),
      refreshSearchDatasets(),
      getUnifiedImportState().then(({ records }) => {
        importRecords.value = records;
        publishDatasets();
      }),
      refreshCatalog(),
    ])
      .then(([platform, search, , directory]) => {
        // 保留完整加载调用的错误反馈，已发布的来源不受影响。
        if (directory.status === "rejected") throw directory.reason;
        if (platform.status === "rejected") throw platform.reason;
        if (search.status === "rejected") throw search.reason;
        status.value = "initialized";
        if (platform.value?.hasRunningImport === true) scheduleRefresh();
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
    const [state, nextCatalog] = await Promise.all([
      getUnifiedImportState(),
      getDatasetCatalog(),
    ]);
    importRecords.value = state.records;
    publishCatalog(nextCatalog);
  }

  /** 副本保存后仅刷新目录，不因无关服务不可用隐藏已成功保存的记录。 */
  async function refreshCatalog(): Promise<void> {
    publishCatalog(await getDatasetCatalog());
  }

  /** 列表和详情同时采用新目录中的删除状态。 */
  function publishCatalog(next: DatasetCatalog): void {
    catalog = next;
    deletedLocalIds.value = next.deletedLocalIds ?? [];
    referenceCopies.value = next.copies.filter(
      ({ dataset }) => !deletedLocalIds.value.includes(dataset.id),
    );
    publishDatasets();
  }

  /** 强制重新获取数据集，供配置变更后同步所有使用方。 */
  async function refresh(): Promise<void> {
    clearRefreshTimer();
    // 已在进行的读取可能早于导入完成，提交后仍需发起新读取。
    await loadingPromise?.catch(() => undefined);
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
    refreshSearchDatasets,
    refreshImportDesignRecords,
    refreshCatalog,
    status: readonly(status),
    searchStatus: readonly(searchStatus),
  };
});
