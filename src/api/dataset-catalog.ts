import { i18n } from "@/locales";
import { formatDateTime } from "@/utils/format";
import type { Dataset, DatasetSample } from "./dataset";
import type { SearchDataset } from "./semantic-search/types";
import type { ImportDesignRecord } from "./dataset-import-design";
import { getSearchDatasetSnapshot } from "./semantic-search/dataset-adapter";
import { LLM_DEMO_DATASET_ID } from "./llm-image-project/demo-dataset";
import { readMockStorage, compareAndSwapMockStorage } from "./mock-storage";

/** 业务编号独立于服务端主键，避免改变已有导入和项目引用协议。 */
export interface DatasetIdentity {
  /** 本地年月日时分秒组成，内部接口请求继续使用原主键。 */
  datasetCode: string;
  /** 保存操作人的名称，历史未知值不使用当前用户补齐。 */
  createdBy: string | null;
  /** 与业务编号采样自同一时刻，保存ISO值供统一格式化。 */
  createdAt: string;
  /** 既有自动驾驶上传接口不接收向量策略，本地保留配置。 */
  autoVector?: boolean;
}
export interface DatasetReferenceCopy {
  dataset: Dataset;
  /** 只保存引用和图片元数据，不包含原始文件内容。 */
  samples: DatasetSample[];
  /** 关联和向量快照独立保存，后续修改不会回写原数据集。 */
  search?: SearchDataset;
  /** 未接入真实解析的设计记录保留原配置，不伪造样本URL。 */
  importDesign?: ImportDesignRecord;
}
export interface DatasetCatalog {
  schema: 1;
  identities: Record<string, DatasetIdentity>;
  copies: DatasetReferenceCopy[];
  deletedLocalIds?: number[];
  /** 缺省时使用内置场景，空数组表示用户已清空关联。 */
  llmDemoSceneIds?: number[];
}
const KEY = "dataset-catalog-v1";
const tr = (key: string) => i18n.global.t(`datasetManagement.copy.${key}`);
let saving: Promise<unknown> = Promise.resolve();

/** 文件结构损坏时阻止覆盖，历史创建信息允许保持缺省。 */
function isCatalog(value: unknown): value is DatasetCatalog {
  if (!value || typeof value !== "object") return false;
  const state = value as Partial<DatasetCatalog>;
  return (
    state.schema === 1 &&
    !!state.identities &&
    typeof state.identities === "object" &&
    !Array.isArray(state.identities) &&
    Array.isArray(state.copies) &&
    (state.deletedLocalIds === undefined ||
      (Array.isArray(state.deletedLocalIds) &&
        state.deletedLocalIds.every(Number.isSafeInteger))) &&
    (state.llmDemoSceneIds === undefined ||
      (Array.isArray(state.llmDemoSceneIds) &&
        state.llmDemoSceneIds.every(
          (id) => Number.isSafeInteger(id) && id > 0,
        ))) &&
    Object.values(state.identities).every(
      (identity) =>
        identity &&
        /^\d{14}$/.test(identity.datasetCode) &&
        typeof identity.createdAt === "string" &&
        (identity.autoVector === undefined ||
          typeof identity.autoVector === "boolean"),
    ) &&
    state.copies.every(
      (copy) =>
        copy?.dataset &&
        Number.isSafeInteger(copy.dataset.id) &&
        Array.isArray(copy.samples),
    )
  );
}

/** 没有保存记录时仅返回空目录，不为历史数据编造创建人。 */
export async function getDatasetCatalog(): Promise<DatasetCatalog> {
  const catalog = (await readMockStorage(KEY, isCatalog)) ?? {
    schema: 1 as const,
    identities: {},
    copies: [],
  };
  if (!import.meta.env.DEV || import.meta.env.VITEST) return catalog;
  const copy = await readMockStorage(
    "rerank-validation-dataset-v1",
    (value): value is DatasetReferenceCopy =>
      !!value &&
      typeof value === "object" &&
      "dataset" in value &&
      "samples" in value &&
      Array.isArray(value.samples) &&
      !!value.dataset &&
      typeof value.dataset === "object" &&
      "id" in value.dataset &&
      Number.isSafeInteger(value.dataset.id),
  );
  return copy ? { ...catalog, copies: [...catalog.copies, copy] } : catalog;
}

