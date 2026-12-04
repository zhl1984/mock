<script setup lang="ts">
import { computed, ref, shallowRef, watch } from "vue";
import { useI18n } from "vue-i18n";
import { getWorkflowTemplateLabels } from "@/api/workflow-resources";
import type { WorkflowNode } from "@/api/ops-workflows";
import {
  mappingChoices as choices,
  mappingPaths as paths,
  mapWorkflowResponse,
  workflowLabelBindings,
} from "./workflow-result-mapping";
import WorkflowNodeSelect from "./WorkflowNodeSelect.vue";

const props = defineProps<{ params: WorkflowNode["params"] }>();
const emit = defineEmits<{ update: [params: WorkflowNode["params"]] }>();
const { t } = useI18n();
const tr = (key: string) => t("opsWorkflows.platform." + key);
const options = shallowRef<
  Awaited<ReturnType<typeof getWorkflowTemplateLabels>>
>([]);
const sourceLabel = ref("");
const targetLabel = ref("");
const labelError = ref("");
const mappings = computed(() =>
  Object.entries(workflowLabelBindings(props.params.templateMappings)),
);
const raw = ref("");
const width = ref<number>();
const height = ref<number>();
const result = ref("");
const error = ref("");
const previewReady = computed(
  () => !!raw.value.trim() && validSize(width.value) && validSize(height.value),
);

/** Conversion uses the image dimensions associated with this specific response. */
function validSize(value: number | undefined): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

/** Preview stays local and validates output with the same parser as the 2D project. */
function handlePreview() {
  const w = width.value;
  const h = height.value;
  if (!validSize(w) || !validSize(h)) return;
  try {
    result.value = JSON.stringify(
      mapWorkflowResponse(raw.value, props.params, w, h),
      null,
      2,
    );
    error.value = "";
  } catch (cause) {
    result.value = "";
    error.value =
      cause instanceof SyntaxError
        ? tr("invalidMappingJson")
        : cause instanceof Error
          ? cause.message
          : tr("trialFailed");
  }
}

/** Replace or add a model class binding for the currently selected template. */
function handleAddLabel() {
  const source = sourceLabel.value.trim();
  if (
    !source ||
    !options.value.some(({ value }) => value === targetLabel.value)
  )
    return;
  handleUpdate(
    "templateMappings",
    JSON.stringify(
      Object.fromEntries([...mappings.value, [source, targetLabel.value]]),
    ),
  );
  sourceLabel.value = "";
  targetLabel.value = "";
}

/** Remove one binding without changing the target template. */
function handleDeleteLabel(source: string) {
  handleUpdate(
    "templateMappings",
    JSON.stringify(
      Object.fromEntries(mappings.value.filter(([key]) => key !== source)),
    ),
  );
}

watch(
  () => props.params.labelTemplateId,
  async (value, _, cleanup) => {
    options.value = [];
    targetLabel.value = "";
    labelError.value = "";
    if (typeof value !== "string" || !value) return;
    let current = true;
    cleanup(() => {
      current = false;
    });
    try {
      const labels = await getWorkflowTemplateLabels(value);
      if (current) options.value = labels;
    } catch (cause) {
      if (current)
        labelError.value =
          cause instanceof Error ? cause.message : tr("loadFailed");
    }
  },
  { immediate: true },
);

/** Write new params without altering other fields or the linked model configuration. */
function handleUpdate(key: string, value: string) {
  emit("update", { ...props.params, [key]: value });
}

/** Apply text changes immediately to match the canvas save behavior. */
function handlePath(key: string, event: Event) {
  handleUpdate(key, (event.target as HTMLInputElement).value);
}

/** Match option names to the existing result vocabulary. */
function choiceOptions(values: readonly string[]) {
  return values.map((value) => ({
    value,
    label: tr("mappingOptions." + value),
  }));
}

watch([raw, width, height, () => props.params], () => {
  result.value = "";
  error.value = "";
});
</script>

<template>
  <div class="workflow-mapping-fields" @keydown.stop>
    <label v-for="path in paths" :key="path" class="wmf-field">
      <span>{{ tr(path) }}</span>
      <input :value="params[path]" @input="handlePath(path, $event)" />
    </label>
    <div v-for="(values, key) in choices" :key="key" class="wmf-field">
      <span>{{ tr(key) }}</span>
      <WorkflowNodeSelect
        :label="tr(key)"
        :value="String(params[key] ?? '')"
        :options="choiceOptions(values)"
        borderless
        @change="handleUpdate(key, $event)"
      />
    </div>
    <template v-if="params.labelTemplateId">
      <div v-for="[source, target] in mappings" :key="source" class="wmf-field">
        <span
          >{{ source }} →
          {{
            options.find(({ value }) => value === target)?.label ?? target
          }}</span
        >
        <a-button type="link" size="small" @click="handleDeleteLabel(source)">{{
          tr("deleteLabelMapping")
        }}</a-button>
      </div>
      <label class="wmf-field">
        <span>{{ tr("modelLabel") }}</span>
        <input v-model="sourceLabel" />
      </label>
      <div class="wmf-field">
        <span>{{ tr("targetLabel") }}</span>
        <WorkflowNodeSelect
          :label="tr('targetLabel')"
          :value="targetLabel"
          :options="options"
          :placeholder="tr('select')"
          borderless
          @change="targetLabel = $event"
        />
      </div>
      <a-button
        type="link"
        size="small"
        :disabled="!sourceLabel.trim() || !targetLabel"
        @click="handleAddLabel"
      >
        {{ tr("addLabelMapping") }}
      </a-button>
      <p v-if="labelError" role="alert">{{ labelError }}</p>
    </template>
    <details class="wmf-preview">
      <summary>{{ tr("mappingPreview") }}</summary>
      <label class="wmf-field">
        <span>{{ tr("mappingWidth") }}</span>
        <input v-model.number="width" type="number" min="1" />
      </label>
      <label class="wmf-field">
        <span>{{ tr("mappingHeight") }}</span>
        <input v-model.number="height" type="number" min="1" />
      </label>
      <label class="wmf-raw">
        <span>{{ tr("mappingResponse") }}</span>
        <textarea v-model="raw" rows="3" />
      </label>
      <a-button
        type="link"
        size="small"
        :disabled="!previewReady"
        @click="handlePreview"
      >
        {{ tr("convert") }}
      </a-button>
      <p v-if="error" role="alert">{{ error }}</p>
      <pre v-if="result">{{ result }}</pre>
    </details>
  </div>
</template>

<style scoped>
.wmf-field {
  display: grid;
  grid-template-columns: minmax(max-content, 1fr) minmax(0, 2fr);
  align-items: center;
  gap: 6px;
  min-height: 26px;
}
.wmf-field input,
.wmf-raw textarea {
  width: 100%;
  min-width: 0;
}
.wmf-raw {
  display: grid;
  gap: 4px;
}
.wmf-preview pre {
  max-height: 160px;
  overflow: auto;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  font: inherit;
}
</style>
