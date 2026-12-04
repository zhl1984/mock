<script setup lang="ts">
import { workflowExecutionEnabled } from "@/api/ops-workflows";
import { computed, inject, shallowRef, watch } from "vue";
import { useI18n } from "vue-i18n";
import type { WorkflowGraph, WorkflowNode } from "@/api/ops-workflows";
import type { SearchSnapshot } from "@/api/semantic-search/types";
import {
  connectedTemplate,
  isPlatformNode,
  platformNodes,
  upstream,
} from "./platform-workflow";
import { workflowResourcesKey } from "./useWorkflowResources";
import WorkflowNodeSelect from "./WorkflowNodeSelect.vue";
import WorkflowSampleTrial from "./WorkflowSampleTrial.vue";
import WorkflowMappingFields from "./WorkflowMappingFields.vue";
import WorkflowDatasetWriteback from "./WorkflowDatasetWriteback.vue";
import { getQualityPlanListApi } from "@/api/workflow-resources";
import {
  projectImageDesigners,
  projectReviewModes,
} from "@/api/llm-image-project/workbench-binding";

const props = defineProps<{
  node: WorkflowNode;
  graph: WorkflowGraph;
  pilotRun?: SearchSnapshot;
  workflowId?: string;
  workflowName?: string;
}>();
const emit = defineEmits<{ update: [params: WorkflowNode["params"]] }>();
const resources = inject(workflowResourcesKey);
const { t } = useI18n();
const tr = (key: string) => t("opsWorkflows.platform." + key);
const kind = computed(() => props.node.type);
// Reflect the same defaults as publication when opening drafts saved before binding fields existed.
const params = computed(() => {
  const { type, params } = props.node;
  return isPlatformNode(type)
    ? { ...platformNodes[type].defaults, ...params }
    : params;
});
const state = computed(() => resources?.value);
const qualityOptions = shallowRef<Option[]>([]);
const qualityError = shallowRef("");
watch(
  [kind, state],
  async ([nodeType], _, cleanup) => {
    if (nodeType !== "WorkflowQuality" || state.value?.loading) return;
    let current = true;
    cleanup(() => {
      current = false;
    });
    try {
      const { list } = await getQualityPlanListApi({ pageSize: 100 });
      if (current)
        qualityOptions.value = list.map(({ id, name }) => ({
          value: String(id),
          label: name,
        }));
    } catch (cause) {
      if (current)
        qualityError.value =
          cause instanceof Error ? cause.message : tr("loadFailed");
    }
  },
  { immediate: true },
);
const types = computed(() => state.value?.types ?? []);
const type = computed(() =>
  types.value.find(
    ({ value, codes }) =>
      value === params.value.datasetType ||
      codes?.includes(String(params.value.datasetType)),
  ),
);
const template = computed(() =>
  connectedTemplate(props.graph, props.node, state.value?.templates ?? []),
);
const mappedSource = computed(() =>
  upstream(props.graph, props.node, "WORKBENCH_DRAFT"),
);
const upstreamModel = computed(() => {
  if (kind.value !== "WorkflowOutput") return undefined;
  const fromMapping = mappedSource.value;
  return fromMapping
    ? upstream(props.graph, fromMapping, "WORKFLOW_RESULT")
    : upstream(props.graph, props.node, "WORKFLOW_RESULT");
});
const sampleSource = computed(() => {
  const model = upstreamModel.value ?? props.node;
  return upstream(props.graph, model, "SAMPLES");
});
const datasetsOfType = computed(() => {
  const source =
    kind.value === "WorkflowDataset" ? props.node : sampleSource.value;
  if (source?.type !== "WorkflowDataset") return [];
  const entry = types.value.find(
    ({ value, codes }) =>
      value === source.params.datasetType ||
      codes?.includes(String(source.params.datasetType)),
  );
  if (!entry) return [];
  const codes = [entry.value, ...(entry.codes ?? [])].map((code) =>
    code.toLowerCase(),
  );
  return (state.value?.datasets ?? []).filter(({ type }) =>
    codes.includes(type.toLowerCase()),
  );
});
const datasetMatches = computed(() => {
  const { format, sceneId } =
    (kind.value === "WorkflowDataset" ? props.node : sampleSource.value)
      ?.params ?? {};
  return datasetsOfType.value.filter(
    (entry) =>
      (!format || entry.format === format) &&
      (!sceneId || entry.sceneIds?.some((id) => String(id) === sceneId)),
  );
});
const unknownDatasets = computed(() => {
  const { format, sceneId } = params.value;
  return datasetsOfType.value.filter(
    (entry) =>
      (!format || !entry.format || entry.format === format) &&
      (!sceneId ||
        !entry.sceneIds ||
        entry.sceneIds.some((id) => String(id) === sceneId)) &&
      ((format && !entry.format) || (sceneId && !entry.sceneIds)),
  ).length;
});
const datasetSummary = computed(() =>
  t("opsWorkflows.platform.datasetSummary", {
    datasets: datasetMatches.value.length,
    samples: datasetMatches.value.reduce(
      (total, entry) => total + entry.count,
      0,
    ),
  }),
);
const outputKinds = computed(() =>
  (template.value?.types ?? [])
    .map((value) => t("promptTemplates.types." + value))
    .join("、"),
);
const shape = computed(() => {
  if (mappedSource.value || kind.value === "WorkflowMapResult")
    return tr("mappedResult");
  if (
    upstreamModel.value?.type === "WorkflowRerank" ||
    kind.value === "WorkflowRerank"
  )
    return tr("scoreShape");
  if (!template.value) return "";
  // Template types are declared expectations. Only a runtime response can establish its exact shape.
  return outputKinds.value
    ? t("opsWorkflows.platform.modelShape", { types: outputKinds.value })
    : tr("rawShape");
});
const latestRanking = computed(() => {
  const task = props.pilotRun?.rerank;
  if (
    !task ||
    kind.value !== "WorkflowOutput" ||
    upstreamModel.value?.type !== "WorkflowRerank"
  )
    return undefined;
  const results = task.results.filter(
    ({ rerankScore }) =>
      task.threshold === null || rerankScore >= task.threshold,
  );
  results.sort(
    (a, b) =>
      b.rerankScore - a.rerankScore || a.sampleId.localeCompare(b.sampleId),
  );
  return { task, results };
});
const mediaIssue = computed(() => {
  const source = sampleSource.value;
  const code = source?.params.datasetType;
  return (
    source?.type === "WorkflowDataset" &&
    !!code &&
    !types.value.some(
      (entry) =>
        (entry.value === code || entry.codes?.includes(String(code))) &&
        (entry.value === "image" ||
          /^(image|image_2d|2d_image)$/i.test(entry.value)),
    )
  );
});
const canPreview = computed(
  () =>
    upstreamModel.value?.type === "WorkflowMultimodal" &&
    params.value.destination === "preview",
);
const isWriteback = computed(
  () =>
    import.meta.env.DEV &&
    kind.value === "WorkflowOutput" &&
    params.value.destination === "dataset",
);
const writebackScope = computed(() => {
  const source = sampleSource.value;
  // This local executor supports raw image results from the manual trigger path.
  if (
    !isWriteback.value ||
    mappedSource.value ||
    mediaIssue.value ||
    upstreamModel.value?.type !== "WorkflowMultimodal" ||
    source?.type !== "WorkflowDataset" ||
    upstream(props.graph, source, "WORKFLOW_START")?.type !== "WorkflowManual"
  )
    return undefined;
  return source;
});
const activeModel = computed(() =>
  state.value?.models.find(
    ({ value }) => value === (upstreamModel.value ?? props.node).params.modelId,
  ),
);
const linkState = computed(() => {
  if (kind.value === "WorkflowMultimodal" && !sampleSource.value)
    return tr("missingSamples");
  if (kind.value === "WorkflowMultimodal" && mediaIssue.value)
    return tr("incompatibleMedia");
  if (kind.value === "WorkflowMultimodal" && !template.value)
    return tr("missingPrompt");
  if (
    kind.value === "WorkflowCandidates" &&
    !upstream(props.graph, props.node, "SEARCH_CONTEXT")
  )
    return tr("missingSearch");
  if (
    kind.value === "WorkflowCaptions" &&
    !upstream(props.graph, props.node, "RERANK_CANDIDATES")
  )
    return tr("missingCandidates");
  if (
    kind.value === "WorkflowOutput" &&
    !upstreamModel.value &&
    !mappedSource.value &&
    !upstream(props.graph, props.node, "APPROVED")
  )
    return tr("missingResult");
  if (
    kind.value === "WorkflowMapResult" &&
    !upstream(props.graph, props.node, "WORKFLOW_RESULT")
  )
    return tr("missingResult");
  if (kind.value === "WorkflowWorkbench") {
    if (!mappedSource.value) return tr("missingDraft");
    if (!params.value.labelTemplateId) return tr("labelTemplateRequired");
    if (
      !state.value?.loading &&
      !state.value?.labels.some(({ id }) => id === params.value.labelTemplateId)
    )
      return tr("incompatibleTemplate");
    if (
      params.value.labelTemplateId !== mappedSource.value.params.labelTemplateId
    )
      return tr("mappingTemplateMismatch");
    return "";
  }
  if (
    kind.value === "WorkflowQuality" &&
    !upstream(props.graph, props.node, "SUBMITTED")
  )
    return tr("missingSubmission");
  if (
    kind.value === "WorkflowRerank" &&
    !upstream(props.graph, props.node, "RERANK_CANDIDATES")
  )
    return tr("missingCandidates");
  if (
    kind.value === "WorkflowRerank" &&
    params.value.inputType === "text" &&
    !upstream(props.graph, props.node, "CAPTIONS")
  )
    return tr("missingCaptions");
  return "";
});
type Option = { value: string; label: string };
const options = (key: string, values: string[]): Option[] =>
  values.map((value) => ({ value, label: tr(key + "." + value) }));
