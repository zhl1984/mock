import { readonly, ref, shallowRef } from "vue";
import { defineStore } from "pinia";
import { getSceneTypeOptionsApi, type SceneTypeOption } from "@/api/project";

export type SceneTypeStoreLoadStatus =
  | "uninitialized"
  | "loading"
  | "initialized";

/**
 * 场景类型候选全局缓存 store。
 * 候选为全局配置集合：按项目约定使用 shallowRef 整体替换，不做逐项修改；
 * 首次使用时经 API 加载全量数据并缓存，后续调用方不再发起接口请求。
 */
export const useSceneTypeStore = defineStore("scene-type", () => {
  const data = shallowRef<SceneTypeOption[]>([]);
  const status = ref<SceneTypeStoreLoadStatus>("uninitialized");
  let loadingPromise: Promise<void> | null = null;

  /** 首次使用时一次加载全量场景类型候选并缓存，合并并发初始化请求；失败回到未初始化以便重试。 */
  function initialize(): Promise<void> {
    if (status.value === "initialized") return Promise.resolve();
    if (loadingPromise) return loadingPromise;
    status.value = "loading";
    loadingPromise = getSceneTypeOptionsApi()
      .then((result) => {
        // 接口成功但数据缺失时兜底为空集合，避免调用方读取异常。
        data.value = Array.isArray(result) ? result : [];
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

  return { data, status: readonly(status), initialize };
});
