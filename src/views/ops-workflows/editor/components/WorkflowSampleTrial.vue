<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from "vue";
import { useI18n } from "vue-i18n";
import {
  preparePromptTrialSample,
  runPromptTemplateTrial,
  type PromptTemplateTrial,
} from "@/api/prompt-template-trial";
import type { WorkflowNode } from "@/api/ops-workflows";
import {
  getWorkflowPreviewSamples,
  loadWorkflowSampleImage,
} from "@/api/workflow-resources";
import WorkflowNodeSelect from "./WorkflowNodeSelect.vue";
import { mapWorkflowResponse } from "./workflow-result-mapping";

const props = defineProps<{
  prompt: string;
  model: string;
  source: WorkflowNode;
  datasets: readonly { id: number; name: string }[];
  mapping?: WorkflowNode["params"];
}>();
const { t } = useI18n();
const file = ref<File>();
const result = ref<PromptTemplateTrial>();
const mapped = ref("");
const mappingError = ref("");
const error = ref("");
const busy = ref(false);
const dataset = ref("");
const selection = ref("");
const samples = shallowRef<
  Awaited<ReturnType<typeof getWorkflowPreviewSamples>>
>([]);
const loadingSamples = ref(false);
const sampleError = ref("");
const fileInput = ref<HTMLInputElement>();
const selectedSample = computed(() =>
  samples.value.find(({ id }) => String(id) === selection.value),
);
const datasetOptions = computed(() =>
  props.datasets.map(({ id, name }) => ({ value: String(id), label: name })),
);
const sampleOptions = computed(() =>
  samples.value.map(({ id, name }) => ({
    value: String(id),
    label: name ?? String(id),
  })),
);
let revision = 0;
let sampleRequest = 0;

/** Any change to sample or connected configuration invalidates the displayed result. */
function reset() {
  revision++;
  result.value = undefined;
  error.value = "";
  mapped.value = "";
  mappingError.value = "";
}
watch(() => [props.prompt, props.model, props.mapping], reset);
watch(
  () => props.source.params,
  () => {
    clearDataset();
    reset();
  },
);
onBeforeUnmount(() => {
  sampleRequest++;
  reset();
});

/** Clear the sample list when the upstream range or input method changes. */
function clearDataset() {
  sampleRequest++;
  dataset.value = "";
  selection.value = "";
  samples.value = [];
  loadingSamples.value = false;
  sampleError.value = "";
}

/** Explicit selection limits reads to a dataset currently matched by the upstream card. */
async function handleDataset(value: string) {
  const match = props.datasets.find(({ id }) => String(id) === value);
  if (!match) return;
  clearDataset();
  file.value = undefined;
  if (fileInput.value) fileInput.value.value = "";
  reset();
  dataset.value = value;
  const request = ++sampleRequest;
  loadingSamples.value = true;
  try {
    const list = await getWorkflowPreviewSamples(match.id);
    if (request === sampleRequest) samples.value = list;
  } catch (cause) {
    if (request === sampleRequest)
      sampleError.value =
        cause instanceof Error
          ? cause.message
          : t("opsWorkflows.platform.sampleLoadFailed");
  } finally {
    if (request === sampleRequest) loadingSamples.value = false;
  }
}

/** A different sample requires a fresh model response. */
function handleSample(value: string) {
  selection.value = value;
  reset();
}

/** Only the picture explicitly selected for this trial is sent to the model. */
function handleFile(event: Event) {
  file.value = (event.target as HTMLInputElement).files?.[0];
  if (file.value) clearDataset();
  reset();
}

/** Dispatch the exact template text and model selected on the connected nodes. */
async function handleRun() {
  const sample = selectedSample.value;
  if ((!file.value && !sample) || busy.value) return;
  const input = file.value;
  const { prompt, model, mapping } = props;
  reset();
  const current = revision;
  busy.value = true;
  try {
    const sourceFile =
      input ?? (sample && (await loadWorkflowSampleImage(sample)));
    if (!sourceFile || current !== revision) return;
    const prepared = await preparePromptTrialSample(sourceFile);
    if (current !== revision) return;
    const output = await runPromptTemplateTrial(prompt, prepared.image, model);
    if (current !== revision) return;
    result.value = output;
    if (mapping) {
      // Mapping failure must not hide the model response used to diagnose it.
      try {
        mapped.value = JSON.stringify(
          mapWorkflowResponse(
            output.output,
            mapping,
            prepared.width,
            prepared.height,
            prepared.original,
          ),
          null,
          2,
        );
      } catch (cause) {
        mappingError.value =
          cause instanceof Error
            ? cause.message
            : t("opsWorkflows.platform.invalidMappingJson");
      }
    }
  } catch (cause) {
    if (current === revision)
      error.value =
        cause instanceof Error
          ? cause.message
          : t("opsWorkflows.platform.trialFailed");
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <details class="workflow-sample-trial">
    <summary>{{ t("opsWorkflows.platform.trial") }}</summary>
    <WorkflowNodeSelect
      v-if="datasetOptions.length"
      :label="t('opsWorkflows.platform.trialDataset')"
      :placeholder="t('opsWorkflows.platform.trialDataset')"
      :value="dataset"
      :options="datasetOptions"
      @change="handleDataset"
    />
    <p v-if="loadingSamples" role="status">
      {{ t("opsWorkflows.platform.sampleLoading") }}
    </p>
    <p v-else-if="sampleError" role="alert">{{ sampleError }}</p>
    <WorkflowNodeSelect
      v-else-if="dataset && sampleOptions.length"
      :label="t('opsWorkflows.platform.trialSample')"
      :placeholder="t('opsWorkflows.platform.trialSample')"
      :value="selection"
      :options="sampleOptions"
      @change="handleSample"
    />
    <p v-else-if="dataset">{{ t("opsWorkflows.platform.noSamples") }}</p>
    <label class="wst-file">
      {{ t("opsWorkflows.platform.sample") }}
      <input
        ref="fileInput"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        :disabled="busy"
        @change="handleFile"
      />
    </label>
    <a-button
      type="link"
      size="small"
      :disabled="!file && !selectedSample"
      :loading="busy"
      @click="handleRun"
    >
      {{ t("opsWorkflows.platform.trialStart") }}
    </a-button>
    <p v-if="error" role="alert">{{ error }}</p>
    <template v-if="result">
      <p>{{ result.model }}</p>
      <pre>{{ result.output }}</pre>
      <p v-if="mappingError" role="alert">{{ mappingError }}</p>
      <details v-if="mapped" open>
        <summary>{{ t("opsWorkflows.platform.mappingPreview") }}</summary>
        <pre>{{ mapped }}</pre>
      </details>
    </template>
  </details>
</template>

<style scoped>
.wst-file {
  display: block;
  margin-top: 6px;
}
.wst-file input {
  display: block;
  max-width: 100%;
}
.workflow-sample-trial pre {
  max-height: 160px;
  overflow: auto;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  font: inherit;
}
</style>
