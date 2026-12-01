import { i18n } from "@/locales";
import { useUserStore } from "@/stores/user";
import { compareAndSwapMockStorage, readMockStorage } from "./mock-storage";
import type {
  WorkflowGraph,
  WorkflowNode,
  WorkflowRecord,
} from "./ops-workflows";
import { readJsonPath } from "./llm-image-project/mapping";
import {
  projectImageDesigners,
  projectReviewModes,
  type ProjectImageDesigner,
  type ProjectWorkbenchBindings,
} from "./llm-image-project/workbench-binding";
import type {
  LlmImageConfig,
  LlmResultMapping,
} from "./llm-image-project/types";
import { getQualityPlanDetailApi } from "./quality-plan";
import { listDatasetPromptTemplates } from "./prompt-templates";
import {
  getWorkflowDatasets,
  getWorkflowDatasetTypes,
  getWorkflowLabelTemplates,
  getWorkflowModels,
  getWorkflowTemplateLabels,
} from "./workflow-resources";

export interface ProjectWorkflowRelease {
  id: string;
  name: string;
  version: number;
  merchantId: number | null;
  scope: { types: string[]; format: string; sceneId: string };
  designer: ProjectImageDesigner;
  workbenches?: ProjectWorkbenchBindings;
  labelTemplate: { id: string; name: string; modelMatch: "yes" | "no" };
  qualityPlan: { id: number; name: string; reviewPercents: number[] };
  generation: Pick<
    LlmImageConfig,
    | "prompt"
    | "promptTemplate"
    | "modelId"
    | "modelName"
    | "trialCount"
    | "trialEnabled"
    | "mapping"
    | "templateMappings"
  >;
}

const key = "project-workflow-releases-v1";
const error = (reason: string) =>
  new Error(i18n.global.t("opsWorkflows.platform." + reason));

/** Reject malformed release files before they become project configuration. */
function isReleases(value: unknown): value is ProjectWorkflowRelease[] {
  return (
    Array.isArray(value) &&
    value.every((entry: unknown) => {
      if (!entry || typeof entry !== "object") return false;
      const plan = entry as Partial<ProjectWorkflowRelease>;
      return (
        typeof plan.id === "string" &&
        typeof plan.name === "string" &&
        Number.isSafeInteger(plan.version) &&
        projectImageDesigners.some((designer) => designer === plan.designer) &&
        (plan.workbenches === undefined ||
          (projectImageDesigners.some(
            (designer) => designer === plan.workbenches?.rework,
          ) &&
            projectImageDesigners.some(
              (designer) => designer === plan.workbenches?.review?.designer,
            ) &&
            projectReviewModes.some(
              (mode) => mode === plan.workbenches?.review?.mode,
            ))) &&
        Array.isArray(plan.scope?.types) &&
        Array.isArray(plan.qualityPlan?.reviewPercents) &&
        typeof plan.labelTemplate?.id === "string" &&
        typeof plan.generation?.prompt === "string" &&
        typeof plan.generation.modelId === "string" &&
        !!plan.generation.mapping
      );
    })
  );
}

