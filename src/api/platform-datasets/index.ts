import seed from "../../../mock/data/platform-dataset-catalog-seed.json";
import { compareAndSwapMockStorage, readMockStorage } from "@/api/mock-storage";
import { useUserStore } from "@/stores/user";
import { i18n } from "@/locales";
import { prepareImport, type ImportInput } from "./prepare-import";
import type { CatalogDataset } from "./catalog";

export interface CatalogStore {
  datasets: CatalogDataset[];
  assets: Record<string, string>;
}
const key = "platform-dataset-catalog-v1";
const seedCatalog: CatalogStore = seed as CatalogStore;

/** 运维设计数据的入口仍受当前登录角色约束。 */
function assertAdministrator(): void {
  if (useUserStore().user?.roleCode !== "R0")
    throw new Error(i18n.global.t("platformDatasets.forbidden"));
}

/** 校验项目 Mock 存储的顶层形状。 */
function isCatalog(value: unknown): value is CatalogStore {
  const store = value as Partial<CatalogStore> | null;
  return (
    !!store &&
    Array.isArray(store.datasets) &&
    !!store.assets &&
    typeof store.assets === "object"
  );
}

/** 加载跨归属的独立设计目录，页面按用户条件查询。 */
export async function loadPlatformCatalog(): Promise<CatalogStore> {
  assertAdministrator();
  const result = await readMockStorage(key, isCatalog);
  assertAdministrator();
  return result ?? structuredClone(seedCatalog);
}

/** 在同一次保存中写入平台自有数据、原文件引用和初版清单。 */
export async function importPlatformDataset(
  input: ImportInput,
): Promise<CatalogDataset> {
  assertAdministrator();
  const t = i18n.global.t;
  const prepared = await prepareImport(
    input,
    t(`platformDatasets.business.${input.format}`),
    t("platformDatasets.importSource"),
  );
  const saved = await readMockStorage(key, isCatalog);
  assertAdministrator();
  const original = saved ?? seedCatalog;
  const next: CatalogStore = {
    datasets: [prepared.dataset, ...original.datasets],
    assets: { ...original.assets, ...prepared.assets },
  };
  const size = new TextEncoder().encode(
    JSON.stringify({ data: next, expectedData: saved }),
  ).length;
  if (size > 25 * 1024 * 1024)
    throw new Error(t("platformDatasets.storageLimit"));
  if (!(await compareAndSwapMockStorage<CatalogStore | null>(key, saved, next)))
    throw new Error(t("platformDatasets.catalogConflict"));
  return prepared.dataset;
}
