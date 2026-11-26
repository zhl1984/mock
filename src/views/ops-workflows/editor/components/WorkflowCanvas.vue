<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import utils from "@/utils";
import {
  PlusOutlined,
  MinusOutlined,
  DeleteOutlined,
  ExpandOutlined,
  DisconnectOutlined,
  SearchOutlined,
} from "@ant-design/icons-vue";
import type {
  WorkflowGraph,
  WorkflowLink,
  WorkflowNode,
} from "@/api/ops-workflows";
import {
  cardWidth,
  cardHeight,
  catalog,
  colors,
  connect,
  socket,
  wire,
  type Point,
} from "./canvas-model";
import WorkflowNodeCard from "./WorkflowNodeCard.vue";
const props = defineProps<{ graph: WorkflowGraph }>();
const emit = defineEmits<{ "update:graph": [graph: WorkflowGraph] }>();
const { t } = useI18n();
const root = ref<HTMLElement>(),
  search = ref<HTMLInputElement>();
const offset = ref<Point>({ x: 0, y: 0 }),
  scale = ref(1);
const selected = ref(""),
  selectedLink = ref<WorkflowLink>();
const palette = ref<Point>(),
  query = ref(""),
  message = ref("");
const pending = ref<{ from: string; output: string; end: Point }>();
type Drag = { pointer: number; start: Point; origin: Point; node?: string };
const drag = ref<Drag>();
const matching = computed(() =>
  Object.keys(catalog).filter((key) =>
    (key + t("opsCanvas.titles." + key))
      .toLowerCase()
      .includes(query.value.trim().toLowerCase()),
  ),
);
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
    const a = socket(source, link.output, true),
      b = socket(target, link.input, false);
    return a && b
      ? [
          {
            link,
            path: wire(a, b),
            color: colors[link.output as keyof typeof colors],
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
  const left = Math.min(...all.map((n) => n.x)),
    right = Math.max(...all.map((n) => n.x + cardWidth));
  const top = Math.min(...all.map((n) => n.y)),
    bottom = Math.max(...all.map((n) => n.y + cardHeight(n)));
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
function openPalette(event?: MouseEvent) {
  palette.value = world(event ? local(event) : center());
  query.value = "";
  pending.value = undefined;
  message.value = "";
  nextTick(() => search.value?.focus());
}
function add(type: string) {
  if (!palette.value) return;
  const node = {
    id: utils.createUUID(),
    type,
    x: Math.round(palette.value.x - cardWidth / 2),
    y: Math.round(palette.value.y - 19),
    params: { ...catalog[type].defaults },
  };
  emit("update:graph", { ...props.graph, nodes: [...props.graph.nodes, node] });
  handleSelect(node.id);
  root.value?.focus();
}
// Capture drags at the viewport so crossing a node or toolbar cannot interrupt them.
function begin(e: PointerEvent, node?: WorkflowNode) {
  if (drag.value || (e.button !== 0 && e.button !== 1)) return;
  handleSelect(node?.id ?? "");
  pending.value = undefined;
  message.value = "";
  drag.value = {
    pointer: e.pointerId,
    start: local(e),
    origin: node ? { x: node.x, y: node.y } : { ...offset.value },
    node: node?.id,
  };
  root.value?.setPointerCapture(e.pointerId);
  if (!node) root.value?.focus();
}
function move(e: PointerEvent) {
  const p = local(e),
    d = drag.value;
  if (pending.value) pending.value.end = world(p);
  if (!d || d.pointer !== e.pointerId) return;
  const dx = p.x - d.start.x,
    dy = p.y - d.start.y;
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
  if ((e.target as HTMLElement).closest(".wc-panel,textarea,select,input"))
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
            :class="{ 'wc-highlight': selectedLink === line.link }"
          />
        </g>
        <path v-if="preview" :d="preview" class="wc-preview" />
      </svg>
      <WorkflowNodeCard
        v-for="node in graph.nodes"
        :key="node.id"
        :node="node"
        :selected="selected === node.id"
        :active-output="pending?.from === node.id ? pending.output : undefined"
        @select="handleSelect"
        @move="begin"
        @nudge="handleNudge"
        @param="handleParam"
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
    <div v-if="palette" class="wc-panel" @pointerdown.stop @dblclick.stop>
      <label class="wc-search"
        ><SearchOutlined /><input
          ref="search"
          v-model="query"
          :aria-label="t('opsCanvas.search')"
          :placeholder="t('opsCanvas.search')"
          @keydown.enter.prevent="matching[0] && add(matching[0])"
      /></label>
      <div class="wc-results">
        <button
          v-for="key in matching"
          :key="key"
          type="button"
          @click="add(key)"
        >
          <strong>{{ t("opsCanvas.titles." + key) }}</strong
          ><small>{{ key }}</small>
        </button>
        <span v-if="!matching.length">{{ t("opsCanvas.empty") }}</span>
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
.wc-results button:hover {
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
.wc-results button {
  display: flex;
  width: 100%;
  align-items: baseline;
  justify-content: space-between;
  gap: 4px;
  padding: 8px 6px;
  border-radius: 4px;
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
