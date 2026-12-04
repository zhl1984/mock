import {
  liveSearchEnabled,
  loadRemoteState,
  remoteRequest,
  searchRemote,
  updateRemoteDataset,
  buildRemoteVectors,
  generateRemoteDataset,
  saveRemoteSettings,
  importRemoteDataset,
  toSeetaCloudFetchUrl,
  type ImportInput,
  type RemoteRequestTransport,
} from "./remote";
export {
  liveSearchEnabled,
  liveSearchRoot,
  testVectorConnection,
  testStorageConnection,
  scanRemoteStorage,
  testGenerationConnection,
  testMultimodalConnection,
  defaultMultimodalSettings,
  testRerankerConnection,
  defaultRerankerSettings,
  getRecommendations,
  defaultGenerationSettings,
} from "./remote";
export type {
  ConnectionTest,
  StorageScan,
  GenerationConnectionTest,
  MultimodalConnectionTest,
  RerankerConnectionTest,
} from "./remote";
import { readMockStorage, writeMockStorage } from "@/api/mock-storage";
import { getLabelTemplateMocks } from "@/views/label-management/mock-data";
import { getScenarioDesignListApi } from "@/api/scenario-design";
import { i18n } from "@/locales";
import utils from "@/utils";
import { validateScenePrompts } from "./scene-prompts";
import { annotationSources, initialSearchState, searchImages } from "./seed";
import type {
  AppendCandidatesResult,
  GenerateInput,
  InheritanceInput,
  SearchDataset,
  SearchQuery,
  SearchSettings,
  SearchSnapshot,
  SearchState,
} from "./types";
export { searchImages, annotationSources } from "./seed";
export type * from "./types";
const KEY = "semantic-search-design-v1";
const tr = (key: string) => i18n.global.t(`semanticSearch.${key}`);
let writes: Promise<unknown> = Promise.resolve();

/** 向一个真实可写图像集追加本批候选，去重并原子移除候选；不复制图片或临时AI标注。 */
export async function appendCandidatesToDataset(
  datasetId: number,
  sampleIds: string[],
): Promise<AppendCandidatesResult> {
  const ids = [...new Set(sampleIds)];
  if (
    !Number.isSafeInteger(datasetId) ||
    datasetId <= 0 ||
    !ids.length ||
    ids.some((id) => typeof id !== "string" || !id.trim())
  )
    throw new Error(tr("appendSelectionRequired"));
  if (liveSearchEnabled) {
    const value = await remoteRequest<AppendCandidatesResult>(
      "POST",
      `/datasets/${datasetId}/candidates`,
      { sampleIds: ids },
    );
    if (
      !value ||
      value.datasetId !== datasetId ||
      ![value.added, value.skipped, value.removed].every(
        (n) => Number.isSafeInteger(n) && n >= 0,
      ) ||
      value.added + value.skipped !== ids.length ||
      value.removed !== ids.length
    )
      throw new Error(tr("invalidResponse"));
    return value;
  }
  return mutate((state) => {
    const dataset = state.datasets.find((item) => item.id === datasetId);
    if (!dataset) throw new Error(tr("appendTargetUnavailable"));
    if (dataset.vectorState === "running")
      throw new Error(tr("appendTargetBusy"));
    if (
      ids.some(
        (id) =>
          !state.candidates.some((candidate) => candidate.sampleId === id) ||
          !searchImages.some((image) => image.id === id),
      )
    )
      throw new Error(tr("selectionChanged"));
    const existing = new Set(dataset.sampleIds);
    const added = ids.filter((id) => !existing.has(id));
    const vectors = new Set(state.datasets.flatMap((item) => item.vectorIds));
    const members = [...new Set([...dataset.sampleIds, ...added])];
    dataset.sampleIds = members;
    dataset.imported = members.length;
    dataset.vectorIds = members.filter((id) => vectors.has(id));
    dataset.vectorState =
      dataset.vectorIds.length === members.length
        ? "ready"
        : dataset.vectorIds.length
          ? "partial"
          : "none";
    state.candidates = state.candidates.filter(
      (item) => !ids.includes(item.sampleId),
    );
    return {
      datasetId,
      added: added.length,
      skipped: ids.length - added.length,
      removed: ids.length,
    };
  });
}