const all = computed(() => ({ value: "", label: tr("all") }));
const designerOptions = computed(() =>
  options("projectDesigners", [...projectImageDesigners]),
);
const selectFields = computed(() => {
  switch (kind.value) {
    case "WorkflowProject":
      return [
        {
          key: "trialCount",
          options: ["0", "1", "5", "10", "20"].map((value) => ({
            value,
            label: value,
          })),
        },
      ];
    case "WorkflowQuality":
      return [
        { key: "qualityPlanId", options: qualityOptions.value },
        { key: "reviewDesigner", options: designerOptions.value },
        {
          key: "reviewMode",
          options: options("reviewModes", [...projectReviewModes]),
        },
      ];
    case "WorkflowDataset":
      return [
        {
          key: "datasetType",
          options: types.value.map(({ value, label }) => ({
            value,
            label: label || t("datasetImport.types." + value),
          })),
        },
        {
          key: "format",
          options: [
            all.value,
            ...(type.value?.formats ?? []).map((value) => ({
              value,
              label: t(
                "datasetImport.formats." + value,
                {},
                { default: value },
              ),
            })),
          ],
        },
        {
          key: "sceneId",
          options: [
            all.value,
            ...(state.value?.scenes ?? []).map(({ id, name }) => ({
              value: String(id),
              label: name,
            })),
          ],
        },
      ];
    case "WorkflowCandidates":
      return [
        {
          key: "candidatePolicy",
          options: options("candidate", ["page", "top"]),
        },
        {
          key: "recall",
          options: ["20", "50", "100"].map((value) => ({
            value,
            label: value,
          })),
        },
      ];
    case "WorkflowPrompt":
      return [
        {
          key: "templateId",
          options: (state.value?.templates ?? []).map(({ id, name }) => ({
            value: id,
            label: name,
          })),
        },
      ];
    case "WorkflowMultimodal":
      return [{ key: "modelId", options: state.value?.models ?? [] }];
    case "WorkflowMapResult":
    case "WorkflowWorkbench": {
      const labelTemplate = {
        key: "labelTemplateId",
        options: (state.value?.labels ?? []).map(({ id, name }) => ({
          value: id,
          label: name,
        })),
      };
      return kind.value === "WorkflowMapResult"
        ? [labelTemplate]
        : [
            {
              key: "designer",
              options: designerOptions.value,
            },
            labelTemplate,
          ];
    }
    case "WorkflowRerank":
      return [
        {
          key: "modelId",
          options: (state.value?.rerankers ?? []).map(({ model }) => ({
            value: model,
            label: model,
          })),
        },
      ];
    case "WorkflowOutput":
      return [
        {
          key: "destination",
          options: options(
            "destinations",
            upstream(props.graph, props.node, "APPROVED")
              ? ["publish"]
              : upstreamModel.value?.type === "WorkflowRerank"
                ? ["preview", "search"]
                : ["preview", "dataset"],
          ),
        },
      ];
    default:
      return [];
  }
});

