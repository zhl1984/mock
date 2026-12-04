import {
  getUnifiedImportState,
  platformTypeFamily,
} from "./dataset-import-design";
import {
  getDatasetListApi,
  getDatasetSamplesApi,
  getDatasetTypesApi,
  type DatasetSample,
} from "./dataset";
import { listDatasetPromptTemplates } from "./prompt-templates";
import { getDatasetCatalog } from "./dataset-catalog";
import { getLlmDesignDataset } from "./llm-image-project/demo-dataset";
import { getScenarioDesignListApi } from "./scenario-design";
import { getQualityPlanListApi } from "./quality-plan";
import { loadSearchState } from "./semantic-search";
import {
  liveSearchRoot,
  loadRemoteState,
  toSeetaCloudFetchUrl,
} from "./semantic-search/remote";
import { listPilotModels, type PilotModel } from "./ops-workflows";
import { i18n } from "@/locales";
import { getLabelTemplateMocks } from "@/views/label-management/mock-data";
import { getLabelTemplateEditorData } from "@/views/label-management/editor-model";
import { readSavedLabelEditor } from "@/views/label-management/editor-storage";

/** Use the same format registry as dataset import, plus platform-native types. */
export async function getWorkflowDatasetTypes() {
  const [design, platform] = await Promise.allSettled([
    getUnifiedImportState(),
    getDatasetTypesApi(),
  ]);
  const types: {
    value: string;
    formats: string[];
    label: string;
    codes?: string[];
  }[] =
    design.status === "fulfilled"
      ? design.value.types.map(({ value, formats }) => ({
          value,
          formats,
          label: "",
        }))
      : [];
  const response = platform.status === "fulfilled" ? platform.value : undefined;
  if (String(response?.code) === "0" && Array.isArray(response?.data))
    for (const type of response.data) {
      const known = types.find(
        ({ value }) =>
          value === type.code || value === platformTypeFamily(type),
      );
      const formats = (type.formats ?? []).map(({ code }) => code);
      if (known) {
        known.formats = [...new Set([...known.formats, ...formats])];
        known.codes = [...(known.codes ?? []), type.code];
      } else {
        types.push({
          value: type.code,
          label: type.name,
          formats,
        });
      }
    }
  if (!types.length) throw new Error("Dataset types unavailable");
  return types;
}

/** Use accessible datasets and known import metadata for the scope preview. */
export async function getWorkflowDatasets() {
  const [platform, design, catalog] = await Promise.allSettled([
    getDatasetListApi(true),
    getUnifiedImportState(),
    import.meta.env.DEV ? getDatasetCatalog() : undefined,
  ]);
  const imports = design.status === "fulfilled" ? design.value.records : [];
  const response = platform.status === "fulfilled" ? platform.value : undefined;
  const available =
    String(response?.code) === "0" && Array.isArray(response?.data?.list);
  const entries = new Map<
    number,
    {
      id: number;
      name: string;
      type: string;
      format?: string;
      sceneIds?: number[];
      count: number;
    }
  >();
  // Use the built-in gallery sample in local previews without exposing unrelated catalog copies.
  const demo = getLlmDesignDataset();
  const platformRows = available ? (response?.data?.list ?? []) : [];
  const rows = import.meta.env.DEV
    ? [
        ...platformRows,
        {
          ...demo,
          sceneIds:
            catalog.status === "fulfilled"
              ? (catalog.value?.llmDemoSceneIds ?? demo.sceneIds)
              : demo.sceneIds,
        },
      ]
    : platformRows;
  for (const data of rows)
    if (!data.isDeleted)
      entries.set(data.id, {
        id: data.id,
        name: data.name,
        type: data.dataType,
        format: data.dataFormat,
        sceneIds: data.sceneIds,
        count: data.itemCount,
      });
  for (const data of imports)
    if (!data.dataset.isDeleted)
      entries.set(data.dataset.id, {
        id: data.dataset.id,
        name: data.dataset.name,
        type: data.type,
        format: data.format,
        sceneIds: data.sceneIds,
        count: data.dataset.itemCount,
      });
  return { entries: [...entries.values()], partial: !available };
}

