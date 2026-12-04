import type {
  DatasetCatalogRecord,
  DatasetCatalogType,
} from "@/api/dataset-catalog";

/** 将关键词、类型和归属同时应用于数据集目录。 */
export function filterDatasetCatalog(
  records: readonly DatasetCatalogRecord[],
  keyword: string,
  type: DatasetCatalogType | "",
  owner: string,
): DatasetCatalogRecord[] {
  const search = keyword.trim().toLocaleLowerCase();
  return records.filter(
    (record) =>
      (!type || record.type === type) &&
      (!owner || record.owner === owner) &&
      (!search ||
        record.name.toLocaleLowerCase().includes(search) ||
        record.id.toLocaleLowerCase().includes(search)),
  );
}