/** 捕获确认或点击时的本地年月日时分秒，创建时间保存同一时刻的ISO值。 */
export function createDatasetIdentity(
  createdBy: string | null = null,
  at = new Date(),
): DatasetIdentity {
  return {
    datasetCode: formatDateTime(at, "YYYYMMDDHHmmss"),
    createdBy,
    createdAt: at.toISOString(),
  };
}

/** 同一秒的业务编号不能覆盖；重试保存同一数据集的身份允许幂等。 */
function assertAvailable(
  state: DatasetCatalog,
  identity: DatasetIdentity,
  datasetId?: number,
): void {
  if (
    Object.entries(state.identities).some(
      ([id, entry]) =>
        entry.datasetCode === identity.datasetCode && Number(id) !== datasetId,
    ) ||
    state.copies.some(
      (copy) =>
        copy.dataset.datasetCode === identity.datasetCode &&
        copy.dataset.id !== datasetId,
    )
  )
    throw new Error(tr("idConflict"));
}

/** 提交导入前检查业务编号冲突，避免已知冲突仍启动真实上传。 */
export async function assertDatasetIdentityAvailable(
  identity: DatasetIdentity,
): Promise<void> {
  assertAvailable(await getDatasetCatalog(), identity);
}

/** 当前页面串行合并，多标签页通过版本比较拒绝旧快照覆盖。 */
async function saveCatalog(
  change: (state: DatasetCatalog) => void,
): Promise<void> {
  const task = saving
    .catch(() => undefined)
    .then(async () => {
      const previous = await readMockStorage(KEY, isCatalog);
      const next = structuredClone<DatasetCatalog>(
        previous ?? { schema: 1, identities: {}, copies: [] },
      );
      change(next);
      // 首次写入也检查快照，防止另一个页面已创建目录。
      if (!(await compareAndSwapMockStorage(KEY, previous, next)))
        throw new Error(tr("changed"));
    });
  saving = task;
  await task;
}

/** 导入成功后绑定后端实际主键；失败可只重试元信息，不重复上传。 */
export async function saveDatasetIdentity(
  id: number,
  identity: DatasetIdentity,
): Promise<void> {
  await saveCatalog((state) => {
    assertAvailable(state, identity, id);
    state.identities[id] = identity;
  });
}

/** 保存内置样例的关联场景，不改同 ID 的远端数据集。 */
export async function updateLlmDemoScenes(sceneIds: number[]): Promise<void> {
  const selection = [...sceneIds];
  await saveCatalog((state) => {
    state.llmDemoSceneIds = selection;
  });
}

/** 将身份和已保存副本合入共享集合，服务原始对象及内部ID保持不变。 */
export function applyDatasetCatalog(
  datasets: readonly Dataset[],
  catalog: DatasetCatalog,
): Dataset[] {
  const rows = new Map(datasets.map((dataset) => [dataset.id, dataset]));
  for (const copy of catalog.copies) rows.set(copy.dataset.id, copy.dataset);
  return [...rows.values()]
    .filter(
      (dataset) =>
        dataset.dataSource === "search" ||
        !catalog.deletedLocalIds?.includes(dataset.id),
    )
    .map((dataset) => ({
      ...dataset,
      ...catalog.identities[dataset.id],
      ...(dataset.id === LLM_DEMO_DATASET_ID &&
      dataset.dataSource !== "search" &&
      catalog.llmDemoSceneIds
        ? { sceneIds: catalog.llmDemoSceneIds }
        : {}),
    }));
}