/** Read the first gallery page by dataset ID and keep only usable image references. */
export async function getWorkflowPreviewSamples(datasetId: number) {
  const { list } = await getDatasetSamplesApi({ datasetId });
  return list.filter(
    (sample): sample is DatasetSample & { imagePath: string } =>
      !!sample.imagePath,
  );
}

/** Read the selected image from the same resource reference used by the dataset gallery. */
export async function loadWorkflowSampleImage(sample: {
  id: string | number;
  name: string | null;
  imagePath: string;
}) {
  const failure = () =>
    new Error(i18n.global.t("opsWorkflows.platform.sampleLoadFailed"));
  const url = new URL(sample.imagePath, window.location.origin);
  if (!["http:", "https:"].includes(url.protocol)) throw failure();
  const response = await fetch(toSeetaCloudFetchUrl(url));
  if (!response.ok) throw failure();
  const blob = await response.blob();
  if (!blob.size || blob.size > 20 * 1024 * 1024) throw failure();
  return new File([blob], sample.name || String(sample.id), {
    type: blob.type,
  });
}

/** Decode original dimensions when the gallery only returns an image reference. */
export async function readWorkflowImageSize(sample: {
  id: number;
  name: string | null;
  imagePath: string;
}) {
  const bitmap = await createImageBitmap(await loadWorkflowSampleImage(sample));
  try {
    return { width: bitmap.width, height: bitmap.height };
  } finally {
    bitmap.close();
  }
}

/** Reuse the image templates and stable label IDs available in the project form. */
export async function getWorkflowLabelTemplates() {
  const candidates = (await getLabelTemplateMocks()).filter(
    ({ category, dataType }) => category === "image" && dataType === "image-2d",
  );
  // Some older records kept the 2D list type after being edited as an embodied template.
  const editors = await Promise.allSettled(
    candidates.map(({ id }) => readSavedLabelEditor(id)),
  );
  return candidates.filter((_, index) => {
    const editor = editors[index];
    return (
      editor?.status === "fulfilled" && editor.value?.editorKind !== "embodied"
    );
  });
}

/** Read the selected editor template without substituting another template's labels. */
export async function getWorkflowTemplateLabels(id: string) {
  if (
    !(await getWorkflowLabelTemplates()).some((template) => template.id === id)
  )
    throw new Error(
      i18n.global.t("opsWorkflows.platform.incompatibleTemplate"),
    );
  const item = await getLabelTemplateEditorData(id);
  if (item.editorKind === "embodied")
    throw new Error(
      i18n.global.t("opsWorkflows.platform.incompatibleTemplate"),
    );
  return item.labels.map((label) => ({
    value: label.id,
    label: label.displayName || label.exportName,
  }));
}

/** Resolve model capabilities from the existing model services, without exposing credentials. */
export async function getWorkflowModels() {
  // Keep the prompt trial and the model selector on the same service, including in the pilot.
  const transport = import.meta.env.VITE_LLM_PREVIEW_API_BASE
    ? { baseURL: import.meta.env.VITE_LLM_PREVIEW_API_BASE }
    : { baseURL: liveSearchRoot };
  const [search, annotation, pilot] = await Promise.allSettled([
    loadSearchState(),
    loadRemoteState(transport),
    listPilotModels(),
  ]);
  const vision =
    annotation.status === "fulfilled"
      ? annotation.value.settings.multimodal
      : undefined;
  const reranker =
    search.status === "fulfilled" ? search.value.settings.reranker : undefined;
  const baseRerankers: PilotModel[] =
    reranker?.enabled && reranker.model
      ? [{ model: reranker.model, input: "image", revision: "" }]
      : [];
  return {
    multimodal:
      vision?.enabled && vision.model
        ? [{ value: vision.model, label: vision.model }]
        : [],
    rerank:
      pilot.status === "fulfilled" && pilot.value !== undefined
        ? pilot.value
        : baseRerankers,
    partial: search.status === "rejected" || annotation.status === "rejected",
  };
}

export {
  listDatasetPromptTemplates,
  getScenarioDesignListApi,
  getQualityPlanListApi,
};
