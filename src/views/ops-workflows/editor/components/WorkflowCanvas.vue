<script setup lang="ts">
import { computed, nextTick, onMounted, provide, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import utils from "@/utils";
import {
  PlusOutlined,
  MinusOutlined,
  DeleteOutlined,
  ExpandOutlined,
  DisconnectOutlined,
  SearchOutlined,
  CopyOutlined,
  ApiOutlined,
} from "@ant-design/icons-vue";
import type {
  WorkflowGraph,
  WorkflowLink,
  WorkflowNode,
  PilotModel,
} from "@/api/ops-workflows";
import { copyWorkflowNode } from "@/api/ops-workflows";
import type { SearchSnapshot } from "@/api/semantic-search/types";
import {
  cardWidth,
  cardHeight,
  catalog,
  colors,
  isCompatibleLink,
  nodePorts,
  nodeWidth,
  connect,
  socket,
  wire,
  type Point,
} from "./canvas-model";
import WorkflowNodeCard from "./WorkflowNodeCard.vue";
import {
  findWorkflowApis,
  workflowApiCategory,
  workflowApiConfig,
  workflowApiId,
  type WorkflowApi,
} from "./workflow-api-catalog";
import { isPlatformNode, platformNodes } from "./platform-workflow";
import {
  useWorkflowResources,
  workflowResourcesKey,
} from "./useWorkflowResources";
const props = defineProps<{
  graph: WorkflowGraph;
  statuses?: Record<string, string>;
  pilotModels?: PilotModel[];
  pilotScope?: { sceneId: number; activeVersion: number | null };
  pilotRun?: SearchSnapshot;
  pilotRunState?: "loading" | "ready" | "failed";
  showPilotFlow?: boolean;
  resourceAccount?: string;
  workflowId?: string;
  workflowName?: string;
}>();
const emit = defineEmits<{
  "update:graph": [graph: WorkflowGraph];
}>();
const { t } = useI18n();
const { resources, load: loadResources } = useWorkflowResources();
provide(workflowResourcesKey, resources);
const needsResources = computed(() =>
  props.graph.nodes.some((node) => isPlatformNode(node.type)),
);
watch(
  [needsResources, () => props.resourceAccount],
  ([needed]) => {
    if (needed) void loadResources();
  },
  { immediate: true },
);
const root = ref<HTMLElement>(),
  search = ref<HTMLInputElement>();
const offset = ref<Point>({ x: 0, y: 0 }),
  scale = ref(1);
const selected = ref(""),
  selectedLink = ref<WorkflowLink>();
const palette = ref<Point>(),
  query = ref(""),
  message = ref("");
const apiPalette = ref(false);
const searching = computed(() => !!query.value.trim());
type PaletteEntry = {
  id: string;
  type: string;
  title: string;
  category: string;
  signature?: string;
  api?: WorkflowApi;
};
const pending = ref<{ from: string; output: string; end: Point }>();
type Drag = {
  pointer: number;
  start: Point;
  origin: Point;
  node?: string;
  resize?: { width: number; height: number; scale: number };
};
const drag = ref<Drag>();
/** Both directories share selection behavior, while keeping their own category names. */
const paletteGroups = computed(() => {
  const term = query.value.trim().toLowerCase();
  const groups = new Map<string, PaletteEntry[]>();
  const entries: PaletteEntry[] = apiPalette.value
    ? findWorkflowApis(query.value).map((api) => {
        const signature = workflowApiId(api);
        return {
          id: signature,
          type: "CustomProcessing",
          title: api.name,
          category: t(
            "opsCanvas.custom.categories." + workflowApiCategory(api),
          ),
          signature,
          api,
        };
      })
    : Object.keys(catalog)
        .filter(
          (type) => !type.startsWith("RerankValidation") || props.showPilotFlow,
        )
        .filter((type) => !props.showPilotFlow || !isPlatformNode(type))
        .map((type) => ({
          id: type,
          type,
          title: t("opsCanvas.titles." + type),
          category: isPlatformNode(type)
            ? t("opsCanvas.custom.categories." + platformNodes[type].category)
            : type === "CustomProcessing"
              ? t("opsCanvas.custom.categories.data")
              : t("opsDriving.categories." + type),
        }))
        .filter((entry) =>
          [entry.type, entry.title, entry.category]
            .join(" ")
            .toLowerCase()
            .includes(term),
        );
  for (const entry of entries) {
    const group = groups.get(entry.category) ?? [];
    group.push(entry);
    groups.set(entry.category, group);
  }
  const categoryOrder = [
    "trigger",
    "data",
    "ai",
    "human",
    "quality",
    "control",
    "output",
  ].map((key) => t("opsCanvas.custom.categories." + key));
  const categoryRank = (category: string) => {
    const rank = categoryOrder.indexOf(category);
    return rank < 0 ? categoryOrder.length : rank;
  };
  return Array.from(groups, ([category, entries]) => ({
    category,
    entries,
  })).sort((a, b) => categoryRank(a.category) - categoryRank(b.category));
});
const transform = computed(
  () =>
    `translate(${offset.value.x}px,${offset.value.y}px) scale(${scale.value})`,
);
const grid = computed(() => ({
  backgroundSize: `${20 * scale.value}px ${20 * scale.value}px`,
  backgroundPosition: `${offset.value.x}px ${offset.value.y}px`,
}));
const nodes = computed(() => new Map(props.graph.nodes.map((n) => [n.id, n])));
const lines = computed(() =>
  props.graph.links.flatMap((link) => {
    const source = nodes.value.get(link.from),
      target = nodes.value.get(link.to);
    if (!source || !target) return [];
    const a = socket(source, link.output, true, true),
      b = socket(target, link.input, false, true);
    const kind = nodePorts(source).outputs.find(
      (port) => port.id === link.output,
    )?.kind;
    return a && b
      ? [
          {
            link,
            path: wire(a, b),
            color: colors[kind as keyof typeof colors] ?? "#bd5353",
            invalid: !isCompatibleLink(props.graph, link),
            key: JSON.stringify([link.to, link.input]),
          },
        ]
      : [];
  }),
);
const preview = computed(() => {
  const p = pending.value,
    source = p && nodes.value.get(p.from);
  const start = source && p && socket(source, p.output, true);
  return p && start ? wire(start, p.end) : "";
});

// Viewport coordinates are relative to the parent, graph coordinates persist across zoom.
function local(e: MouseEvent): Point {
  const rect = root.value!.getBoundingClientRect();
  return { x: e.clientX - rect.left, y: e.clientY - rect.top };
}
function world(p: Point): Point {
  return {
    x: (p.x - offset.value.x) / scale.value,
    y: (p.y - offset.value.y) / scale.value,
  };
}
// Toolbar operations use the center of the visible canvas.
function center(): Point {
  return {
    x: (root.value?.clientWidth ?? 0) / 2,
    y: (root.value?.clientHeight ?? 0) / 2,
  };
}
// Keep the point beneath the cursor fixed when zooming.
function zoom(factor: number, anchor = center()) {
  const before = world(anchor);
  scale.value = Math.max(0.1, Math.min(3, scale.value * factor));
  offset.value = {
    x: anchor.x - before.x * scale.value,
    y: anchor.y - before.y * scale.value,
  };
}
// Include full cards and reserve room for the floating controls.
function fit() {
  const all = props.graph.nodes,
    c = center();
  if (!all.length || !c.x || !c.y) return;
  const cards = root.value?.querySelectorAll<HTMLElement>(
    ".workflow-node-card",
  );
  const left = Math.min(...all.map((n) => n.x)),
    right = Math.max(...all.map((n) => n.x + nodeWidth(n)));
  const top = Math.min(...all.map((n) => n.y)),
    bottom = Math.max(
      ...all.map(
        (n, index) =>
          n.y +
          (cards?.[index]?.offsetHeight ||
            Math.max(cardHeight(n), n.height ?? 0)),
      ),
    );
  scale.value = Math.max(
    0.02,
    Math.min(
      1,
      (2 * c.x - 48) / (right - left),
      (2 * c.y - 108) / (bottom - top),
    ),
  );
  offset.value = {
    x: c.x - ((left + right) * scale.value) / 2,
    y: c.y - ((top + bottom) * scale.value) / 2,
  };
}
onMounted(fit);
watch(
  () => props.graph.nodes.length,
  (count, old) => {
    if (count && !old) nextTick(fit);
  },
);

// Graph edits replace only the changed node and never mutate parent props.
function updateNode(id: string, patch: Partial<WorkflowNode>) {
  emit("update:graph", {
    ...props.graph,
    nodes: props.graph.nodes.map((n) => (n.id === id ? { ...n, ...patch } : n)),
  });
}
function handleParam(id: string, key: string, value: string | number) {
  const n = nodes.value.get(id);
  if (n) updateNode(id, { params: { ...n.params, [key]: value } });
}
// Arrow-key movement uses graph units independent of the viewport zoom.
function handleNudge(n: WorkflowNode, x: number, y: number) {
  updateNode(n.id, { x: n.x + x, y: n.y + y });
}
function handleSelect(id: string) {
  selected.value = id;
  selectedLink.value = undefined;
  palette.value = undefined;
}
// Focus the canvas after pointer selection so Delete works immediately.
function selectWire(link: WorkflowLink) {
  handleSelect("");
  selectedLink.value = link;
  pending.value = undefined;
  root.value?.focus();
}
function remove() {
  const id = selected.value,
    link = selectedLink.value;
  if (!id && !link) return;
  emit("update:graph", {
    ...props.graph,
    nodes: props.graph.nodes.filter((n) => n.id !== id),
    links: props.graph.links.filter(
      (l) =>
        l.from !== id &&
        l.to !== id &&
        !(link && l.to === link.to && l.input === link.input),
    ),
  });
  handleSelect("");
  pending.value = undefined;
  message.value = "";
}
// Search can be opened at the viewport center or the double-clicked graph position.
function openPalette(event?: MouseEvent, showApis = false) {
  apiPalette.value = showApis;
  palette.value = world(event ? local(event) : center());
  query.value = "";
  pending.value = undefined;
  message.value = "";
  nextTick(() => search.value?.focus());
}
/** Drop a fresh node at the current palette position. */
function add(type: string, api?: WorkflowApi) {
  if (!palette.value) return;
  const node: WorkflowNode = {
    id: utils.createUUID(),
    type,
    x: Math.round(palette.value.x - cardWidth / 2),
    y: Math.round(palette.value.y - 19),
    params: { ...catalog[type].defaults },
  };
  if (api) {
    node.params.documentedApi = workflowApiId(api);
    node.custom = workflowApiConfig(
      api,
      t("opsCanvas.api.request"),
      t("opsCanvas.api.result"),
    );
  } else if (type === "CustomProcessing")
    node.custom = {
      name: "",
      category: "data",
      method: "pending",
      target: "",
      parameters: "{}",
      mapping: "",
      inputs: [],
      outputs: [],
    };
  const initialX = node.x;
  const cards = root.value?.querySelectorAll<HTMLElement>(
    ".workflow-node-card",
  );
  // Use rendered heights so expanded node content also reserves space.
  const occupied = props.graph.nodes.map((item, index) => ({
    left: item.x,
    right: item.x + nodeWidth(item),
    top: item.y,
    bottom:
      item.y +
      (cards?.[index]?.offsetHeight ||
        Math.max(cardHeight(item), item.height ?? 0)),
  }));
  const gap = 28;
  const height = cardHeight(node);
  const width = nodeWidth(node);
  for (const area of occupied.sort((a, b) => a.left - b.left)) {
    if (
      node.y < area.bottom + gap &&
      node.y + height + gap > area.top &&
      node.x < area.right + gap &&
      node.x + width + gap > area.left
    )
      node.x = area.right + gap;
  }
  emit("update:graph", { ...props.graph, nodes: [...props.graph.nodes, node] });
  handleSelect(node.id);
  root.value?.focus();
  if (node.x !== initialX) void nextTick(fit);
}

/** Enter selects the first visible search result without bypassing collapsed groups. */
function addFirst() {
  if (!searching.value) return;
  const entry = root.value?.querySelector<HTMLButtonElement>(
    ".wc-group[open] button",
  );
  entry?.click();
}
/** Copy the selected node without bringing its upstream or downstream wiring. */
function duplicate() {
  const source = nodes.value.get(selected.value);
  if (!source) return;
  const node = {
    ...copyWorkflowNode(source),
    id: utils.createUUID(),
    x: source.x + 36,
    y: source.y + 36,
  };
  emit("update:graph", { ...props.graph, nodes: [...props.graph.nodes, node] });
  handleSelect(node.id);
}
// Capture drags at the viewport so crossing a node or toolbar cannot interrupt them.
function begin(e: PointerEvent, node?: WorkflowNode, resize?: Drag["resize"]) {
  if (drag.value || (e.button !== 0 && e.button !== 1)) return;
  handleSelect(node?.id ?? "");
  pending.value = undefined;
  message.value = "";
  drag.value = {
    pointer: e.pointerId,
    start: local(e),
    origin: node ? { x: node.x, y: node.y } : { ...offset.value },
    node: node?.id,
    resize,
  };
  root.value?.setPointerCapture(e.pointerId);
  if (!node) root.value?.focus();
}
/** Start from the rendered height, including any expanded node details. */
function beginResize(e: PointerEvent, node: WorkflowNode, height: number) {
  if (e.button === 0)
    begin(e, node, { width: nodeWidth(node), height, scale: scale.value });
}

/** Convert pointer displacement from viewport pixels into canvas units. */
function move(e: PointerEvent) {
  const p = local(e),
    d = drag.value;
  if (pending.value) pending.value.end = world(p);
  if (!d || d.pointer !== e.pointerId) return;
  const dx = p.x - d.start.x,
    dy = p.y - d.start.y;
  if (d.node && d.resize) {
    const { width, height, scale: zoom } = d.resize;
    updateNode(d.node, {
      ...(dx && { width: nodeWidth({ width: Math.round(width + dx / zoom) }) }),
      height: Math.max(1, Math.round(height + dy / zoom)),
    });
    return;
  }
  if (d.node)
    updateNode(d.node, {
      x: Math.round(d.origin.x + dx / scale.value),
      y: Math.round(d.origin.y + dy / scale.value),
    });
  else offset.value = { x: d.origin.x + dx, y: d.origin.y + dy };
}
// A click on each port and a continuous output-to-input drag share a single commit path.
function startWire(id: string, key: string, e?: PointerEvent) {
  if (e && e.button !== 0) return;
  handleSelect(id);
  const start = socket(nodes.value.get(id)!, key, true)!;
  pending.value = { from: id, output: key, end: start };
  message.value = t("opsCanvas.selectInput");
  if (e) root.value?.setPointerCapture(e.pointerId);
}
function finishWire(id: string, key: string) {
  const p = pending.value;
  if (!p) {
    const link = props.graph.links.find((l) => l.to === id && l.input === key);
    if (link) selectWire(link);
    return;
  }
  const result = connect(props.graph, {
    from: p.from,
    output: p.output,
    to: id,
    input: key,
  });
  message.value = result ? "" : t("opsCanvas.incompatible");
  pending.value = undefined;
  if (result) emit("update:graph", result);
}
function end(e: PointerEvent) {
  if (drag.value?.pointer === e.pointerId) drag.value = undefined;
  // Captured events target the viewport; hit-test the actual release point.
  if (pending.value && root.value?.hasPointerCapture(e.pointerId)) {
    const input = document
      .elementFromPoint(e.clientX, e.clientY)
      ?.closest<HTMLElement>("[data-input]");
    if (input && root.value.contains(input))
      finishWire(input.dataset.node!, input.dataset.input!);
  }
}
function cancel() {
  pending.value = undefined;
  palette.value = undefined;
  message.value = "";
  drag.value = undefined;
}
function handleKey(e: KeyboardEvent) {
  if (e.key === "Escape") {
    cancel();
    root.value?.focus();
    return;
  }
  if ((e.target as HTMLElement).closest("input,textarea,select")) return;
  if (e.key === "Delete" || e.key === "Backspace") {
    e.preventDefault();
    remove();
  }
}
// Mouse wheels over menus and text areas keep their native scroll behavior.
function wheel(e: WheelEvent) {
  if (
    (e.target as HTMLElement).closest(
      ".wc-panel,.custom-processing-fields,.local-directory-fields,textarea,select,input",
    )
  )
    return;
  e.preventDefault();
  zoom(e.deltaY < 0 ? 1.12 : 1 / 1.12, local(e));
}
</script>
<template>
  <section
    ref="root"
    class="workflow-canvas"
    :style="grid"
    tabindex="0"
    :aria-label="t('opsCanvas.canvas')"
    @keydown="handleKey"
    @pointerdown="begin($event)"
    @pointermove="move"
    @pointerup="end"
    @pointercancel="cancel"
    @lostpointercapture="drag = undefined"
    @dblclick="openPalette($event)"
    @wheel="wheel"
  >
    <div class="wc-world" :style="{ transform }">
      <svg class="wc-wires" width="1" height="1">
        <g
          v-for="line in lines"
          :key="line.key"
          @pointerdown.stop="selectWire(line.link)"
          @dblclick.stop
        >
          <path :d="line.path" class="wc-hit" />
          <path
            :d="line.path"
            :stroke="line.color"
            class="wc-line"
            :class="{
              'wc-highlight': selectedLink === line.link,
              'wc-invalid': line.invalid,
            }"
          />
        </g>
        <path v-if="preview" :d="preview" class="wc-preview" />
      </svg>
      <WorkflowNodeCard
        v-for="node in graph.nodes"
        :key="node.id"
        :node="node"
        :graph="graph"
        :pilot-models="pilotModels"
        :pilot-scope="pilotScope"
        :pilot-run="pilotRun"
        :pilot-run-state="pilotRunState"
        :show-pilot-flow="showPilotFlow"
        :workflow-id="workflowId"
        :workflow-name="workflowName"
        :selected="selected === node.id"
        :status="statuses?.[node.type]"
        :active-output="pending?.from === node.id ? pending.output : undefined"
        @select="handleSelect"
        @move="begin"
        @resize="beginResize"
        @nudge="handleNudge"
        @param="handleParam"
        @patch="updateNode"
        @input="finishWire"
        @output="startWire"
      />
    </div>
    <div class="wc-tools" @pointerdown.stop @dblclick.stop>
      <button
        type="button"
        :aria-label="t('opsCanvas.add')"
        @click="openPalette()"
      >
        <PlusOutlined />{{ t("opsCanvas.add") }}
      </button>
      <button type="button" @click="openPalette(undefined, true)">
        <ApiOutlined />{{ t("opsCanvas.api.add") }}
      </button>
      <button
        v-if="selected"
        type="button"
        :title="t('opsCanvas.duplicate')"
        :aria-label="t('opsCanvas.duplicate')"
        @click="duplicate"
      >
        <CopyOutlined />
      </button>
      <button
        v-if="selected || selectedLink"
        type="button"
        :title="t(selectedLink ? 'opsCanvas.disconnect' : 'opsCanvas.remove')"
        :aria-label="
          t(selectedLink ? 'opsCanvas.disconnect' : 'opsCanvas.remove')
        "
        @click="remove"
      >
        <DisconnectOutlined v-if="selectedLink" /><DeleteOutlined v-else />
      </button>
    </div>
    <div
      v-if="palette"
      class="wc-panel"
      :class="{ 'wc-panel--api': apiPalette }"
      @pointerdown.stop
      @dblclick.stop
    >
      <label class="wc-search"
        ><SearchOutlined /><input
          ref="search"
          v-model="query"
          :aria-label="
            t(apiPalette ? 'opsCanvas.api.search' : 'opsCanvas.search')
          "
          :placeholder="
            t(apiPalette ? 'opsCanvas.api.search' : 'opsCanvas.search')
          "
          @keydown.enter.prevent="addFirst"
      /></label>
      <div :key="String(apiPalette)" class="wc-results">
        <details
          v-for="group in paletteGroups"
          :key="group.category"
          class="wc-group"
          :open="searching"
        >
          <summary>{{ group.category }}</summary>
          <button
            v-for="entry in group.entries"
            :key="entry.id"
            type="button"
            @click="add(entry.type, entry.api)"
          >
            <strong>{{ entry.title }}</strong>
            <small v-if="entry.signature">{{ entry.signature }}</small>
          </button>
        </details>
        <span v-if="!paletteGroups.length">{{
          t(apiPalette ? "opsCanvas.api.empty" : "opsCanvas.empty")
        }}</span>
      </div>
    </div>
    <div v-if="message" class="wc-status" role="status">{{ message }}</div>
    <div class="wc-zoom" @pointerdown.stop @dblclick.stop>
      <button
        type="button"
        :title="t('opsCanvas.zoomOut')"
        :aria-label="t('opsCanvas.zoomOut')"
        @click="zoom(1 / 1.2)"
      >
        <MinusOutlined />
      </button>
      <output>{{ Math.round(scale * 100) }}%</output>
      <button
        type="button"
        :title="t('opsCanvas.zoomIn')"
        :aria-label="t('opsCanvas.zoomIn')"
        @click="zoom(1.2)"
      >
        <PlusOutlined />
      </button>
      <button
        type="button"
        :title="t('opsCanvas.fit')"
        :aria-label="t('opsCanvas.fit')"
        @click="fit"
      >
        <ExpandOutlined />
      </button>
    </div>
  </section>
