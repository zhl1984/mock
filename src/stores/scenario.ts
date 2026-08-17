import { readonly, ref } from "vue";
import { defineStore } from "pinia";
import { type Scenario, getScenarioListApi } from "@/api/scenario";

export type ScenarioLoadStatus = "uninitialized" | "loading" | "initialized";

const placeholderScenario: Scenario = {
  id: 1,
  name: "Lung CT Validation",
  labelingType: "Lung CT annotation",
  description: "Placeholder scenario for the initial configuration view.",
  labelList: [{ id: 1, name: "Lung lesion", labelType: "manual" }],
  ruleList: [{ id: 1, enabled: true }],
  qualityId: 1,
  projectList: [],
};

export const useScenarioStore = defineStore("scenario", () => {
  const scenarios = ref<Scenario[]>([placeholderScenario]);
  const status = ref<ScenarioLoadStatus>("uninitialized");
  let loadingPromise: Promise<void> | null = null;

  /** Initializes the global scenario list once and preserves the placeholder until an API result exists. */
  function initialize(): Promise<void> {
    if (status.value === "initialized") return Promise.resolve();
    if (loadingPromise) return loadingPromise;
    status.value = "loading";
    loadingPromise = getScenarioListApi()
      .then((data) => {
        if (data.length > 0) scenarios.value = data;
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

  /** Reloads scenarios so later configuration changes can synchronize all consumers. */
  async function refresh(): Promise<void> {
    status.value = "uninitialized";
    await initialize();
  }

  void initialize().catch(() => undefined);
  return {
    scenarios,
    status: readonly(status),
    initialize,
    refresh,
  };
});