/** 移除用户副本，并标记样例或导入记录，避免下次合并来源时恢复。 */
export async function deleteLocalDataset(record: Dataset): Promise<void> {
  if (record.dataSource === "search" || record.projectReferenceCount > 0)
    throw new Error(
      i18n.global.t("datasetManagement.feedback.actionUnavailable"),
    );
  await saveCatalog((state) => {
    state.copies = state.copies.filter(
      ({ dataset }) => dataset.id !== record.id,
    );
    delete state.identities[record.id];
    state.deletedLocalIds = [
      ...new Set([...(state.deletedLocalIds ?? []), record.id]),
    ];
  });
}

/** 冻结所有页的URL引用和可用元数据，不读取文件内容或向存储写入原图。 */
export async function copyDatasetReference(
  source: Dataset,
  identity: DatasetIdentity,
  settings?: Pick<DatasetReferenceCopy, "search" | "importDesign">,
): Promise<Dataset> {
  if (source.status !== "SUCCESS") throw new Error(tr("readyOnly"));
  if (Number(identity.datasetCode) === source.id)
    throw new Error(tr("idConflict"));
  await assertDatasetIdentityAvailable(identity);
  const previousCopy = (await getDatasetCatalog()).copies.find(
    (copy) => copy.dataset.id === source.id,
  );
  const search =
    source.dataSource === "search"
      ? await getSearchDatasetSnapshot(source.id)
      : (settings?.search ?? previousCopy?.search);
  const importDesign = settings?.importDesign ?? previousCopy?.importDesign;
  const { getDatasetSamplesApi } = await import("./dataset");
  const samples: DatasetSample[] = [];
  let total: number | undefined;
  for (let page = 1; !importDesign; page += 1) {
    const result = await getDatasetSamplesApi({
      datasetId: source.id,
      ...(source.dataSource === "search" && { dataSource: source.dataSource }),
      page,
      pageSize: 200,
    });
    // 分页期间成员变动或空页不能被保存为一个貌似成功的残缺副本。
    if (
      !Number.isSafeInteger(result.total) ||
      result.total < 0 ||
      (total !== undefined && result.total !== total) ||
      (!result.list.length && samples.length < result.total)
    )
      throw new Error(tr("samplesChanged"));
    total = result.total;
    samples.push(...result.list);
    if (samples.length >= total) break;
  }
  if (!importDesign && samples.length !== total)
    throw new Error(tr("samplesChanged"));
  const dataset: Dataset = {
    ...source,
    dataSource: undefined,
    ...identity,
    id: Number(identity.datasetCode),
    name: `${source.name}-副本`,
    sourceDatasetId: source.id,
    projectReferenceCount: 0,
    itemCount: importDesign ? source.itemCount : samples.length,
    isDeleted: false,
    updatedAt: identity.createdAt,
  };
  await saveCatalog((state) => {
    assertAvailable(state, identity);
    // 数字主键也不能与已登记的真实主键重叠。
    if (
      state.identities[dataset.id] ||
      state.deletedLocalIds?.includes(dataset.id)
    )
      throw new Error(tr("idConflict"));
    state.copies.push({
      dataset,
      samples,
      // 原有场景、样本及向量身份作为独立元数据保存，原对象和存储内容不变。
      search: search
        ? {
            ...search,
            id: dataset.id,
            name: dataset.name,
            createdAt: identity.createdAt,
          }
        : undefined,
      importDesign: importDesign ? { ...importDesign, dataset } : undefined,
    });
  });
  return dataset;
}

/** 副本关联场景独立保存，不把修改提交到原数据集。 */
export async function updateReferenceSettings(
  id: number,
  patch: { sceneIds?: number[]; autoVector?: boolean },
): Promise<void> {
  await saveCatalog((state) => {
    const copy = state.copies.find((item) => item.dataset.id === id);
    const settings = copy?.search ?? copy?.importDesign;
    if (!settings) throw new Error(tr("changed"));
    Object.assign(settings, patch);
  });
}