/** 文件边界只接收完整设计快照；损坏数据不以种子掩盖。 */
function isState(value: unknown): value is SearchState {
  if (!value || typeof value !== "object") return false;
  const s = value as SearchState;
  return (
    s.schema === 1 &&
    Array.isArray(s.datasets) &&
    s.datasets.every(
      (d) =>
        Number.isSafeInteger(d.id) &&
        typeof d.name === "string" &&
        Array.isArray(d.sceneIds) &&
        Array.isArray(d.sampleIds) &&
        Array.isArray(d.vectorIds) &&
        typeof d.autoVector === "boolean" &&
        !!d.inherited,
    ) &&
    Array.isArray(s.candidates) &&
    s.candidates.every(
      (c) =>
        typeof c.sampleId === "string" &&
        Array.isArray(c.contexts) &&
        Array.isArray(c.generatedIds),
    ) &&
    Array.isArray(s.histories) &&
    s.histories.every(
      (h) =>
        typeof h.id === "string" &&
        typeof h.userId === "string" &&
        Array.isArray(h.hits) &&
        !!h.query,
    ) &&
    !!s.settings &&
    Number.isFinite(s.settings.threshold) &&
    Number.isFinite(s.settings.historyDays) &&
    Array.isArray(s.settings.connections)
  );
}
/** 本地项目文件/远端内置样例统一入口，不写浏览器业务存储。 */
export async function loadSearchState(
  transport?: RemoteRequestTransport,
): Promise<SearchState> {
  if (liveSearchEnabled) return loadRemoteState(transport);
  return (
    (await readMockStorage(KEY, isState)) ?? structuredClone(initialSearchState)
  );
}
/** 顺序提交不可变快照，失败不更新页面，后续操作仍可重试。 */
async function mutate<T>(
  change: (state: SearchState) => T | Promise<T>,
): Promise<T> {
  const pending = writes.then(async () => {
    const state = await loadSearchState();
    const result = await change(state);
    await writeMockStorage(KEY, state);
    return result;
  });
  // 此处只恢复队列，不吞掉调用方收到的保存异常。
  writes = pending.then(
    () => undefined,
    () => undefined,
  );
  return pending;
}
/** 场景与现有列表同源，不按名称生成新的身份。 */
export async function getSearchScenes() {
  return getScenarioDesignListApi();
}

