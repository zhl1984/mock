import { computed, onScopeDispose, ref, shallowRef, watch } from "vue";
import {
  defaultGenerationSettings,
  getRecommendations,
  type SearchDataset,
  type SearchQuery,
  type SearchSettings,
} from "@/api/semantic-search";
import { i18n } from "@/locales";

/** 范围只决定读取哪份已保存推荐；生成依据由服务端在手动更新时读取。 */
interface RecommendationContext {
  userId: string;
  sceneName: string;
  query: SearchQuery;
  datasets: SearchDataset[];
  settings?: SearchSettings;
}

/** 首次自动生成由服务器按账号控制，后续进入或切换范围只读取保存结果。 */
export function useRecommendations(context: () => RecommendationContext) {
  const phrases = shallowRef<string[]>([]);
  const loading = ref(false);
  const error = ref("");
  let version = 0;
  let disposed = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const generation = computed(
    () => context().settings?.generation ?? defaultGenerationSettings,
  );
  const selectedDatasets = computed(() => {
    const { query, datasets } = context();
    return datasets
      .filter((dataset) => query.datasetIds.includes(dataset.id))
      .sort((a, b) => a.id - b.id);
  });
  // 场景切换先改场景再选数据集；过渡状态不向服务提交无效范围。
  const available = computed(() => {
    const { userId, query, settings } = context();
    return (
      !!settings &&
      generation.value.enabled &&
      !!userId &&
      query.datasetIds.length > 0 &&
      selectedDatasets.value.length === new Set(query.datasetIds).size &&
      selectedDatasets.value.every((dataset) =>
        dataset.sceneIds.includes(query.sceneId),
      ) &&
      selectedDatasets.value.some((dataset) => dataset.vectorIds.length > 0)
    );
  });
  // 内容和历史变化不刷新推荐；只有可用性或查询范围改变才读取另一份记录。
  const contextKey = computed(() => {
    const { userId, sceneName, query, settings } = context();
    return JSON.stringify([
      userId,
      query.sceneId,
      [...query.datasetIds].sort((a, b) => a - b),
      query.threshold,
      query.suppress,
      query.candidate,
      sceneName,
      selectedDatasets.value.map((dataset) => [
        dataset.id,
        [...dataset.sceneIds].sort((a, b) => a - b),
      ]),
      settings?.model,
      generation.value,
      available.value,
    ]);
  });
  /** 立即废弃旧响应，包括新请求尚处于防抖等待的时间。 */
  function invalidate() {
    version++;
    clearTimeout(timer);
    timer = undefined;
    phrases.value = [];
    error.value = "";
    loading.value = false;
  }
  /** 请求使用独立查询快照；过期成功、失败和 finally 均不能改写页面。 */
  async function request(refresh: boolean, current: number) {
    const { userId, sceneName, query } = context();
    const snapshot = { ...query, datasetIds: [...query.datasetIds] };
    try {
      const result = await getRecommendations(
        userId,
        snapshot,
        sceneName,
        refresh,
      );
      if (!disposed && current === version) phrases.value = result.phrases;
    } catch (cause) {
      if (!disposed && current === version)
        error.value =
          cause instanceof Error
            ? cause.message
            : i18n.global.t("semanticSearch.failed");
    } finally {
      if (!disposed && current === version) loading.value = false;
    }
  }
  /** 只有用户点击换一批才强制生成；失败仍等待下一次手动操作。 */
  async function refresh() {
    invalidate();
    if (disposed || !available.value) return;
    loading.value = true;
    await request(true, version);
  }
  watch(
    contextKey,
    () => {
      invalidate();
      if (!available.value) return;
      loading.value = true;
      const current = version;
      timer = setTimeout(() => void request(false, current), 300);
    },
    { immediate: true, flush: "sync" },
  );
  // 页面卸载后不留下计时器，也不允许在途请求写回状态。
  onScopeDispose(() => {
    disposed = true;
    invalidate();
  });
  return { phrases, loading, error, available, generation, refresh };
}
