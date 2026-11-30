<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import type { WorkflowGraph, WorkflowNode } from "@/api/ops-workflows";
import type { SearchSnapshot } from "@/api/semantic-search/types";
import { nodePorts } from "./canvas-model";

const props = defineProps<{
  graph: WorkflowGraph;
  node: WorkflowNode;
  pilotScope?: { sceneId: number; activeVersion: number | null };
  pilotRun?: SearchSnapshot;
  pilotRunState?: "loading" | "ready" | "failed";
  showPilotFlow?: boolean;
}>();
const { t } = useI18n();
const pilotStep = computed(() => {
  if (!props.showPilotFlow) return undefined;
  switch (props.node.type) {
    case "RerankValidationSource":
      return "source";
    case "RerankValidationModel":
      return "model";
    case "RerankValidationOutput":
      return "output";
    default:
      return undefined;
  }
});

/** 用同一个样本串联三个节点，分数和数量只从已保存的任务取得。 */
const trace = computed(() => {
  const run = props.pilotRun;
  const task = run?.rerank;
  if (!run || !task) return;
  const retained = task.results
    .filter(
      ({ rerankScore }) =>
        task.threshold === null || rerankScore >= task.threshold,
    )
    .sort(
      (a, b) =>
        b.rerankScore - a.rerankScore || a.sampleId.localeCompare(b.sampleId),
    );
  const sampleId =
    retained[0]?.sampleId ?? task.results[0]?.sampleId ?? task.sampleIds[0];
  const hit = run.hits.find((item) => item.sampleId === sampleId);
  const score = task.results.find(
    (item) => item.sampleId === sampleId,
  )?.rerankScore;
  return {
    version: task.workflowVersionId ?? "",
    query: run.query.text,
    datasets: run.query.datasetIds.join("、"),
    recalled: run.hits.length,
    selected: task.sampleIds.length,
    input: t(
      task.inputType === "text"
        ? "opsWorkflows.pilotTextInput"
        : "opsWorkflows.pilotImageInput",
    ),
    model: task.model,
    sent: task.sent ?? 0,
    scored: task.results.length,
    failed: task.failures.length,
    skipped: task.skipped?.length ?? 0,
    threshold: task.threshold ?? t("opsWorkflows.flowNoThreshold"),
    retained: retained.length,
    sampleId: sampleId ?? "",
    vector: hit?.score.toFixed(4),
    score: score?.toFixed(4),
    first: !!sampleId && retained[0]?.sampleId === sampleId,
  };
});

const flowRows = computed(() => {
  const data = trace.value;
  switch (pilotStep.value) {
    case "source":
      return data
        ? [
            t("opsWorkflows.flowQuery", data),
            t("opsWorkflows.flowCandidates", data),
            ...(data.vector
              ? [
                  t("opsWorkflows.flowVectorSample", {
                    id: data.sampleId,
                    score: data.vector,
                  }),
                ]
              : []),
          ]
        : [];
    case "model":
      return data
        ? [
            t("opsWorkflows.flowActualModel", data),
            t("opsWorkflows.flowScored", data),
            ...(data.score
              ? [
                  t("opsWorkflows.flowScoreSample", {
                    id: data.sampleId,
                    score: data.score,
                  }),
                ]
              : []),
          ]
        : [];
    case "output":
      return data
        ? [
            t("opsWorkflows.flowRetained", data),
            ...(data.first
              ? [t("opsWorkflows.flowFirst", { id: data.sampleId })]
              : []),
          ]
        : [];
    default:
      return [];
  }
});
const runState = computed(() =>
  t(
    !props.pilotScope
      ? "opsWorkflows.flowUnavailable"
      : props.pilotRunState === "loading"
        ? "opsWorkflows.flowLoading"
        : props.pilotRunState === "failed"
          ? "opsWorkflows.flowLoadFailed"
          : "opsWorkflows.flowEmpty",
  ),
);

