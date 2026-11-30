<script setup lang="ts">
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import type {
  WorkflowCustom,
  WorkflowGraph,
  WorkflowNode,
  PilotModel,
} from "@/api/ops-workflows";
import type { SearchSnapshot } from "@/api/semantic-search/types";
import CustomProcessingFields from "./CustomProcessingFields.vue";
import WorkflowNodeSelect from "./WorkflowNodeSelect.vue";
import LocalDirectoryFields from "./LocalDirectoryFields.vue";
import DrivingNodeArtifacts from "./DrivingNodeArtifacts.vue";
import WorkflowPlatformFields from "./WorkflowPlatformFields.vue";
import { isPlatformNode, platformNodes } from "./platform-workflow";
import { getWorkflowApi } from "./workflow-api-catalog";
import {
  cardWidth,
  maxCardWidth,
  nodeWidth,
  catalog,
  colors,
  fields,
  isDrivingNode,
  nodePorts,
} from "./canvas-model";
const props = defineProps<{
  node: WorkflowNode;
  selected: boolean;
  activeOutput?: string;
  status?: string;
  graph?: WorkflowGraph;
  pilotModels?: PilotModel[];
  pilotScope?: { sceneId: number; activeVersion: number | null };
  pilotRun?: SearchSnapshot;
  pilotRunState?: "loading" | "ready" | "failed";
  showPilotFlow?: boolean;
  workflowId?: string;
  workflowName?: string;
}>();
const emit = defineEmits<{
  select: [id: string];
  move: [event: PointerEvent, node: WorkflowNode];
  resize: [event: PointerEvent, node: WorkflowNode, height: number];
  nudge: [node: WorkflowNode, x: number, y: number];
  output: [id: string, name: string, event?: PointerEvent];
  input: [id: string, name: string];
  param: [id: string, key: string, value: string | number];
  patch: [id: string, patch: Partial<WorkflowNode>];
}>();
const { t } = useI18n();
const card = ref<HTMLElement>();
const spec = computed(() => nodePorts(props.node));
const business = computed(() => isDrivingNode(props.node.type));
const platform = computed(() => isPlatformNode(props.node.type));
const documentedApi = computed(() =>
  getWorkflowApi(props.node.params.documentedApi),
);
const title = computed(
  () =>
    props.node.custom?.name.trim() ||
    (Object.prototype.hasOwnProperty.call(catalog, props.node.type)
      ? t("opsCanvas.titles." + props.node.type)
      : props.node.type),
);
const category = computed(() =>
  props.node.custom
    ? t("opsCanvas.custom.categories." + props.node.custom.category)
    : isPlatformNode(props.node.type)
      ? t(
          "opsCanvas.custom.categories." +
            platformNodes[props.node.type].category,
        )
      : t("opsDriving.categories." + props.node.type),
);
// Use stable category keys so the header colors are independent of translations.
const builtInCategories: Partial<Record<string, string>> = {
  RerankValidationSource: "data",
  RerankValidationModel: "ai",
  RerankValidationPrompt: "data",
  RerankValidationCaption: "ai",
  RerankValidationOutput: "output",
  DrivingSource: "data",
  DrivingPair: "data",
  LocalDirectory: "data",
  DatasetFilter: "data",
  DatasetMainImage: "data",
  DrivingAI: "ai",
  DatasetVector: "ai",
  DatasetMultimodal: "ai",
  DrivingHuman: "human",
  DrivingQC: "quality",
  DrivingRoute: "control",
  DrivingRelease: "output",
  DatasetWriteback: "output",
};
const headerCategory = computed(
  () =>
    props.node.custom?.category ??
    (isPlatformNode(props.node.type)
      ? platformNodes[props.node.type].category
      : builtInCategories[props.node.type]),
);

