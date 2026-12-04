import { computed, ref, shallowRef } from "vue";
import { defineStore } from "pinia";
import {
  getSearchScenes,
  searchImages,
  liveSearchEnabled,
  loadSearchState,
  type SearchState,
} from "@/api/semantic-search";
import type { ScenarioDesign } from "@/api/scenario-design";
import type { RemoteRequestTransport } from "@/api/semantic-search/remote";

/** 新设计按职责独立Store，保存由API完成后整体刷新，避免污染其他业务集合。 */
export const useSemanticSearchStore = defineStore(
  "semantic-search-design",
  () => {
    const state = shallowRef<SearchState>();
    const scenes = shallowRef<ScenarioDesign[]>([]);
    const loading = ref(false);
    const error = ref(false);
    const datasets = computed(() => state.value?.datasets ?? []);
    const images = computed(
      () => state.value?.images ?? (liveSearchEnabled ? [] : searchImages),
    );
    const candidates = computed(() => state.value?.candidates ?? []);
    let request = 0;
    let refreshTimer: ReturnType<typeof setTimeout> | undefined;
    /** 并行读取配置与同源场景，过期请求不得覆盖最新页面。 */
    async function refresh(transport?: RemoteRequestTransport): Promise<void> {
      if (refreshTimer) clearTimeout(refreshTimer);
      const current = ++request;
      loading.value = true;
      error.value = false;
      try {
        const [next, nextScenes] = await Promise.all([
          loadSearchState(transport),
          getSearchScenes(),
        ]);
        if (current !== request) return;
        state.value = next;
        scenes.value = nextScenes;
        // Only running server jobs need polling; a stopped/failed job leaves the last snapshot visible.
        if (
          liveSearchEnabled &&
          next.datasets.some((item) => item.vectorState === "running")
        ) {
          refreshTimer = setTimeout(() => {
            void refresh(transport).catch(() => undefined);
          }, 2500);
        }
      } catch (cause) {
        if (current === request) error.value = true;
        throw cause;
      } finally {
        if (current === request) loading.value = false;
      }
    }
    return {
      state,
      scenes,
      datasets,
      candidates,
      images,
      loading,
      error,
      refresh,
    };
  },
);
