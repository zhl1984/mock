export const modalities = [
  "text",
  "image",
  "audio",
  "video",
  "multimodal",
  "other",
] as const;
export type Modality = (typeof modalities)[number];
export type FileKind = Exclude<Modality, "multimodal"> | "pointCloud" | "dicom";
export const platformOwnerId = "platform";

export interface SampleFile {
  path: string;
  kind: FileKind;
  size?: number;
  href?: string;
  preview?: string;
}
export interface CatalogSample {
  id: string;
  name: string;
  text?: string;
  files: SampleFile[];
}
export interface PublishedAnnotation {
  sampleId: string;
  source: "coco" | "voc" | "yolo" | "template" | "llm" | "other";
  version: string;
  result: unknown;
}
export interface Snapshot {
  samples: CatalogSample[];
  annotations: PublishedAnnotation[];
}
export type VersionReason = "import" | "samples" | "annotation";
export interface CatalogVersion extends Snapshot {
  id: string;
  eventId: string;
  reason: VersionReason;
  source: string;
  createdAt: string;
}
export interface CatalogDataset {
  id: string;
  ownerId: string;
  ownerName: string;
  name: string;
  modality: Modality;
  businessType: string;
  format: string;
  source: string;
  description: string;
  sampleCount: number;
  updatedAt: string;
  current: Snapshot;
  versions: CatalogVersion[];
}
export interface CatalogQuery {
  ownerId?: string;
  modality?: Modality;
  keyword?: string;
  page: number;
  pageSize: number;
}

/** 数据类型独立于业务类型，按实际包含的素材模态单归类。 */
export function classifyModalities(samples: Modality[][]): Modality {
  const types = [...new Set(samples.flat())];
  return types.length > 1 ? "multimodal" : (types[0] ?? "other");
}

/** 标识符和名称均可查，先过滤与排序，再切当前页。 */
export function queryCatalog(datasets: CatalogDataset[], query: CatalogQuery) {
  const keyword = query.keyword?.trim().toLowerCase() ?? "";
  const filtered = datasets
    .filter(
      (dataset) =>
        (!query.ownerId || dataset.ownerId === query.ownerId) &&
        (!query.modality || dataset.modality === query.modality) &&
        (!keyword ||
          [dataset.id, dataset.name].some((value) =>
            value.toLowerCase().includes(keyword),
          )),
    )
    .sort(
      (a, b) =>
        b.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(b.id),
    );
  const offset = (query.page - 1) * query.pageSize;
  return {
    items: filtered.slice(offset, offset + query.pageSize),
    total: filtered.length,
  };
}

/** 版本记录只保存清单和标注结果引用所需的数据，同一事件重试不重复追加。 */
export function appendVersion(
  dataset: CatalogDataset,
  eventId: string,
  reason: VersionReason,
  snapshot: Snapshot,
  createdAt: string,
): CatalogDataset {
  if (dataset.versions.some((version) => version.eventId === eventId))
    return dataset;
  const id = `v${dataset.versions.length + 1}`;
  const current = JSON.parse(JSON.stringify(snapshot)) as Snapshot;
  return {
    ...dataset,
    sampleCount: current.samples.length,
    current,
    updatedAt: createdAt,
    versions: [
      { ...current, id, eventId, reason, source: dataset.source, createdAt },
      ...dataset.versions,
    ],
  };
}