/** Resolve a connected 2D plan backwards from its published artifact. */
export function compileProjectWorkflow(graph: WorkflowGraph) {
  const used = new Set<string>();
  function take(node: WorkflowNode | undefined, type: string) {
    if (node?.type !== type || used.has(node.id)) throw error("projectInvalid");
    used.add(node.id);
    return node;
  }
  function input(node: WorkflowNode, port: string, type: string) {
    const edges = graph.links.filter(
      (link) => link.to === node.id && link.input === port,
    );
    if (edges.length !== 1 || edges[0]?.output !== port)
      throw error("projectInvalid");
    return take(
      graph.nodes.find(({ id }) => id === edges[0]?.from),
      type,
    );
  }
  const output = take(
    graph.nodes.find(
      ({ type, params }) =>
        type === "WorkflowOutput" && params.destination === "publish",
    ),
    "WorkflowOutput",
  );
  const quality = input(output, "APPROVED", "WorkflowQuality");
  const workbench = input(quality, "SUBMITTED", "WorkflowWorkbench");
  const mapping = input(workbench, "WORKBENCH_DRAFT", "WorkflowMapResult");
  const model = input(mapping, "WORKFLOW_RESULT", "WorkflowMultimodal");
  const dataset = input(model, "SAMPLES", "WorkflowDataset");
  const prompt = input(model, "PROMPT", "WorkflowPrompt");
  const trigger = input(dataset, "WORKFLOW_START", "WorkflowProject");
  const rework = projectImageDesigners.find(
    (value) => value === workbench.params.designer,
  );
  // Drafts saved before separate review bindings used the rework designer for both stages.
  const reviewDesigner = projectImageDesigners.find(
    (value) => value === (quality.params.reviewDesigner ?? rework),
  );
  const reviewMode = projectReviewModes.find(
    (value) => value === (quality.params.reviewMode ?? "review-edit"),
  );
  if (
    used.size !== graph.nodes.length ||
    graph.links.length !== used.size - 1 ||
    !rework ||
    !reviewDesigner ||
    !reviewMode ||
    !mapping.params.labelTemplateId ||
    workbench.params.labelTemplateId !== mapping.params.labelTemplateId
  )
    throw error("projectInvalid");
  const workbenches: ProjectWorkbenchBindings = {
    rework,
    review: { designer: reviewDesigner, mode: reviewMode },
  };
  return {
    quality,
    workbench,
    workbenches,
    mapping,
    model,
    dataset,
    prompt,
    trigger,
  };
}

/** Use the logged-in account's merchant partition, matching the prompt library. */
function merchantId() {
  const { user } = useUserStore();
  if (!user) throw error("projectResources");
  return user.merchantId ?? null;
}

/** Immutable releases are appended and never changed when a draft is edited. */
export async function listProjectWorkflowReleases() {
  if (!__WORKFLOW_EXECUTION__ && !import.meta.env.VITEST) return [];
  const merchant = merchantId();
  const records = await readMockStorage(key, isReleases);
  return (records ?? []).filter((record) => record.merchantId === merchant);
}

/** Verify the selected dataset still meets the frozen type, format and scene predicates. */
export async function assertWorkflowDataset(
  release: ProjectWorkflowRelease,
  datasetId: number,
) {
  const { entries } = await getWorkflowDatasets();
  const dataset = entries.find(({ id }) => id === datasetId);
  if (
    !dataset ||
    !release.scope.types.includes(dataset.type.toLowerCase()) ||
    (release.scope.format && dataset.format !== release.scope.format) ||
    (release.scope.sceneId &&
      !dataset.sceneIds?.some((id) => String(id) === release.scope.sceneId))
  )
    throw error("projectDataScope");
}

/** Verify each mapped field path with the existing workbench parser. */
function readMapping(fields: WorkflowNode["params"]): LlmResultMapping {
  const get = (key: string) => String(fields[key] ?? "");
  const mapping: LlmResultMapping = {
    objectsPath: get("objectsPath"),
    labelPath: get("labelPath"),
    geometryPath: get("geometryPath"),
    attributesPath: get("attributesPath"),
    tagsPath: get("tagsPath"),
    captionPath: get("captionPath"),
    geometry:
      fields.geometry === "polygon" ||
      fields.geometry === "point" ||
      fields.geometry === "skeleton"
        ? fields.geometry
        : "rectangle",
    coordinateFormat: fields.coordinateFormat === "xywh" ? "xywh" : "xyxy",
    coordinateSpace:
      fields.coordinateSpace === "normalized" ? "normalized" : "pixels",
  };
  for (const path of [
    mapping.objectsPath,
    mapping.labelPath,
    mapping.geometryPath,
    mapping.attributesPath,
    mapping.tagsPath,
    mapping.captionPath,
  ])
    readJsonPath(null, path);
  if (
    !mapping.objectsPath.trim() ||
    !mapping.labelPath.trim() ||
    !mapping.geometryPath.trim()
  )
    throw error("projectResources");
  return mapping;
}

