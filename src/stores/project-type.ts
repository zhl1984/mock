import { readonly, ref, shallowRef } from "vue";
import { defineStore } from "pinia";
import {
  getProjectTypeOptionsApi,
  type ProjectTypeCategory,
} from "@/api/project";

export type ProjectTypeStoreLoadStatus =
  | "uninitialized"
  | "loading"
  | "initialized";

/**
 * 项目类型候选全局缓存 store。
 * 候选为全局配置集合：按项目约定使用 shallowRef 整体替换，不做逐项修改；
 * 首次使用时经 API 加载全量数据并缓存，供 DmProjectTypeSelector 等多处复用。
 */
export const useProjectTypeStore = defineStore("project-type", () => {
  const categories = shallowRef<ProjectTypeCategory[]>([]);
  const status = ref<ProjectTypeStoreLoadStatus>("uninitialized");
  let loadingPromise: Promise<void> | null = null;

  /** 首次使用时一次加载全量项目类型候选并缓存，合并并发初始化请求；失败回到未初始化以便重试。 */
  function initialize(): Promise<void> {
    if (status.value === "initialized") return Promise.resolve();
    if (loadingPromise) return loadingPromise;
    status.value = "loading";
    loadingPromise = getProjectTypeOptionsApi()
      .then((result) => {
        // 接口成功但数据缺失时兜底为空集合，避免调用方读取异常。
        categories.value = Array.isArray(result) ? result : [];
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

  return { categories, status: readonly(status), initialize };
});
