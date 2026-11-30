import {
  onScopeDispose,
  shallowRef,
  type InjectionKey,
  type ShallowRef,
} from "vue";
import {
  getScenarioDesignListApi,
  getWorkflowDatasetTypes,
  getWorkflowDatasets,
  getWorkflowLabelTemplates,
  getWorkflowModels,
  listDatasetPromptTemplates,
} from "@/api/workflow-resources";
import type { PilotModel } from "@/api/ops-workflows";

type Resources = {
  types: Awaited<ReturnType<typeof getWorkflowDatasetTypes>>;
  templates: Awaited<ReturnType<typeof listDatasetPromptTemplates>>;
  labels: Awaited<ReturnType<typeof getWorkflowLabelTemplates>>;
  scenes: Awaited<ReturnType<typeof getScenarioDesignListApi>>;
  datasets: Awaited<ReturnType<typeof getWorkflowDatasets>>["entries"];
  models: Awaited<ReturnType<typeof getWorkflowModels>>["multimodal"];
  rerankers: PilotModel[];
  loading: boolean;
  unavailable: string[];
};
export const workflowResourcesKey: InjectionKey<ShallowRef<Resources>> =
  Symbol("workflow-resources");

/** A single request batch serves every node on the canvas. */
export function useWorkflowResources() {
  const resources = shallowRef<Resources>({
    types: [],
    templates: [],
    labels: [],
    scenes: [],
    datasets: [],
    models: [],
    rerankers: [],
    loading: false,
    unavailable: [],
  });
  let revision = 0;
  onScopeDispose(() => {
    revision++;
  });

  /** Replace all resources when the authenticated account changes. */
  async function load() {
    const current = ++revision;
    resources.value = {
      types: [],
      templates: [],
      labels: [],
      scenes: [],
      datasets: [],
      models: [],
      rerankers: [],
      loading: true,
      unavailable: [],
    };
    const [types, templates, scenes, models, datasets, labels] =
      await Promise.allSettled([
        getWorkflowDatasetTypes(),
        listDatasetPromptTemplates(),
        getScenarioDesignListApi(),
        getWorkflowModels(),
        getWorkflowDatasets(),
        getWorkflowLabelTemplates(),
      ]);
    if (current !== revision) return;
    resources.value = {
      types: types.status === "fulfilled" ? types.value : [],
      templates: templates.status === "fulfilled" ? templates.value : [],
      labels: labels.status === "fulfilled" ? labels.value : [],
      scenes: scenes.status === "fulfilled" ? scenes.value : [],
      datasets: datasets.status === "fulfilled" ? datasets.value.entries : [],
      models: models.status === "fulfilled" ? models.value.multimodal : [],
      rerankers: models.status === "fulfilled" ? models.value.rerank : [],
      loading: false,
      unavailable: [
        ...(types.status === "rejected" ? ["types"] : []),
        ...(templates.status === "rejected" ? ["templates"] : []),
        ...(labels.status === "rejected" ? ["labels"] : []),
        ...(scenes.status === "rejected" ? ["scenes"] : []),
        ...(models.status === "rejected" || models.value.partial
          ? ["models"]
          : []),
        ...(datasets.status === "rejected" || datasets.value.partial
          ? ["datasets"]
          : []),
      ],
    };
  }
  return { resources, load };
}