/** Display business labels for built-ins and author-supplied labels for dynamic ports. */
function portLabel(port: { id: string; name: string }) {
  return (
    port.name ||
    t(
      port.id === "."
        ? "opsCanvas.directory.rootFiles"
        : "opsDriving.ports." + port.id,
    )
  );
}
const drivingOptions: Record<string, string[]> = {
  rerankValidationModel: ["Qwen3-VL-Reranker-2B", "Qwen3-Reranker-0.6B"],
  calibration: ["required", "optional"],
  consistency: ["required", "optional"],
  missingPolicy: ["pause"],
  gate: ["allPassed"],
  sampleScope: ["all"],
  invalidPolicy: ["report"],
  deduplicate: ["checksum", "none"],
  vectorModel: ["configuredSearch"],
  multimodalModel: ["configuredVision"],
  resultSchema: ["structuredJson"],
  reprocess: ["failedOnly", "allSamples"],
  writeTarget: ["sourceVersion"],
  conflictPolicy: ["skipSameVersion", "saveNewVersion"],
  coordinateFrame: ["lidarFrame"],
  projection: ["pointCloudFit"],
};
const rows = computed(() =>
  Array.from(
    {
      length: Math.max(spec.value.inputs.length, spec.value.outputs.length),
    },
    (_, index) => {
      const input = spec.value.inputs[index],
        output = spec.value.outputs[index];
      return {
        input,
        output,
        inputColor: input && colors[input.kind as keyof typeof colors],
        outputColor: output && colors[output.kind as keyof typeof colors],
      };
    },
  ),
);
const widgets = computed(() =>
  (platform.value ||
  props.node.type === "LocalDirectory" ||
  props.node.type === "CustomProcessing"
    ? []
    : Object.entries(fields(props.node))
  ).map(([key, value]) => {
    const pilot = key === "rerankValidationModel" && props.pilotModels;
    const options = pilot
      ? pilot.map(({ model }) => model)
      : drivingOptions[key];
    return {
      key,
      value,
      label: business.value ? t("opsDriving.fields." + key) : key,
      numeric: typeof value === "number",
      options:
        options &&
        (pilot ? options : [...new Set([...options, String(value)])]).map(
          (option) => ({
            value: option,
            // Model IDs can include dots and must display as configured.
            label:
              key === "rerankValidationModel"
                ? option
                : t("opsDriving.options." + option),
          }),
        ),
    };
  }),
);
const selectedPilotModel = computed(() =>
  props.pilotModels?.find(
    ({ model }) => model === props.node.params.rerankValidationModel,
  ),
);
const position = computed(() => ({
  width: nodeWidth(props.node) + "px",
  minHeight:
    props.node.height === undefined ? undefined : props.node.height + "px",
  transform: `translate(${props.node.x}px,${props.node.y}px)`,
}));

/** Pass the rendered dimensions to the canvas before capturing the pointer. */
function handleResizeStart(event: PointerEvent) {
  if (card.value) emit("resize", event, props.node, card.value.offsetHeight);
}

/** Use horizontal arrows for width and vertical arrows for height. */
function handleResizeKey(event: KeyboardEvent) {
  if ((event.key === "ArrowUp" || event.key === "ArrowDown") && card.value) {
    event.preventDefault();
    emit("patch", props.node.id, {
      height: Math.max(
        1,
        card.value.offsetHeight + (event.key === "ArrowDown" ? 10 : -10),
      ),
    });
    return;
  }
  const delta =
    event.key === "ArrowLeft" ? -10 : event.key === "ArrowRight" ? 10 : 0;
  if (!delta) return;
  event.preventDefault();
  emit("patch", props.node.id, {
    width: nodeWidth({ width: nodeWidth(props.node) + delta }),
  });
}

// Commit finite numbers as numbers and preserve the original value for incomplete edits.
function handleParam(key: string, numeric: boolean, event: Event) {
  const el = event.target as HTMLInputElement;
  if (numeric && (!el.value.trim() || !Number.isFinite(Number(el.value)))) {
    el.value = String(fields(props.node)[key]);
    return;
  }
  emit("param", props.node.id, key, numeric ? Number(el.value) : el.value);
}
// A keyboard user can adjust node positions while the title has focus.
function handleKey(event: KeyboardEvent) {
  const step: Record<string, [number, number]> = {
    ArrowLeft: [-10, 0],
    ArrowRight: [10, 0],
    ArrowUp: [0, -10],
    ArrowDown: [0, 10],
  };
  const delta = step[event.key];
  if (!delta) return;
  event.preventDefault();
  emit("nudge", props.node, ...delta);
}
// Native keyboard activation has no preceding pointerdown.
function handleOutputClick(event: MouseEvent, key: string) {
  if (event.detail === 0) emit("output", props.node.id, key);
}

/** Forward card changes to the graph owner without changing the original links. */
function updateCustom(custom: WorkflowCustom) {
  emit("patch", props.node.id, { custom });
}