/** Describe each port using the live graph and preserve separate forward and return branches. */
const sections = computed(() => {
  const { node, graph } = props;
  const spec = nodePorts(node);
  const row = (port: (typeof spec.inputs)[number], ids: string[]) => ({
    port: port.id,
    title:
      port.name ||
      t(
        port.id === "."
          ? "opsCanvas.directory.rootFiles"
          : "opsDriving.ports." + port.id,
      ),
    source:
      ids
        .map((id) => {
          const peer = graph.nodes.find((item) => item.id === id);
          return (
            peer?.custom?.name ||
            (peer ? t("opsCanvas.titles." + peer.type) : id)
          );
        })
        .join("、") || t("opsDriving.noLink"),
    description: t(
      "opsDriving.artifacts." +
        (node.type.startsWith("RerankValidation") && port.kind === "SAMPLES"
          ? "rerankCandidates"
          : node.type.startsWith("RerankValidation") && port.kind === "JSON"
            ? "rerankScores"
            : port.id === "IMAGE_DRAFTS"
              ? port.id
              : port.kind),
    ),
  });
  return [
    {
      key: "input",
      rows: spec.inputs.map((port) =>
        row(
          port,
          graph.links
            .filter((link) => link.to === node.id && link.input === port.id)
            .map((link) => link.from),
        ),
      ),
    },
    {
      key: "output",
      rows: spec.outputs.map((port) =>
        row(
          port,
          graph.links
            .filter((link) => link.from === node.id && link.output === port.id)
            .map((link) => link.to),
        ),
      ),
    },
  ];
});
</script>

<template>
  <div class="driving-node-artifacts">
    <details
      v-for="section in sections"
      :key="section.key"
      class="dna-details"
      open
    >
      <summary>{{ t("opsDriving." + section.key) }}</summary>
      <div class="dna-content">
        <p v-if="!section.rows.length">
          {{
            t(
              section.key === "input"
                ? node.type === "RerankValidationSource"
                  ? "opsDriving.artifacts.rerankRequest"
                  : "opsDriving.external"
                : node.type === "DatasetWriteback"
                  ? "opsDriving.artifacts.writeback"
                  : node.type === "RerankValidationOutput"
                    ? "opsDriving.artifacts.rerankReturn"
                    : "opsDriving.artifacts.release",
            )
          }}
        </p>
        <div v-for="item in section.rows" :key="item.port">
          <strong>{{ item.title }}</strong
          ><span> · {{ item.source }}</span>
          <p>{{ item.description }}</p>
        </div>
      </div>
    </details>
    <details v-if="pilotStep" class="dna-details" open>
      <summary>{{ t("opsWorkflows.flowRules") }}</summary>
      <div class="dna-content">
        <p>{{ t("opsWorkflows.flowRule." + pilotStep) }}</p>
        <p v-if="pilotStep === 'source' && pilotScope">
          {{
            t("opsWorkflows.flowBinding", {
              scene: pilotScope.sceneId,
              version:
                pilotScope.activeVersion == null
                  ? t("opsWorkflows.pilotUnbound")
                  : "v" + pilotScope.activeVersion,
            })
          }}
        </p>
      </div>
    </details>
    <details v-if="pilotStep" class="dna-details" open>
      <summary>
        {{
          trace
            ? t("opsWorkflows.flowRunVersion", { version: trace.version ?? "" })
            : t("opsWorkflows.flowRun")
        }}
      </summary>
      <div class="dna-content">
        <p v-if="!trace">{{ runState }}</p>
        <p v-for="line in flowRows" :key="line">{{ line }}</p>
      </div>
    </details>
  </div>
</template>

<style scoped>
.driving-node-artifacts {
  margin: 4px 9px 0;
  font-size: 0.12rem;
}
.dna-details {
  border-top: 1px solid #525255;
}
.dna-details summary {
  line-height: 23px;
  cursor: pointer;
}
.dna-content {
  color: #dddde3;
  overflow-wrap: anywhere;
}
.dna-content p {
  margin: 3px 0 8px;
}
</style>
