<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import type { WorkflowNode } from "@/api/ops-workflows";
import {
  cardWidth,
  catalog,
  choices,
  colors,
  fields,
  specFor,
} from "./canvas-model";
const props = defineProps<{
  node: WorkflowNode;
  selected: boolean;
  activeOutput?: string;
}>();
const emit = defineEmits<{
  select: [id: string];
  move: [event: PointerEvent, node: WorkflowNode];
  nudge: [node: WorkflowNode, x: number, y: number];
  output: [id: string, name: string, event?: PointerEvent];
  input: [id: string, name: string];
  param: [id: string, key: string, value: string | number];
}>();
const { t } = useI18n();
const spec = computed(() => specFor(props.node.type));
const title = computed(() =>
  Object.prototype.hasOwnProperty.call(catalog, props.node.type)
    ? t("opsCanvas.titles." + props.node.type)
    : props.node.type,
);
const rows = computed(() =>
  Array.from(
    {
      length: Math.max(
        Object.keys(spec.value.inputs).length,
        spec.value.outputs.length,
      ),
    },
    (_, index) => {
      const input = Object.keys(spec.value.inputs)[index],
        output = spec.value.outputs[index];
      return {
        input,
        output,
        inputColor: colors[spec.value.inputs[input]],
        outputColor: colors[output],
      };
    },
  ),
);
const widgets = computed(() =>
  Object.entries(fields(props.node)).map(([key, value]) => {
    const options = choices[key];
    // Values imported from a different ComfyUI version remain selectable.
    return {
      key,
      value,
      numeric: typeof value === "number",
      options: options && [...new Set([...options, String(value)])],
    };
  }),
);
const position = computed(() => ({
  width: cardWidth + "px",
  transform: `translate(${props.node.x}px,${props.node.y}px)`,
}));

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
</script>
<template>
  <article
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
      :title="node.type"
      :aria-label="t('opsCanvas.move', { name: title })"
      @pointerdown.stop="emit('move', $event, node)"
      @keydown="handleKey"
    >
      <span class="wnc-marker" aria-hidden="true"></span>{{ title }}
    </button>
    <div v-for="(row, i) in rows" :key="i" class="wnc-ports">
      <button
        v-if="row.input"
        type="button"
        class="wnc-socket"
        :data-input="row.input"
        :data-node="node.id"
        :title="spec.inputs[row.input]"
        @click="emit('input', node.id, row.input)"
      >
        <i :style="{ background: row.inputColor }"></i>{{ row.input }}
      </button>
      <button
        v-if="row.output"
        type="button"
        class="wnc-socket wnc-output"
        :class="{ 'wnc-active': activeOutput === row.output }"
        :title="row.output"
        @pointerdown.stop="emit('output', node.id, row.output, $event)"
        @click="handleOutputClick($event, row.output)"
      >
        {{ row.output }}<i :style="{ background: row.outputColor }"></i>
      </button>
    </div>
    <label
      v-for="w in widgets"
      :key="w.key"
      class="wnc-widget"
      :class="{ 'wnc-prompt': w.key === 'text' }"
    >
      <span>{{ w.key }}</span>
      <textarea
        v-if="w.key === 'text'"
        :value="w.value"
        @input="handleParam(w.key, false, $event)"
      ></textarea>
      <select
        v-else-if="w.options"
        :value="w.value"
        @change="handleParam(w.key, false, $event)"
      >
        <option v-for="option in w.options" :key="option" :value="option">
          {{ option }}
        </option>
      </select>
      <input
        v-else
        :type="w.numeric ? 'number' : 'text'"
        :value="w.value"
        step="any"
        @change="handleParam(w.key, w.numeric, $event)"
      />
    </label>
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
  background: #414144;
  text-align: left;
  font-weight: 600;
  cursor: grab;
  touch-action: none;
  -webkit-user-select: none;
  user-select: none;
}
.wnc-title:active {
  cursor: grabbing;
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
.wnc-widget select,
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
.wnc-widget select option {
  background: #252527;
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