/** Persist only the directory manifest and selected routes. */
function updateDirectory(params: WorkflowNode["params"]) {
  emit("patch", props.node.id, { params });
}
</script>
<template>
  <article
    ref="card"
    class="workflow-node-card"
    :class="{ 'wnc-selected': selected }"
    :style="position"
    @pointerdown.stop="emit('select', node.id)"
    @focusin="emit('select', node.id)"
    @dblclick.stop
  >
    <button
      type="button"
      class="wnc-title"
      :data-category="headerCategory"
      :title="node.type"
      :aria-label="t('opsCanvas.move', { name: title })"
      @pointerdown.stop="emit('move', $event, node)"
      @keydown="handleKey"
    >
      <span class="wnc-marker" aria-hidden="true"></span
      ><span class="wnc-title-text">{{ title }}</span>
    </button>
    <div v-for="(row, i) in rows" :key="i" class="wnc-ports">
      <button
        v-if="row.input"
        type="button"
        class="wnc-socket"
        :data-input="row.input.id"
        :data-node="node.id"
        :title="portLabel(row.input)"
        @click="emit('input', node.id, row.input.id)"
      >
        <i :style="{ background: row.inputColor }"></i
        ><span>{{ portLabel(row.input) }}</span>
      </button>
      <button
        v-if="row.output"
        type="button"
        class="wnc-socket wnc-output"
        :class="{ 'wnc-active': activeOutput === row.output.id }"
        :title="portLabel(row.output)"
        @pointerdown.stop="emit('output', node.id, row.output.id, $event)"
        @click="handleOutputClick($event, row.output.id)"
      >
        <span>{{ portLabel(row.output) }}</span
        ><i :style="{ background: row.outputColor }"></i>
      </button>
    </div>
    <div v-if="business" class="wnc-business">
      {{ category }}<span v-if="status"> · {{ status }}</span>
    </div>
    <details v-if="documentedApi" class="wnc-api" open>
      <summary>{{ t("opsCanvas.api.details") }}</summary>
      <div>{{ documentedApi.name }}</div>
      <div>{{ documentedApi.module }}</div>
      <code>{{ documentedApi.method }} {{ documentedApi.path }}</code>
    </details>
    <component
      :is="w.options ? 'div' : 'label'"
      v-for="w in widgets"
      :key="w.key"
      class="wnc-widget"
      :class="{ 'wnc-prompt': w.key === 'text' }"
    >
      <span>{{ w.label }}</span>
      <textarea
        v-if="w.key === 'text'"
        :value="w.value"
        @input="handleParam(w.key, false, $event)"
      ></textarea>
      <WorkflowNodeSelect
        v-else-if="w.options"
        :label="w.label"
        :value="String(w.value)"
        :options="w.options"
        class="wnc-select"
        borderless
        @change="emit('param', node.id, w.key, $event)"
      />
      <input
        v-else
        :type="w.numeric ? 'number' : 'text'"
        :value="w.value"
        :title="String(w.value)"
        :step="w.key === 'confidence' ? 0.01 : 'any'"
        @change="handleParam(w.key, w.numeric, $event)"
      />
    </component>
    <CustomProcessingFields
      v-if="node.custom"
      :custom="node.custom"
      @update="updateCustom"
    />
    <LocalDirectoryFields
      v-if="node.type === 'LocalDirectory'"
      :node="node"
      @update="updateDirectory"
    />
    <WorkflowPlatformFields
      v-if="platform && graph"
      :node="node"
      :graph="graph"
      :pilot-run="pilotRun"
      :workflow-id="workflowId"
      :workflow-name="workflowName"
      @update="emit('patch', node.id, { params: $event })"
    />
    <p
      v-if="node.type === 'RerankValidationModel' && pilotModels"
      class="pd-l-8 pd-r-8"
    >
      {{
        selectedPilotModel
          ? t("opsWorkflows.pilotModelDetails", {
              input: t(
                selectedPilotModel.input === "text"
                  ? "opsWorkflows.pilotTextInput"
                  : "opsWorkflows.pilotImageInput",
              ),
              revision: selectedPilotModel.revision,
            })
          : t("opsWorkflows.pilotNoModel")
      }}
    </p>
    <DrivingNodeArtifacts
      v-if="business && graph"
      :node="node"
      :graph="graph"
      :pilot-scope="pilotScope"
      :pilot-run="pilotRun"
      :pilot-run-state="pilotRunState"
      :show-pilot-flow="showPilotFlow"
    />
    <div
      class="wnc-resize"
      role="separator"
      tabindex="0"
      aria-orientation="vertical"
      :aria-label="t('opsCanvas.resize', { name: title })"
      :aria-valuemin="cardWidth"
      :aria-valuemax="maxCardWidth"
      :aria-valuenow="nodeWidth(node)"
      @pointerdown.stop="handleResizeStart"
      @keydown="handleResizeKey"
    ></div>
  </article>
