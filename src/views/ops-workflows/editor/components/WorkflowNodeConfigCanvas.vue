<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from "vue";
import type { WorkflowGraph } from "@/api/ops-workflows";
import { mountNodeCanvas } from "../../../../../designs/workflow-node-config/canvas.js";
import canvasStyles from "../../../../../designs/workflow-node-config/canvas.css?raw";
import canvasPage from "../../../../../designs/workflow-node-config/index.html?raw";
import { createWorkflowPreviewSource } from "../../../../../designs/workflow-node-config/resources";

const props = defineProps<{ graph: WorkflowGraph }>();
const host = ref<HTMLElement>();
let canvas: ReturnType<typeof mountNodeCanvas> | undefined;

onMounted(() => {
  if (!host.value) return;
  // Share the canvas markup with the standalone preview and isolate its styles.
  const root = host.value.attachShadow({ mode: "open" });
  const page = new DOMParser().parseFromString(canvasPage, "text/html");
  const style = document.createElement("style");
  style.textContent = canvasStyles;
  root.append(style, ...Array.from(page.body.children));
  canvas = mountNodeCanvas(root, createWorkflowPreviewSource(), {
    graph: props.graph,
  });
});

onBeforeUnmount(() => canvas?.dispose());

/** Read live inputs and canvas positions when the page saves the workflow. */
function getGraph(): WorkflowGraph {
  return canvas?.getGraph() ?? props.graph;
}

defineExpose({ getGraph });
</script>

<template>
  <div ref="host" class="workflow-node-config-canvas"></div>
</template>