/** Keep resource IDs in the graph and clear format when its parent type changes. */
function handleSelect(key: string, value: string) {
  const next = { ...params.value, [key]: value };
  if (key === "datasetType") next.format = "";
  if (key === "labelTemplateId" && kind.value === "WorkflowMapResult")
    next.templateMappings = "{}";
  if (key === "modelId" && kind.value === "WorkflowRerank")
    next.inputType =
      state.value?.rerankers.find(({ model }) => model === value)?.input ??
      "image";
  emit("update", next);
}

/** Commit valid edits immediately so a subsequent node change or save keeps the threshold. */
function handleThreshold(event: Event) {
  const input = event.target as HTMLInputElement;
  const value = input.valueAsNumber;
  if (Number.isFinite(value) && value >= 0 && value <= 1)
    emit("update", { ...params.value, relevance: value });
}

/** Restore the last valid threshold after an incomplete numeric edit. */
function restoreThreshold(event: FocusEvent) {
  const input = event.target as HTMLInputElement;
  input.value = String(params.value.relevance ?? 0.5);
}
</script>

<template>
  <div class="workflow-platform-fields" @keydown.stop>
    <div v-for="field in selectFields" :key="field.key" class="wpf-field">
      <span>{{ tr(field.key) }}</span>
      <WorkflowNodeSelect
        :label="tr(field.key)"
        :value="String(params[field.key] ?? '')"
        :options="field.options"
        :placeholder="tr('select')"
        borderless
        @change="handleSelect(field.key, $event)"
      />
    </div>
    <label v-if="kind === 'WorkflowRerank'" class="wpf-field">
      <span>{{ tr("relevance") }}</span>
      <input
        type="number"
        min="0"
        max="1"
        step="0.01"
        :value="params.relevance"
        @input="handleThreshold"
        @blur="restoreThreshold"
      />
    </label>
    <p
      v-if="
        state?.loading && selectFields.some((field) => !field.options.length)
      "
    >
      {{ tr("loading") }}
    </p>
    <p
      v-else-if="
        state?.unavailable.length &&
        selectFields.some((field) => !field.options.length)
      "
    >
      {{ tr("loadFailed") }}
    </p>
    <p v-if="linkState" role="status">{{ linkState }}</p>
    <p v-if="qualityError" role="alert">{{ qualityError }}</p>
    <WorkflowMappingFields
      v-if="kind === 'WorkflowMapResult'"
      :params="params"
      @update="emit('update', $event)"
    />
    <p v-if="kind === 'WorkflowCaptions' && !linkState">
      {{ tr("captionSource") }}
    </p>
    <details
      v-if="kind === 'WorkflowDataset' && type && !state?.loading"
      class="wpf-details"
    >
      <summary>{{ datasetSummary }}</summary>
      <p v-if="state?.unavailable.includes('datasets')">
        {{ tr("partialDatasets") }}
      </p>
      <p v-if="unknownDatasets">
        {{
          t("opsWorkflows.platform.unknownDatasets", { count: unknownDatasets })
        }}
      </p>
      <p
        v-if="
          !datasetMatches.length &&
          !unknownDatasets &&
          !state?.unavailable.includes('datasets')
        "
      >
        {{ tr("noDatasets") }}
      </p>
      <p v-for="entry in datasetMatches" :key="entry.id">
        {{ entry.name }} · {{ entry.id }} · {{ entry.count }}
      </p>
    </details>
    <p v-if="kind === 'WorkflowRerank' && params.modelId">
      {{ tr(params.inputType === "text" ? "textInput" : "imageInput") }}
    </p>
    <details
      v-if="template"
      class="wpf-details"
      :open="kind === 'WorkflowPrompt'"
    >
      <summary>
        {{ template.name }} · {{ outputKinds || tr("undeclaredType") }}
      </summary>
      <p>{{ tr("templateId") }} {{ template.id }}</p>
      <pre>{{ template.prompt }}</pre>
    </details>
    <p v-if="shape">{{ shape }}</p>
    <details v-if="latestRanking" class="wpf-details" open>
      <summary>
        {{
          t("opsWorkflows.flowRunVersion", {
            version: latestRanking.task.workflowVersionId ?? "",
          })
        }}
      </summary>
      <p>{{ latestRanking.task.model }}</p>
      <p>
        {{
          t("opsWorkflows.flowRetained", {
            threshold: latestRanking.task.threshold ?? tr("all"),
            retained: latestRanking.results.length,
          })
        }}
      </p>
      <p
        v-for="entry in latestRanking.results.slice(0, 5)"
        :key="entry.sampleId"
      >
        {{
          t("opsWorkflows.flowScoreSample", {
            id: entry.sampleId,
            score: entry.rerankScore.toFixed(4),
          })
        }}
      </p>
    </details>
    <WorkflowSampleTrial
      v-if="
        workflowExecutionEnabled &&
        canPreview &&
        template &&
        activeModel &&
        !mediaIssue &&
        sampleSource?.params.datasetType
      "
      :prompt="template.prompt"
      :model="activeModel.value"
      :source="sampleSource"
      :datasets="datasetMatches"
      :mapping="mappedSource?.params"
    />
    <WorkflowDatasetWriteback
      v-else-if="
        workflowExecutionEnabled &&
        isWriteback &&
        writebackScope &&
        template &&
        activeModel &&
        !state?.loading
      "
      :workflow-id="workflowId"
      :workflow-name="workflowName"
      :node-id="node.id"
      :source="writebackScope"
      :datasets="datasetMatches"
      :template="template"
      :model="activeModel.value"
      :partial="state?.unavailable.includes('datasets')"
    />
    <p v-else-if="isWriteback && !writebackScope">
      {{ tr("writebackManual") }}
    </p>
    <p v-else-if="kind === 'WorkflowOutput' && upstreamModel && !latestRanking">
      {{ tr("previewOnly") }}
    </p>
  </div>
</template>

<style scoped>
.workflow-platform-fields {
  margin: 4px 9px 0;
  overflow-wrap: anywhere;
}
.wpf-field {
  display: grid;
  grid-template-columns: minmax(max-content, 1fr) minmax(0, 2fr);
  align-items: center;
  gap: 6px;
  min-height: 26px;
}
.wpf-field input {
  width: 100%;
  min-width: 0;
}
.wpf-details pre {
  max-height: 128px;
  overflow: auto;
  white-space: pre-wrap;
  font: inherit;
}
.workflow-platform-fields p {
  margin: 5px 0;
}
</style>