</template>
<style scoped>
.workflow-node-card {
  position: absolute;
  left: 0;
  top: 0;
  padding-bottom: 10px;
  box-sizing: border-box;
  border-radius: 7px;
  color: #e8e8e8;
  background: #323234;
  box-shadow:
    0 0 0 1px #535356,
    0 4px 10px #0004;
  font:
    400 0.13rem/1.25 system-ui,
    sans-serif;
  color-scheme: dark;
}
.wnc-selected {
  outline: 2px solid #aeb4bf;
  z-index: 1;
}
.wnc-resize {
  position: absolute;
  right: 0;
  bottom: 0;
  width: 16px;
  height: 16px;
  cursor: nwse-resize;
  touch-action: none;
}
.wnc-resize::after {
  content: "";
  position: absolute;
  right: 3px;
  bottom: 3px;
  width: 7px;
  height: 7px;
  border-right: 2px solid currentColor;
  border-bottom: 2px solid currentColor;
  opacity: 0.7;
}
.wnc-title,
.wnc-socket {
  border: 0;
  color: inherit;
  font: inherit;
  display: flex;
  align-items: center;
}
.wnc-title {
  height: 38px;
  width: 100%;
  gap: 9px;
  padding: 0 11px;
  border-radius: 7px 7px 0 0;
  background: var(--wnc-header-bg, #414144);
  text-align: left;
  font-weight: 600;
  cursor: grab;
  touch-action: none;
  -webkit-user-select: none;
  user-select: none;
}
.wnc-title[data-category="data"] {
  --wnc-header-bg: #294e76;
}
.wnc-title[data-category="trigger"] {
  --wnc-header-bg: #4b5268;
}
.wnc-title[data-category="ai"] {
  --wnc-header-bg: #55417c;
}
.wnc-title[data-category="human"] {
  --wnc-header-bg: #764921;
}
.wnc-title[data-category="quality"] {
  --wnc-header-bg: #225a63;
}
.wnc-title[data-category="control"] {
  --wnc-header-bg: #743b51;
}
.wnc-title[data-category="output"] {
  --wnc-header-bg: #305e39;
}
.wnc-title:active {
  cursor: grabbing;
}
.wnc-title-text,
.wnc-socket span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.wnc-socket {
  min-width: 0;
}
.wnc-socket i,
.wnc-marker {
  flex-shrink: 0;
}
.wnc-marker {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #909095;
}
.wnc-ports {
  display: flex;
  align-items: center;
  height: 24px;
}
.wnc-socket {
  height: 100%;
  gap: 6px;
  background: none;
  padding: 0 4px;
  cursor: crosshair;
  font-size: 0.11rem;
}
.wnc-socket i {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  box-shadow: inset 0 0 0 1px #0005;
  pointer-events: none;
}
.wnc-socket:hover i,
.wnc-active i {
  outline: 2px solid #eee;
}
.wnc-output {
  margin-left: auto;
}
.wnc-business {
  padding: 4px 10px 0;
  height: 24px;
  color: #c5c5cb;
  box-sizing: border-box;
}
.wnc-api {
  margin: 4px 9px;
  overflow-wrap: anywhere;
}
.wnc-api summary {
  cursor: pointer;
}
.wnc-widget {
  box-sizing: border-box;
  display: flex;
  align-items: center;
  gap: 6px;
  height: 26px;
  margin: 4px 9px 0;
  padding: 0 8px;
  background: #252527;
  border: 1px solid #525255;
  border-radius: 5px;
  font-size: 0.11rem;
  color: #bebec4;
}
.wnc-widget input,
.wnc-widget textarea {
  box-sizing: border-box;
  min-width: 0;
  flex: 1;
  border: 0;
  background: transparent;
  color: #eee;
  font: inherit;
  text-align: right;
}
.wnc-select {
  flex: 1;
  text-align: right;
}
.wnc-prompt {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  height: 84px;
  gap: 2px;
  padding: 5px 7px;
}
.wnc-widget textarea {
  text-align: left;
  resize: none;
}
</style>