/** 关键词评分仅供UI演示；数据量没有Top-N截断，不能作为模型效果依据。 */
export async function runSearch(
  userId: string,
  query: SearchQuery,
): Promise<SearchSnapshot> {
  if (liveSearchEnabled) return searchRemote(userId, query);
  if (
    !query.text.trim() ||
    !query.datasetIds.length ||
    !Number.isFinite(query.threshold) ||
    query.threshold < 0 ||
    query.threshold > 1
  )
    throw new Error(tr("invalidQuery"));
  return mutate((state) => {
    if (state.settings.vectorEnabled === false)
      throw new Error(tr("vectorDisabled"));
    const datasets = state.datasets.filter((d) =>
      query.datasetIds.includes(d.id),
    );
    if (
      datasets.length !== query.datasetIds.length ||
      datasets.some((d) => !d.sceneIds.includes(query.sceneId))
    )
      throw new Error(tr("invalidScope"));
    const pool = new Set(state.candidates.map((c) => c.sampleId));
    const hits = searchImages
      .flatMap((image, index) => {
        const sources = datasets
          .filter((d) => d.vectorIds.includes(image.id))
          .map((d) => d.id);
        if (
          !sources.length ||
          (query.candidate === "in" && !pool.has(image.id)) ||
          (query.candidate === "out" && pool.has(image.id))
        )
          return [];
        const matches = image.keywords.filter((word) =>
          query.text.includes(word),
        ).length;
        const score = Math.min(
          0.99,
          0.34 + matches * 0.17 + ((index * 7) % 13) / 100,
        );
        return score >= query.threshold
          ? [
              {
                sampleId: image.id,
                score: Number(score.toFixed(3)),
                datasetIds: sources,
              },
            ]
          : [];
      })
      .sort(
        (a, b) => b.score - a.score || a.sampleId.localeCompare(b.sampleId),
      );
    const seen = new Set<string>();
    const visible = query.suppress
      ? hits.filter((hit) => {
          const group = searchImages.find(
            (image) => image.id === hit.sampleId,
          )!.nearGroup;
          if (seen.has(group)) return false;
          seen.add(group);
          return true;
        })
      : hits;
    const snapshot: SearchSnapshot = {
      id: utils.createUUID(),
      userId,
      createdAt: new Date().toISOString(),
      query: structuredClone({ ...query, text: query.text.trim() }),
      hits: visible,
      matched: hits.length,
      suppressed: hits.length - visible.length,
      modelVersion: state.settings.model,
    };
    const cutoff = Date.now() - state.settings.historyDays * 86400000;
    state.histories = [
      snapshot,
      ...state.histories.filter((h) => Date.parse(h.createdAt) > cutoff),
    ];
    return snapshot;
  });
}
/** 私人历史校验发起人；旧查询来源保存在候选中，不泄漏其他结果。 */
export async function getSearchHistory(
  userId: string,
): Promise<SearchSnapshot[]> {
  const state = await loadSearchState();
  return state.histories.filter(
    (h) =>
      h.userId === userId &&
      (state.settings.vectorEnabled === false ||
        Date.parse(h.createdAt) >
          Date.now() - state.settings.historyDays * 86400000),
  );
}
/** 删除历史不清空候选来源或生成数据集。 */
export async function deleteSearchHistory(
  userId: string,
  id: string,
): Promise<void> {
  if (liveSearchEnabled)
    return remoteRequest<void>(
      "DELETE",
      `/histories/${id}?userId=${encodeURIComponent(userId)}`,
    );
  await mutate((state) => {
    state.histories = state.histories.filter(
      (h) => h.id !== id || h.userId !== userId,
    );
  });
}
/** 加入候选需属于当前用户的本次快照；重复加入仅合并来源。 */
export async function addCandidates(
  userId: string,
  searchId: string,
  ids: string[],
): Promise<void> {
  if (liveSearchEnabled)
    return remoteRequest<void>("POST", "/candidates", {
      userId,
      searchId,
      ids,
    });
  await mutate((state) => {
    const result = state.histories.find(
      (h) => h.id === searchId && h.userId === userId,
    );
    if (
      !result ||
      !ids.length ||
      ids.some((id) => !result.hits.some((hit) => hit.sampleId === id))
    )
      throw new Error(tr("invalidSelection"));
    for (const id of new Set(ids)) {
      const hit = result.hits.find((h) => h.sampleId === id)!;
      let candidate = state.candidates.find((c) => c.sampleId === id);
      if (!candidate) {
        candidate = {
          sampleId: id,
          addedAt: new Date().toISOString(),
          contexts: [],
          generatedIds: [],
        };
        state.candidates.push(candidate);
      }
      if (!candidate.contexts.some((c) => c.searchId === searchId))
        candidate.contexts.push({
          searchId,
          query: result.query.text,
          sceneId: result.query.sceneId,
          score: hit.score,
          datasetIds: hit.datasetIds,
          threshold: result.query.threshold,
        });
    }
  });
}
/** 移除只影响候选成员，原图与生成数据集均保留。 */
export async function removeCandidates(ids: string[]): Promise<void> {
  if (liveSearchEnabled)
    return remoteRequest<void>("POST", "/candidates/remove", { ids });
  await mutate((state) => {
    state.candidates = state.candidates.filter(
      (c) => !ids.includes(c.sampleId),
    );
  });
}
/** 真实服务尚未提供审核来源接口；设计结果仅在单元测试模式可用。 */
export function getInheritanceAvailability(): {
  available: boolean;
  sources: import("./types").AnnotationSource[];
} {
  return {
    available: !liveSearchEnabled,
    sources: liveSearchEnabled ? [] : annotationSources,
  };
}
/** 将一份目标模板下的来源选择投影为可继承答案；冲突必须明确选定。 */
export function resolveAnnotations(
  ids: string[],
  input: InheritanceInput,
): Record<string, string> {
  if (!input.enabled) return {};
  if (liveSearchEnabled) throw new Error(tr("inheritUnavailable"));
  if (!input.templateId) throw new Error(tr("selectTemplate"));
  return Object.fromEntries(
    ids.flatMap((id) => {
      const options = annotationSources.filter(
        (a) =>
          a.sampleId === id &&
          input.projectIds.includes(a.projectId) &&
          a.templateId === input.templateId &&
          a.compatible &&
          a.status === "passed",
      );
      const chosen = input.choices[id];
      if (chosen && !options.some((a) => a.id === chosen))
        throw new Error(tr("invalidAnnotation"));
      if (options.length > 1 && !chosen) throw new Error(tr("chooseConflict"));
      return options.length ? [[id, chosen ?? options[0]!.id]] : [];
    }),
  );
}
/** 固定候选成员、独立样本清单；原图及兼容向量复用，不移除候选。 */
export async function generateDataset(
  input: GenerateInput,
): Promise<SearchDataset> {
  if (liveSearchEnabled) return generateRemoteDataset(input);
  if (!input.name.trim() || !input.sampleIds.length)
    throw new Error(tr("required"));
  const scenes = await getSearchScenes();
  if (input.sceneIds.some((id) => !scenes.some((scene) => scene.id === id)))
    throw new Error(tr("invalidScope"));
  return mutate((state) => {
    const ids = [...new Set(input.sampleIds)];
    if (ids.some((id) => !state.candidates.some((c) => c.sampleId === id)))
      throw new Error(tr("selectionChanged"));
    const inherited = resolveAnnotations(ids, input);
    const vectors = new Set(state.datasets.flatMap((d) => d.vectorIds));
    const dataset: SearchDataset = {
      id: Math.max(910003, ...state.datasets.map((d) => d.id)) + 1,
      name: input.name.trim(),
      description: input.description,
      sceneIds: [...input.sceneIds],
      autoVector: false,
      sampleIds: ids,
      vectorIds: ids.filter((id) => vectors.has(id)),
      vectorState: ids.every((id) => vectors.has(id)) ? "ready" : "partial",
      source: "selection",
      createdAt: new Date().toISOString(),
      imported: ids.length,
      failed: 0,
      inherited,
      templateId: input.enabled ? input.templateId : undefined,
    };
    state.datasets.push(dataset);
    state.candidates = state.candidates.map((c) =>
      ids.includes(c.sampleId)
        ? { ...c, generatedIds: [...c.generatedIds, dataset.id] }
        : c,
    );
    return dataset;
  });
}
/** 策略和关联修改不删除既有向量；界面通过同一数据集ID读取。 */
export async function updateDataset(
  id: number,
  patch: Pick<Partial<SearchDataset>, "autoVector" | "sceneIds">,
  transport?: RemoteRequestTransport,
): Promise<void> {
  if (liveSearchEnabled) return updateRemoteDataset(id, patch, transport);
  await mutate((state) => {
    const item = state.datasets.find((d) => d.id === id);
    if (!item) throw new Error(tr("notFound"));
    Object.assign(item, patch);
  });
}
/** 演示补建两阶段：先保留运行状态，再由用户完成模拟任务，关闭策略不会终止它。 */
export async function buildDatasetVectors(
  id: number,
  complete = false,
  transport?: RemoteRequestTransport,
): Promise<void> {
  if (liveSearchEnabled) {
    await buildRemoteVectors(id, transport);
    return;
  }
  await mutate((state) => {
    if (state.settings.vectorEnabled === false && !complete)
      throw new Error(tr("vectorDisabled"));
    const item = state.datasets.find((d) => d.id === id);
    if (!item) throw new Error(tr("notFound"));
    if (complete) {
      item.vectorIds = [...item.sampleIds];
      item.vectorState = "ready";
      item.failed = 0;
    } else item.vectorState = "running";
  });
}
/** 新导入仅演示业务任务，不实际上传用户文件或连接对象存储。 */
export async function createSearchImport(
  input: ImportInput & {
    name: string;
    description: string;
    sceneIds: number[];
    autoVector: boolean;
    source: "browser" | "storage";
    count: number;
  },
): Promise<SearchDataset> {
  if (liveSearchEnabled) return importRemoteDataset(input);
  if (!input.name.trim() || input.count < 1) throw new Error(tr("required"));
  return mutate((state) => {
    const ids = searchImages
      .slice(0, Math.min(input.count, 36))
      .map((i) => i.id);
    const item: SearchDataset = {
      ...input,
      id: Math.max(910003, ...state.datasets.map((d) => d.id)) + 1,
      sampleIds: ids,
      vectorIds: [],
      vectorState: input.autoVector ? "running" : "none",
      createdAt: new Date().toISOString(),
      imported: input.count,
      failed: 0,
      inherited: {},
    };
    state.datasets.push(item);
    return item;
  });
}
/** 远端仅R0可保存，本地预览兼容运维权限；不提交真实服务凭据。 */
export async function saveSettings(
  role: string,
  settings: SearchSettings,
  permissions: readonly string[] = [],
): Promise<void> {
  if (
    role !== "R0" &&
    !(import.meta.env.DEV && permissions.includes("search-settings"))
  )
    throw new Error(tr("forbidden"));
  if (
    settings.multimodal?.scenePrompts !== undefined &&
    !validateScenePrompts(settings.multimodal.scenePrompts)
  )
    throw new Error(tr("scenePromptInvalid"));
  if (liveSearchEnabled) return saveRemoteSettings(settings);
  if (
    !settings.model.trim() ||
    settings.threshold < 0 ||
    settings.threshold > 1 ||
    !Number.isFinite(settings.threshold) ||
    !Number.isSafeInteger(settings.historyDays) ||
    settings.historyDays < 1
  )
    throw new Error(tr("required"));
  await mutate((state) => {
    // 设计态同样保留后端存储，不允许旧表单覆盖当前连接。
    state.settings = {
      ...structuredClone(settings),
      connections: state.settings.connections,
    };
  });
}
/** 导出可选标注复用生成表单的规则，CSV单元格避免公式注入。 */
export async function exportCandidates(
  ids: string[],
  format: "csv" | "json",
  inherit: InheritanceInput,
): Promise<string> {
  const state = await loadSearchState();
  if (
    !ids.length ||
    ids.some((id) => !state.candidates.some((c) => c.sampleId === id))
  )
    throw new Error(tr("invalidSelection"));
  const answers = resolveAnnotations(ids, inherit);
  const rows = [...new Set(ids)].map((id) => {
    const image = (state.images ?? searchImages).find((i) => i.id === id);
    if (!image) throw new Error(tr("notFound"));
    const candidate = state.candidates.find((c) => c.sampleId === id)!;
    return {
      sampleId: id,
      name: image.name,
      sha256: image.hash,
      sources: candidate.contexts,
      annotation: annotationSources.find((a) => a.id === answers[id]) ?? null,
      annotationReason:
        inherit.enabled && !answers[id] ? tr("noCompatible") : "",
    };
  });
  if (format === "json")
    return JSON.stringify(
      {
        schema: "semantic.selection.v1",
        exportedAt: new Date().toISOString(),
        samples: rows,
      },
      null,
      2,
    );
  const cell = (v: unknown) => {
    let text = typeof v === "string" ? v : JSON.stringify(v);
    if (/^\s*[=+@-]/.test(text)) text = "'" + text;
    return '"' + text.replace(/"/g, '""') + '"';
  };
  return (
    "\ufeff" +
    [
      [
        "sampleId",
        "name",
        "sha256",
        "sources",
        "annotation",
        "annotationReason",
      ]
        .map(cell)
        .join(","),
      ...rows.map((row) => Object.values(row).map(cell).join(",")),
    ].join("\r\n")
  );
}

/** 标签模板选项复用平台现有业务入口，不在组件直接访问存储。 */
export async function getSearchTemplates() {
  return (await getLabelTemplateMocks())
    .filter((item) => item.category === "image")
    .map((item) => ({ value: item.id, label: item.name }));
}

/** 原有数据集只附加设计元数据，不改变原数据及真实接口。 */
export async function ensureDatasetMetadata(dataset: {
  id: number;
  name: string;
  description: string | null;
  itemCount: number;
}): Promise<void> {
  if (liveSearchEnabled) return;
  await mutate((state) => {
    if (state.datasets.some((item) => item.id === dataset.id)) return;
    state.datasets.push({
      id: dataset.id,
      name: dataset.name,
      description: dataset.description ?? "",
      sceneIds: [],
      autoVector: false,
      sampleIds: [],
      vectorIds: [],
      vectorState: "none",
      source: "example",
      createdAt: new Date().toISOString(),
      imported: dataset.itemCount,
      failed: 0,
      inherited: {},
    });
  });
}

/** API提供绝对URL时直接使用，历史设计样例继续按部署BASE_URL解析。 */
export function resolveSearchImageUrl(url: string): string {
  return /^https?:\/\//.test(url) ? url : import.meta.env.BASE_URL + url;
}

/** 按当前原图地址读取下载内容，参数为图片URL，返回二进制Blob；失败交由页面提示。 */
export async function downloadSearchImage(url: string): Promise<Blob> {
  const response = await fetch(toSeetaCloudFetchUrl(url));
  if (!response.ok) throw new Error("Image download failed");
  return response.blob();
}

export {
  startRerank,
  getRerankTask,
  pauseRerank,
  resumeRerank,
  updateRerankThreshold,
} from "./rerank";
