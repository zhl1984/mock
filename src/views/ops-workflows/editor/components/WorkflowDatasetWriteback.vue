<script setup lang="ts">
import { computed, shallowRef, watch } from "vue";
import { useI18n } from "vue-i18n";
import type { WorkflowNode } from "@/api/ops-workflows";
import type { PromptTemplate } from "@/api/prompt-templates";
import {
  getWorkflowDatasetRuns,
  runWorkflowDatasets,
  type WorkflowBatchUpdate,
} from "@/api/workflow-dataset-run";
import { useUserStore } from "@/stores/user";

type Dataset = { id: number; name: string; count: number };
const props = defineProps<{
  workflowId?: string;
  workflowName?: string;
  nodeId: string;
  source: WorkflowNode;
  datasets: Dataset[];
  template: PromptTemplate;
  model: string;
  partial?: boolean;
}>();
const { t } = useI18n();
const user = useUserStore();
const busy = shallowRef(false);
const open = shallowRef(false);
const reports = shallowRef<Record<number, WorkflowBatchUpdate>>({});
const reportError = shallowRef("");
const pending = shallowRef<{ dataset: Dataset; retryVersion?: number }[]>([]);
const sourceRule = computed(() =>
  JSON.stringify([
    props.source.id,
    props.source.params.datasetType,
    props.source.params.format,
    props.source.params.sceneId,
  ]),
);
const output = computed(() =>
  props.workflowId
    ? {
        workflowId: props.workflowId,
        name: props.workflowName || props.workflowId,
        nodeId: props.nodeId,
        model: props.model,
        template: props.template,
        scope: sourceRule.value,
      }
    : undefined,
);
const currentScope = computed(() =>
  JSON.stringify([
    user.user?.id,
    user.user?.merchantId,
    props.workflowId,
    props.workflowName,
    props.nodeId,
    sourceRule.value,
    props.model,
    props.template.id,
    props.template.prompt,
    props.datasets.map(({ id, count }) => [id, count]),
  ]),
);
const rows = computed(() =>
  props.datasets.filter(
    ({ count }) => Number.isSafeInteger(count) && count > 0,
  ),
);
const retriable = computed(() =>
  rows.value.filter(
    ({ id }) =>
      reports.value[id]?.status === "failed" &&
      reports.value[id]?.version != null,
  ),
);
const confirmedRows = computed(() =>
  pending.value.map(({ dataset, retryVersion }) => ({
    ...dataset,
    count:
      retryVersion == null
        ? dataset.count
        : dataset.count - (reports.value[dataset.id]?.completed ?? 0),
  })),
);
const total = computed(() =>
  confirmedRows.value.reduce((sum, { count }) => sum + count, 0),
);
const settings = computed(() =>
  t("opsWorkflows.platform.writebackSettings", {
    model: props.model,
    template: props.template.name,
    id: props.template.id,
  }),
);
const statusKeys = {
  running: "opsWorkflows.platform.writebackRunning",
  completed: "opsWorkflows.platform.writebackCompleted",
  failed: "opsWorkflows.platform.writebackIncomplete",
} as const;
const displayReports = computed(() =>
  rows.value.flatMap(({ id, name }) => {
    const update = reports.value[id];
    if (!update) return [];
    return [
      {
        id,
        name,
        error: update.error,
        countDisplay: t("opsWorkflows.platform.writebackCount", {
          completed: update.completed,
          total: update.total,
          status: t(statusKeys[update.status]),
        }),
      },
    ];
  }),
);
let revision = 0;
watch(
  currentScope,
  async () => {
    const request = ++revision;
    // Late progress must not appear under a different model, dataset rule or account.
    reports.value = {};
    reportError.value = "";
    open.value = false;
    pending.value = [];
    if (!output.value || !rows.value.length) return;
    try {
      const saved = await getWorkflowDatasetRuns(rows.value, output.value);
      if (request === revision && !busy.value)
        reports.value = Object.fromEntries(
          saved.map((entry) => [entry.datasetId, entry]),
        );
    } catch (cause) {
      if (request === revision && !busy.value)
        reportError.value =
          cause instanceof Error
            ? cause.message
            : t("opsWorkflows.platform.writebackFailed");
    }
  },
  { immediate: true, flush: "sync" },
);

