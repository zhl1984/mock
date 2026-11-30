import { i18n } from "@/locales";
import { useUserStore } from "@/stores/user";
import { annotateValidationDataset } from "./dataset-annotation-live";
import { getDatasetSamplesApi, type DatasetSample } from "./dataset";
import { compareAndSwapMockStorage, readMockStorage } from "./mock-storage";
import type { DatasetAnnotationRun, PromptTemplate } from "./prompt-templates";

interface DatasetRun {
  workflowId: string;
  nodeId: string;
  model: string;
  scope?: string;
  version: number;
  samples: DatasetSample[];
  run: DatasetAnnotationRun;
}

/** Keep workflow output private to the authenticated merchant's local partition. */
function storageKey(datasetId: number) {
  const user = useUserStore().user;
  if (
    !user ||
    !import.meta.env.DEV ||
    !Number.isSafeInteger(datasetId) ||
    datasetId < 1
  )
    return undefined;
  const merchant = user.merchantId;
  if (merchant != null && (!Number.isSafeInteger(merchant) || merchant < 1))
    return undefined;
  return `workflow-dataset-runs:${merchant ?? "single-merchant"}:${datasetId}`;
}

/** Local writeback records must retain the original sample list and result scope. */
function isRuns(value: unknown): value is DatasetRun[] {
  return (
    Array.isArray(value) &&
    value.every((row: unknown) => {
      if (!row || typeof row !== "object") return false;
      const item = row as Partial<DatasetRun>;
      return (
        typeof item.workflowId === "string" &&
        typeof item.nodeId === "string" &&
        Number.isSafeInteger(item.version) &&
        Array.isArray(item.samples) &&
        typeof item.model === "string" &&
        Array.isArray(item.run?.results)
      );
    })
  );
}

/** Page through the same dataset gallery used by the application and freeze membership. */
async function snapshot(
  datasetId: number,
  count: number,
  checkScope: () => void,
) {
  const samples: DatasetSample[] = [];
  const ids = new Set<number>();
  for (let page = 1; samples.length < count; page++) {
    checkScope();
    const result = await getDatasetSamplesApi({
      datasetId,
      page,
      pageSize: 100,
    });
    if (
      result.total !== count ||
      !result.list.length ||
      result.list.some(({ id }) => ids.has(id))
    )
      throw new Error(i18n.global.t("llmImageForm.samplesChanged"));
    for (const sample of result.list) {
      if (ids.has(sample.id))
        throw new Error(i18n.global.t("llmImageForm.samplesChanged"));
      ids.add(sample.id);
      samples.push(sample);
    }
  }
  if (samples.length !== count)
    throw new Error(i18n.global.t("llmImageForm.samplesChanged"));
  return samples;
}

/** Read only saved workflow results for the gallery's current sample. */
export async function getWorkflowDatasetResults(
  datasetId: number,
  sampleId: string,
) {
  const user = useUserStore().user;
  const key = storageKey(datasetId);
  if (!key) return [];
  const stored = await readMockStorage(key, isRuns);
  if (useUserStore().user !== user || key !== storageKey(datasetId)) return [];
  return (stored ?? [])
    .flatMap(({ run }) => run.results ?? [])
    .filter((row) => row.datasetId === datasetId && row.sampleId === sampleId);
}

interface WorkflowBatchDataset {
  id: number;
  count: number;
  retryVersion?: number;
}

interface WorkflowBatchOutput {
  workflowId: string;
  nodeId: string;
  name: string;
  model: string;
  scope: string;
  template: PromptTemplate;
}

export interface WorkflowBatchUpdate {
  datasetId: number;
  completed: number;
  total: number;
  status: "running" | "completed" | "failed";
  version?: number;
  error?: string;
}

/** Restore or retry only the latest run from this output and this source rule. */
function matchesSettings(entry: DatasetRun, output: WorkflowBatchOutput) {
  return (
    entry.scope === output.scope &&
    entry.model === output.model &&
    entry.run.templateId === output.template.id &&
    entry.run.prompt === output.template.prompt
  );
}

