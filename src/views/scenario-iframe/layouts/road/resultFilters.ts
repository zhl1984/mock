import type {
  RoadResolvedFilters,
  RoadResultFilterData,
  RoadResultFilters,
} from "./types";

/** 旧字段兼容顺序只在 road 内维护，空值不生成虚构人员。 */
function firstValue(record: Record<string, unknown>, keys: string[]) {
  return keys
    .map((key) => record[key])
    .find(
      (value) =>
        typeof value === "number" ||
        (typeof value === "string" && value !== ""),
    );
}
const NAME_KEYS = [
  "createdByName",
  "creatorName",
  "createByName",
  "userName",
  "annotatorName",
];
const ID_KEYS = [
  "createdBy",
  "creatorId",
  "createBy",
  "userId",
  "annotatorId",
  ...NAME_KEYS,
];

/** 从完整帧对象推导人工标注人，不能使用已经筛掉对象的画布集合。 */
export function buildResultFilters(
  data: RoadResultFilterData,
  sourceCategory: RoadResultFilters["sourceCategory"],
): RoadResultFilters {
  const names = new Map<string, string>();
  for (const object of data.objects) {
    if (object.sourceType === "MODEL" || object.modelRun) continue;
    const value = firstValue(object, ID_KEYS);
    if (value === undefined) continue;
    const id = String(value);
    if (!names.has(id))
      names.set(id, String(firstValue(object, NAME_KEYS) ?? value));
  }
  const { confidence, occlusion, annotator } = data.qualityFilters;
  return {
    sourceCategory,
    confidence:
      confidence === "high" || confidence === "medium" || confidence === "low"
        ? confidence
        : "all",
    occlusion: occlusion === "yes" || occlusion === "no" ? occlusion : "all",
    annotator:
      sourceCategory === "human" && names.has(annotator) ? annotator : "all",
    annotators: Array.from(names, ([value, label]) => ({ value, label })),
  };
}

/** 将界面分类解析为旧运行时筛选条件；空 AI 不回退人工，人工无来源沿用未分配任务键。 */
export function resolveResultFilters(
  data: RoadResultFilterData,
  filters: RoadResultFilters,
): RoadResolvedFilters {
  let sourceFilters = [data.filterAll];
  if (filters.sourceCategory !== "all") {
    sourceFilters = data.sources
      .filter(
        (source) =>
          (source.sourceType === "MODEL") === (filters.sourceCategory === "ai"),
      )
      .map((source) => source.sourceId);
    if (filters.sourceCategory === "human" && !sourceFilters.length)
      sourceFilters = [data.withoutTaskId];
  }
  const visibleSources = data.sources.filter(
    (source) =>
      filters.sourceCategory === "all" ||
      sourceFilters.includes(source.sourceId),
  );
  const activeSourceData =
    visibleSources.some(
      (source) => source.sourceId === data.activeSourceData,
    ) || !visibleSources.length
      ? data.activeSourceData
      : visibleSources[0]!.sourceId;
  return {
    sourceFilters,
    activeSourceData,
    qualityFilters: {
      confidence: filters.confidence,
      occlusion: filters.occlusion,
      annotator: filters.sourceCategory === "human" ? filters.annotator : "all",
    },
  };
}

/** 校验跨窗口的原始筛选快照，缺失集合不当作合法空业务数据。 */
export function isResultFilterData(
  value: unknown,
): value is RoadResultFilterData | undefined {
  if (value === undefined) return true;
  if (!value || typeof value !== "object") return false;
  const data = value as RoadResultFilterData;
  return (
    Array.isArray(data.sources) &&
    data.sources.every(
      (source) =>
        source &&
        typeof source.sourceId === "string" &&
        typeof source.sourceType === "string",
    ) &&
    Array.isArray(data.sourceFilters) &&
    data.sourceFilters.every((id) => typeof id === "string") &&
    typeof data.filterAll === "string" &&
    typeof data.withoutTaskId === "string" &&
    typeof data.activeSourceData === "string" &&
    !!data.qualityFilters &&
    [
      data.qualityFilters.confidence,
      data.qualityFilters.occlusion,
      data.qualityFilters.annotator,
    ].every((item) => typeof item === "string") &&
    Array.isArray(data.objects) &&
    data.objects.every(
      (item) => item && typeof item === "object" && !Array.isArray(item),
    ) &&
    typeof data.disabled === "boolean"
  );
}