/** Confirm the exact dataset list before reading samples or sending images. */
function handleConfirm(retry: boolean) {
  if (busy.value || !props.workflowId) return;
  pending.value = (retry ? retriable.value : rows.value).map((dataset) => ({
    dataset: {
      ...dataset,
      count: retry ? reports.value[dataset.id]!.total : dataset.count,
    },
    retryVersion: retry ? reports.value[dataset.id]?.version : undefined,
  }));
  open.value = pending.value.length > 0;
}

/** Execute the confirmed scope and report progress on the originating configuration only. */
async function handleRun() {
  const configured = output.value;
  if (!open.value || !configured || busy.value || !pending.value.length) return;
  const request = ++revision;
  const selected = pending.value.map(({ dataset, retryVersion }) => ({
    id: dataset.id,
    count: dataset.count,
    retryVersion,
  }));
  open.value = false;
  busy.value = true;
  reportError.value = "";
  if (selected.every(({ retryVersion }) => retryVersion == null))
    reports.value = {};
  // If a retry could not commit, keep the last saved success count and retry handle.
  const saved = reports.value;
  try {
    await runWorkflowDatasets(selected, configured, (update) => {
      if (request !== revision) return;
      const previous = saved[update.datasetId];
      if (
        update.status === "failed" &&
        update.version == null &&
        previous?.version
      )
        update = { ...previous, error: update.error };
      reports.value = { ...reports.value, [update.datasetId]: update };
    });
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div class="workflow-dataset-writeback">
    <p v-if="partial">{{ t("opsWorkflows.platform.partialDatasets") }}</p>
    <p v-if="!workflowId">
      {{ t("opsWorkflows.platform.writebackSaveFirst") }}
    </p>
    <p v-if="reportError" role="alert">{{ reportError }}</p>
    <p v-else-if="!rows.length">{{ t("opsWorkflows.platform.noDatasets") }}</p>
    <template v-else>
      <a-button
        type="link"
        size="small"
        :loading="busy"
        @click="handleConfirm(false)"
      >
        {{ t("opsWorkflows.platform.writebackStart") }}
      </a-button>
      <a-button
        v-if="retriable.length"
        type="link"
        size="small"
        :disabled="busy"
        @click="handleConfirm(true)"
      >
        {{ t("opsWorkflows.platform.writebackRetry") }}
      </a-button>
    </template>
    <p v-if="busy && !displayReports.length" role="status">
      {{ t("opsWorkflows.platform.writebackQueued") }}
    </p>
    <div v-for="entry in displayReports" :key="entry.id">
      <p role="status">{{ entry.name }} · {{ entry.countDisplay }}</p>
      <p v-if="entry.error" role="alert">{{ entry.error }}</p>
    </div>
    <a-modal
      v-model:open="open"
      :title="t('opsWorkflows.platform.writebackConfirm')"
      :ok-text="t('common.confirm')"
      :cancel-text="t('common.cancel')"
      centered
      @ok="handleRun"
    >
      <p>{{ settings }}</p>
      <p>
        {{
          t("opsWorkflows.platform.datasetSummary", {
            datasets: pending.length,
            samples: total,
          })
        }}
      </p>
      <p v-if="partial">{{ t("opsWorkflows.platform.partialDatasets") }}</p>
      <ul class="wdw-scope">
        <li v-for="dataset in confirmedRows" :key="dataset.id">
          {{ dataset.name }} · {{ dataset.id }} · {{ dataset.count }}
        </li>
      </ul>
    </a-modal>
  </div>
</template>

<style scoped>
.wdw-scope {
  max-height: 45vh;
  overflow: auto;
  overflow-wrap: anywhere;
}
</style>