/** Restore saved progress after reopening the canvas, within the active merchant. */
export async function getWorkflowDatasetRuns(
  datasets: WorkflowBatchDataset[],
  output: WorkflowBatchOutput,
): Promise<WorkflowBatchUpdate[]> {
  const store = useUserStore();
  const user = store.user;
  const updates = await Promise.all(
    datasets.map(async ({ id, count }) => {
      const key = storageKey(id);
      if (!key) return [];
      const previous = await readMockStorage(key, isRuns);
      const last = previous
        ?.filter(
          (entry) =>
            entry.workflowId === output.workflowId &&
            entry.nodeId === output.nodeId,
        )
        .at(-1);
      if (!last || last.run.total !== count || !matchesSettings(last, output))
        return [];
      return [
        {
          datasetId: id,
          total: last.run.total,
          completed: last.run.completed ?? 0,
          status: last.run.status ?? ("failed" as const),
          version: last.version,
          error: last.run.error,
        },
      ];
    }),
  );
  return store.user === user ? updates.flat() : [];
}

/** Freeze the whole selected scope before inference, then save each dataset independently. */
export async function runWorkflowDatasets(
  datasets: WorkflowBatchDataset[],
  output: WorkflowBatchOutput,
  report: (update: WorkflowBatchUpdate) => void,
) {
  const store = useUserStore();
  const user = store.user;
  const original = user && { id: user.id, merchantId: user.merchantId };
  const canRun = () =>
    !!original &&
    store.user === user &&
    user.id === original.id &&
    user.merchantId === original.merchantId;
  const failure = () =>
    new Error(i18n.global.t("opsWorkflows.platform.writebackFailed"));
  const checkScope = () => {
    if (!canRun()) throw failure();
  };
  // Copy the scalar prompt and model inputs before yielding to sample requests.
  const { workflowId, nodeId, name, model, scope } = output;
  const template = { ...output.template };
  const settings = { workflowId, nodeId, name, model, scope, template };
  const prepared: {
    dataset: WorkflowBatchDataset;
    key: string;
    samples?: DatasetSample[];
  }[] = [];
  const reportFailure = (dataset: WorkflowBatchDataset, cause: unknown) =>
    report({
      datasetId: dataset.id,
      completed: 0,
      total: dataset.count,
      status: "failed",
      error: cause instanceof Error ? cause.message : failure().message,
    });

  for (const dataset of datasets.map((entry) => ({ ...entry }))) {
    try {
      checkScope();
      const key = storageKey(dataset.id);
      if (!key || !Number.isSafeInteger(dataset.count) || dataset.count < 1)
        throw failure();
      const samples =
        dataset.retryVersion == null
          ? await snapshot(dataset.id, dataset.count, checkScope)
          : undefined;
      prepared.push({ dataset, key, samples });
    } catch (cause) {
      reportFailure(dataset, cause);
    }
  }

  for (const { dataset, key, samples } of prepared) {
    try {
      const run = async () => {
        checkScope();
        const previous = await readMockStorage(key, isRuns);
        checkScope();
        const history = (previous ?? []).filter(
          (entry) => entry.workflowId === workflowId,
        );
        const last = history.filter((entry) => entry.nodeId === nodeId).at(-1);
        const retry = dataset.retryVersion != null;
        // A stale retry must never fall through to a new batch.
        if (
          retry &&
          (!last ||
            last.version !== dataset.retryVersion ||
            last.run.status !== "failed" ||
            !matchesSettings(last, settings))
        ) {
          throw new Error(
            i18n.global.t("opsWorkflows.platform.writebackRetryChanged"),
          );
        }
        const frozenSamples = retry ? last?.samples : samples;
        if (!frozenSamples) throw failure();
        const version = retry
          ? last!.version
          : Math.max(0, ...history.map((entry) => entry.version)) + 1;
        const total = frozenSamples.length;
        const result = await annotateValidationDataset(
          dataset.id,
          total,
          template,
          retry ? last?.run.results : [],
          (completed) =>
            report({
              datasetId: dataset.id,
              completed,
              total,
              status: "running",
            }),
          {
            id: workflowId,
            name,
            model,
            samples: frozenSamples,
            version,
            canRun,
          },
        );
        const saved = {
          workflowId,
          nodeId,
          model,
          scope,
          version,
          samples: frozenSamples,
          run: result,
        };
        // Keep versions for the gallery and replace only the exact version being retried.
        const kept = retry
          ? (previous ?? []).filter((entry) => entry !== last)
          : (previous ?? []);
        checkScope();
        if (!(await compareAndSwapMockStorage(key, previous, [...kept, saved])))
          throw failure();
        report({
          datasetId: dataset.id,
          total,
          completed: result.completed ?? 0,
          status: result.status ?? "failed",
          version,
          error: result.error,
        });
      };
      await (navigator.locks ? navigator.locks.request(key, run) : run());
    } catch (cause) {
      reportFailure(dataset, cause);
    }
  }
}