</template>
<style scoped>
.workflow-canvas {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  color: #eee;
  background-color: #202022;
  background-image: radial-gradient(#47474b 1px, transparent 1px);
  touch-action: none;
  outline-offset: -2px;
}
.wc-world {
  position: absolute;
  inset: 0;
  transform-origin: 0 0;
  pointer-events: none;
}
.wc-world :deep(.workflow-node-card) {
  pointer-events: auto;
}
.wc-wires {
  position: absolute;
  overflow: visible;
  fill: none;
}
.wc-hit {
  stroke: transparent;
  stroke-width: 16;
  pointer-events: stroke;
  cursor: pointer;
}
.wc-line,
.wc-preview {
  stroke-width: 3;
  pointer-events: none;
}
.wc-highlight {
  stroke-width: 5;
  filter: drop-shadow(0 0 2px white);
}
.wc-invalid {
  stroke: #ef7474;
  stroke-dasharray: 6 4;
}
.wc-preview {
  stroke: #e8dfb1;
  stroke-dasharray: 6 4;
}
.wc-tools,
.wc-zoom,
.wc-panel,
.wc-status {
  position: absolute;
  background: #303032;
  border: 1px solid #525255;
  border-radius: 7px;
  box-shadow: 0 3px 12px #0004;
}
.wc-tools,
.wc-zoom {
  display: flex;
  align-items: center;
  padding: 3px;
  gap: 2px;
}
.wc-tools {
  left: 12px;
  top: 12px;
}
.wc-zoom {
  right: 12px;
  bottom: 12px;
}
.wc-zoom output {
  min-width: 42px;
  text-align: center;
  font: 500 0.12rem monospace;
  color: #ceced2;
}
.wc-tools button,
.wc-zoom button,
.wc-results button {
  border: 0;
  color: inherit;
  background: none;
  cursor: pointer;
}
.wc-tools button,
.wc-zoom button {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 30px;
  min-width: 30px;
  border-radius: 4px;
}
.wc-tools button:hover,
.wc-zoom button:hover,
.wc-results button:hover,
.wc-group summary:hover {
  background: #49494c;
}
.wc-panel {
  left: 12px;
  top: 56px;
  width: min(270px, calc(100% - 24px));
  max-height: calc(100% - 68px);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.wc-panel--api {
  width: min(470px, calc(100% - 24px));
}
.wc-search {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px;
  border-bottom: 1px solid #505053;
}
.wc-search input {
  width: 100%;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
}
.wc-results {
  overflow: auto;
  padding: 4px;
}
.wc-group summary {
  padding: 8px 6px;
  border-radius: 4px;
  cursor: pointer;
  overflow-wrap: anywhere;
}
.wc-results button {
  display: flex;
  width: 100%;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  padding: 8px 6px 8px 22px;
  border-radius: 4px;
  text-align: left;
  overflow-wrap: anywhere;
}
.wc-results strong {
  font-size: 0.12rem;
  font-weight: 500;
}
.wc-results small {
  font: 0.1rem monospace;
  color: #b9b9c0;
}
.wc-results > span {
  display: block;
  padding: 12px;
}
.wc-status {
  bottom: 12px;
  left: 12px;
  padding: 5px 9px;
  font-size: 0.12rem;
  pointer-events: none;
}
</style>