/** Publish a validated local project plan using immutable resource snapshots. */
export async function publishProjectWorkflow(record: WorkflowRecord) {
  if (!__WORKFLOW_EXECUTION__ && !import.meta.env.VITEST)
    throw error("projectResources");
  const merchant = merchantId();
  if (useUserStore().user?.roleCode !== "R0") throw error("projectResources");
  const {
    quality,
    workbench,
    workbenches,
    mapping: node,
    model,
    dataset,
    prompt,
    trigger,
  } = compileProjectWorkflow(record.graph);
  const planId = Number(quality.params.qualityPlanId);
  const trialCount = Number(trigger.params.trialCount);
  const labelId = String(workbench.params.labelTemplateId);
  if (
    !Number.isSafeInteger(planId) ||
    planId <= 0 ||
    !Number.isSafeInteger(trialCount) ||
    trialCount < 0
  )
    throw error("projectResources");
  const [qualityPlan, templates, models, datasetTypes, labels, templateLabels] =
    await Promise.all([
      getQualityPlanDetailApi(planId),
      listDatasetPromptTemplates(),
      getWorkflowModels(),
      getWorkflowDatasetTypes(),
      getWorkflowLabelTemplates(),
      getWorkflowTemplateLabels(labelId),
    ]);
  if (merchantId() !== merchant || useUserStore().user?.roleCode !== "R0")
    throw error("projectResources");
  const selectedTemplate = templates.find(
    ({ id }) => id === prompt.params.templateId,
  );
  const selectedModel = models.multimodal.find(
    ({ value }) => value === model.params.modelId,
  );
  const labelTemplate = labels.find(({ id }) => id === labelId);
  const family = datasetTypes.find(
    ({ value, codes }) =>
      value === "image" &&
      (value === dataset.params.datasetType ||
        codes?.includes(String(dataset.params.datasetType))),
  );
  const format = String(dataset.params.format ?? "");
  const reviewPercents = [...qualityPlan.levels]
    .sort((a, b) => a.levelOrder - b.levelOrder)
    .map((level) => (level.scope === "full" ? 100 : (level.sampleRate ?? 0)));
  if (
    !selectedTemplate?.prompt.trim() ||
    !selectedModel ||
    !labelTemplate ||
    !family ||
    (format && !family.formats.includes(format)) ||
    reviewPercents.length < 1 ||
    reviewPercents.length > 3 ||
    reviewPercents.some(
      (rate) => !Number.isInteger(rate) || rate < 1 || rate > 100,
    )
  )
    throw error("projectResources");
  const bindings: unknown = JSON.parse(
    String(node.params.templateMappings ?? "{}"),
  );
  if (!bindings || typeof bindings !== "object" || Array.isArray(bindings))
    throw error("projectResources");
  const entries = Object.entries(bindings);
  if (
    !entries.length ||
    entries.some(
      ([source, target]) =>
        !source.trim() || !templateLabels.some(({ value }) => value === target),
    )
  )
    throw error("projectResources");
  const previous = await readMockStorage(key, isReleases);
  const version =
    Math.max(
      0,
      ...(previous ?? [])
        .filter((item) => item.id === record.id && item.merchantId === merchant)
        .map((item) => item.version),
    ) + 1;
  const release: ProjectWorkflowRelease = {
    id: record.id,
    name: record.name,
    version,
    merchantId: merchant,
    designer: workbenches.rework,
    workbenches,
    scope: {
      types: [family.value, ...(family.codes ?? [])].map((type) =>
        type.toLowerCase(),
      ),
      format,
      sceneId: String(dataset.params.sceneId ?? ""),
    },
    labelTemplate: {
      id: labelTemplate.id,
      name: labelTemplate.name,
      modelMatch: labelTemplate.modelMatch,
    },
    qualityPlan: { id: planId, name: qualityPlan.name, reviewPercents },
    generation: {
      prompt: selectedTemplate.prompt,
      promptTemplate: { id: selectedTemplate.id, name: selectedTemplate.name },
      modelId: selectedModel.value,
      modelName: selectedModel.label,
      trialEnabled: trialCount > 0,
      trialCount: Math.max(1, trialCount),
      mapping: readMapping(node.params),
      templateMappings: Object.fromEntries(entries),
    },
  };
  if (
    !(await compareAndSwapMockStorage(key, previous, [
      ...(previous ?? []),
      release,
    ]))
  )
    throw error("projectResources");
  return release;
}
