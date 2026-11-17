import type {
  ScenarioIframeAnnotationInput,
  ScenarioIframeAnnotationObject,
  ScenarioIframeClassAttributes,
  ScenarioIframeGenerationType,
  ScenarioIframeJson,
  ScenarioIframeReviewAction,
} from "@/api/scenario-iframe";

/** 工作台交还完整有效几何投影，不包含视图筛选或临时显隐。 */
export interface ScenarioBusinessObjectDraft {
  frontId: string;
  id?: number | null;
  source: "MODEL" | "HUMAN";
  name: string;
  labelId: number;
  labelAttributes: ScenarioIframeJson;
  trackId: string | null;
  /** 未提供时沿用已知生成方式；显式 null 仍交由接口默认规则处理。 */
  generationType?: ScenarioIframeGenerationType | null;
  classAttributes: ScenarioIframeClassAttributes;
  originObjectId?: number | null;
  reviewAction?: ScenarioIframeReviewAction | null;
}

/** 不依赖工作台几何结构，仅读取各平台保存时写入的稳定前端身份。 */
export function objectFrontId(object: ScenarioIframeAnnotationObject): string {
  const front = object.classAttributes?.frontObject;
  if (front && typeof front === "object" && !Array.isArray(front)) {
    const id = front.id;
    if (typeof id === "string" || typeof id === "number") return String(id);
  }
  return String(object.id);
}

/** 公共层决定来源覆盖；MODEL 原始记录永远不出现在人工保存快照中。 */
export function buildHumanSnapshot(
  original: ScenarioIframeAnnotationObject[],
  effective: ScenarioBusinessObjectDraft[],
  previous: ScenarioIframeAnnotationInput[] = [],
  deletedOrigins: ReadonlySet<number> = new Set(),
): ScenarioIframeAnnotationInput[] {
  const frontIds = new Set<string>();
  const modelIds = new Set(
    original.filter((item) => item.source === "MODEL").map((item) => item.id),
  );
  const originalHuman = original.filter((item) => item.source === "HUMAN");
  const deletedModels = new Set(deletedOrigins);
  // 某些结果查询只返回人工覆盖，仍需保留其指向模型的删除语义。
  for (const item of originalHuman) {
    if (item.originObjectId) modelIds.add(item.originObjectId);
    if (item.reviewAction === "DELETE" && item.originObjectId)
      deletedModels.add(item.originObjectId);
  }
  const humans: ScenarioIframeAnnotationInput[] = [];
  const visibleModels = new Set<number>();
  for (const item of effective) {
    if (!item.frontId || frontIds.has(item.frontId))
      throw new Error("对象前端身份为空或重复");
    frontIds.add(item.frontId);
    // 撤销命令可以携带保存前的 MODEL 身份，先用稳定前端身份找回人工覆盖。
    const originHint =
      item.originObjectId ?? (item.source === "MODEL" ? item.id : null);
    const known =
      originalHuman.find(
        (entry) =>
          entry.id === item.id || objectFrontId(entry) === item.frontId,
      ) ??
      originalHuman.find(
        (entry) =>
          originHint &&
          deletedModels.has(originHint) &&
          entry.originObjectId === originHint,
      );
    const origin =
      item.originObjectId ??
      known?.originObjectId ??
      (item.id && (modelIds.has(item.id) || deletedModels.has(item.id))
        ? item.id
        : null);
    if (item.source === "MODEL") {
      if (!origin || (!modelIds.has(origin) && !deletedModels.has(origin)))
        throw new Error("模型对象不属于已查询帧");
      // 未保存删除仍可取消墓碑；已提交删除必须以有效 MODIFY 显式恢复。
      if (!deletedModels.has(origin)) {
        visibleModels.add(origin);
        continue;
      }
    }
    if (
      !Number.isSafeInteger(item.labelId) ||
      item.labelId <= 0 ||
      !item.classAttributes
    )
      throw new Error("对象标签或几何缺失");
    // 撤销/重做可能仍携带旧快照，以已恢复的稳定前端身份补回后端主键。
    const prior = previous.find((entry) => entry.frontId === item.frontId);
    // 不复用已过滤墓碑的旧 ID；恢复时由会话按需取得正式人工身份。
    const id =
      known?.id ?? (prior?.reviewAction !== "DELETE" ? prior?.id : undefined);
    if (
      humans.some(
        (entry) =>
          (id && entry.id === id) ||
          (origin && entry.originObjectId === origin),
      )
    )
      throw new Error("人工对象身份或模型覆盖重复");
    if (origin && !modelIds.has(origin) && !deletedModels.has(origin))
      throw new Error("人工覆盖引用了当前帧之外的模型");
    const content = {
      ...(id ? { id } : {}),
      frontId: item.frontId,
      name: item.name,
      labelId: item.labelId,
      labelAttributes: item.labelAttributes,
      trackId: item.trackId,
      // 共享旧调用可能省略新字段，优先保留当前草稿，其次沿用查询结果。
      generationType:
        item.generationType !== undefined
          ? item.generationType
          : prior?.generationType !== undefined
            ? prior.generationType
            : known?.generationType,
      classAttributes: item.classAttributes,
    };
    humans.push(
      origin
        ? { ...content, reviewAction: "MODIFY", originObjectId: origin }
        : { ...content, reviewAction: "ADD", originObjectId: null },
    );
  }
  for (const modelId of modelIds) {
    if (
      visibleModels.has(modelId) ||
      humans.some((entry) => entry.originObjectId === modelId)
    )
      continue;
    const known = originalHuman.find(
      (entry) => entry.originObjectId === modelId,
    );
    const prior = previous.find((entry) => entry.originObjectId === modelId);
    humans.push({
      ...(known?.id || prior?.id ? { id: known?.id ?? prior?.id } : {}),
      frontId:
        prior?.frontId ??
        (known ? objectFrontId(known) : `delete-model-${modelId}`),
      reviewAction: "DELETE",
      generationType: null,
      originObjectId: modelId,
      classAttributes: null,
    });
  }
  return structuredClone(humans);
}
