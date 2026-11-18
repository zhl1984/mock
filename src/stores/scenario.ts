import { readonly, ref, shallowRef } from "vue";
import { defineStore } from "pinia";
import { type Scenario, getScenarioListApi } from "@/api/scenario";

export type ScenarioLoadStatus = "uninitialized" | "loading" | "initialized";

export const useScenarioStore = defineStore("scenario", () => {
  // 集合仅整体替换，避免为共享配置建立深层代理。
  const scenarios = shallowRef<Scenario[]>([]);
  const status = ref<ScenarioLoadStatus>("uninitialized");
  let loadingPromise: Promise<void> | null = null;

  /** 首次加载固定 1000 条，并合并同时发生的初始化请求。 */
  function initialize(): Promise<void> {
    if (loadingPromise) return loadingPromise;
    if (status.value === "initialized") return Promise.resolve();
    status.value = "loading";
    loadingPromise = getScenarioListApi({ pageNo: 1, pageSize: 1000 })
      .then((page) => {
        scenarios.value = page.list;
        status.value = "initialized";
      })
      .catch((error: unknown) => {
        status.value = "uninitialized";
        throw error;
      })
      .finally(() => {
        loadingPromise = null;
      });
    return loadingPromise;
  }

  /** 刷新缓存；已有请求时由 initialize 直接复用，不追加查询。 */
  function refresh(): Promise<void> {
    status.value = "uninitialized";
    return initialize();
  }

  // 自动初始化失败由页面通过 initialize 捕获并显示重试，不伪造成功状态。
  void initialize().catch(() => undefined);
  return { scenarios, status: readonly(status), initialize, refresh };
});
