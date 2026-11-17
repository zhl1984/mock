import type {
  ScenarioIframeAnnotationObject,
  ScenarioIframeAnnotationInput,
  ScenarioIframeAnnotationsResult,
  ScenarioIframeFrame,
  ScenarioIframeGlobalLabelAttribute,
  ScenarioIframeId,
  ScenarioIframeJson,
  ScenarioIframeLabelConfig,
  ScenarioIframePage,
  ScenarioIframeTask,
} from "@/api/scenario-iframe";
import type { scenarioIframeApi } from "../../../api";
import { isEqual } from "@/utils/lodash";
import {
  validateAttributes,
  type ScenarioBusinessValidationResult,
} from "./validation";
import {
  buildHumanSnapshot,
  objectFrontId,
  type ScenarioBusinessObjectDraft,
} from "./edits";
export type { ScenarioBusinessObjectDraft } from "./edits";

/** 仅注入现有只读 API；导入此工厂不会创建 HTTP 或 UI 实例。 */
export type ScenarioBusinessReadApi = Pick<
  typeof scenarioIframeApi,
  "getTaskInfo" | "getLabelConfig" | "getFrames" | "queryAnnotations"
>;

export interface ScenarioBusinessFrame {
  /** 保留 API 实际返回的结果，不额外查询被过滤的删除记录。 */
  objects: ScenarioIframeAnnotationObject[];
  modelObjects: ScenarioIframeAnnotationObject[];
  humanObjects: ScenarioIframeAnnotationObject[];
  /** 渲染层只消费有效投影，不得用此列表替代完整人工保存快照。 */
  effectiveObjects: ScenarioIframeAnnotationObject[];
}

export interface ScenarioBusinessSnapshot {
  dirtyFrameIds?: number[];
  pendingIdentityFrameIds?: number[];
  revision?: number;
  taskId?: ScenarioIframeId;
  itemId?: ScenarioIframeId;
  task?: ScenarioIframeTask;
  labelConfig?: ScenarioIframeLabelConfig;
  frames?: ScenarioIframePage<ScenarioIframeFrame>;
  annotationResultId?: number;
  /** 全局属性按样本保存；对外读取当前草稿覆盖后的有效值。 */
  GLOBAL?: ScenarioIframeGlobalLabelAttribute[] | null;
  globalAttributesDirty?: boolean;
  pendingGlobalIdentity?: boolean;
  cachedFrameIds: number[];
}

/** URL 的字符串 ID 与 API 数字 ID 指向同一个业务实体。 */
function sameId(left: ScenarioIframeId | undefined, right: ScenarioIframeId) {
  return left !== undefined && String(left) === String(right);
}

/** 后端对象主键必须是可安全比较的正整数，避免无效身份进入覆盖关系。 */
function validId(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

/** 显式失败代替空数组兜底，防止错误查询结果成为后续清空保存的依据。 */
function requireContract(
  condition: unknown,
  message: string,
): asserts condition {
  if (!condition) throw new Error(`场景业务会话：${message}`);
}

/** 仅演算来源覆盖；几何及其他业务字段原样保留给调用方。 */
function projectFrame(
  objects: ScenarioIframeAnnotationObject[],
): ScenarioBusinessFrame {
  const modelObjects = objects.filter((object) => object.source === "MODEL");
  const humanObjects = objects.filter((object) => object.source === "HUMAN");
  // 无论是修改还是删除，只要人工结果关联原模型，模型都退出有效投影。
  const overridden = new Set(
    humanObjects.map((object) => object.originObjectId),
  );
  return {
    objects,
    modelObjects,
    humanObjects,
    effectiveObjects: [
      ...modelObjects.filter((object) => !overridden.has(object.id)),
      ...humanObjects.filter((object) => object.reviewAction !== "DELETE"),
    ],
  };
}

/** 校验对象身份与覆盖关系，不解析 road 等工作台独有的几何协议。 */
function validateObjects(objects: ScenarioIframeAnnotationObject[]) {
  const ids = new Set<number>();
  for (const object of objects) {
    requireContract(
      object && validId(object.id) && !ids.has(object.id),
      "对象 ID 无效或重复",
    );
    requireContract(
      object.source === "MODEL" || object.source === "HUMAN",
      "对象 source 无效",
    );
    requireContract(
      object.reviewAction == null ||
        ["ADD", "MODIFY", "DELETE"].includes(object.reviewAction),
      "对象 reviewAction 无效",
    );
    // 删除标记只负责遮蔽模型，保存协议允许不带标签和几何字段。
    const tombstone =
      object.source === "HUMAN" && object.reviewAction === "DELETE";
    requireContract(tombstone || validId(object.labelId), "对象 labelId 无效");
    requireContract(
      object.originObjectId == null || validId(object.originObjectId),
      "对象 originObjectId 无效",
    );
    if (
      object.source === "HUMAN" &&
      (object.reviewAction === "MODIFY" || tombstone)
    ) {
      requireContract(
        validId(object.originObjectId),
        "人工覆盖缺少原始模型 ID",
      );
    }
    ids.add(object.id);
  }
}

/**
 * 创建与宿主同寿命的业务会话；只读调用兼容，编辑保存能力显式使用。
 * taskEpoch 隔离任务，itemLoadEpoch 隔离候选样本加载，itemEpoch 隔离已提交样本的业务响应。
 */
export function createScenarioBusinessSession(
  api: ScenarioBusinessReadApi &
    Partial<Pick<typeof scenarioIframeApi, "saveAnnotations" | "submitSample">>,
) {
  let destroyed = false;
  let taskEpoch = 0;
  let itemEpoch = 0;
  let itemLoadEpoch = 0;
  let requestedItemId: ScenarioIframeId | undefined;
  let snapshot: ScenarioBusinessSnapshot = { cachedFrameIds: [] };
  const frameCache = new Map<number, ScenarioBusinessFrame>();
  // 仅记录本样本已提交删除的模型归属，供撤销恢复使用，不追踪墓碑身份或几何。
  const deletedOrigins = new Map<number, Set<number>>();
  type FrameDraft = {
    revision: number;
    objects: ScenarioIframeAnnotationInput[];
    effectiveObjects: ScenarioBusinessObjectDraft[];
  };
  const drafts = new Map<number, FrameDraft>();
  const committedDrafts = new Map<number, ScenarioIframeAnnotationInput[]>();
  const pendingIdentity = new Map<number, FrameDraft>();
  type GlobalDraft = {
    revision: number;
    attributes: ScenarioIframeGlobalLabelAttribute[];
  };
  let globalDraft: GlobalDraft | undefined;
  let pendingGlobal: GlobalDraft | undefined;
  // 全局编辑和回读都提高版本，使此前发起的普通帧查询不能回滚全局数据。
  let globalVersion = 0;
  let revision = 0;
  let saving: Promise<ScenarioBusinessSaveResult> | undefined;
  let taskRequest:
    | Promise<{
        task: ScenarioIframeTask;
        labelConfig: ScenarioIframeLabelConfig;
      }>
    | undefined;
  let itemRequest:
    | Promise<{
        task: ScenarioIframeTask;
        labelConfig: ScenarioIframeLabelConfig;
        frames: ScenarioIframePage<ScenarioIframeFrame>;
      }>
    | undefined;

  /** 已销毁会话只能读取空快照，不能重新请求。 */
  function ensureAlive() {
    requireContract(!destroyed, "会话已销毁");
  }

  /** 切任务或销毁时清理已提交样本，同时失效所有候选样本请求。 */
  function clearItem() {
    itemEpoch += 1;
    itemLoadEpoch += 1;
    requestedItemId = undefined;
    itemRequest = undefined;
    frameCache.clear();
    deletedOrigins.clear();
    drafts.clear();
    committedDrafts.clear();
    pendingIdentity.clear();
    globalDraft = undefined;
    pendingGlobal = undefined;
    globalVersion += 1;
    snapshot = {
      taskId: snapshot.taskId,
      task: snapshot.task,
      labelConfig: snapshot.labelConfig,
      cachedFrameIds: [],
    };
  }

  /** 获取并缓存同任务配置，失败后允许重试；调用方拿到独立快照。 */
  async function loadTask(taskId: ScenarioIframeId) {
    ensureAlive();
    if (!sameId(snapshot.taskId, taskId)) {
      requireContract(
        !drafts.size &&
          !pendingIdentity.size &&
          !globalDraft &&
          !pendingGlobal &&
          !saving,
        "当前样本尚有未保存或待同步结果",
      );
      // 跨任务切换同时清理标签和样本；同任务切样本可继续复用标签配置。
      taskEpoch += 1;
      clearItem();
      snapshot = { taskId, cachedFrameIds: [] };
      taskRequest = undefined;
    }
    const epoch = taskEpoch;
    if (!taskRequest) {
      taskRequest = Promise.all([
        api.getTaskInfo(taskId),
        api.getLabelConfig(taskId),
      ])
        .then(([task, labelConfig]) => {
          ensureAlive();
          requireContract(epoch === taskEpoch, "任务响应已过期");
          requireContract(
            task && sameId(task.id, taskId) && Array.isArray(task.samples),
            "任务身份或样本列表无效",
          );
          requireContract(
            labelConfig &&
              sameId(labelConfig.taskId, taskId) &&
              Array.isArray(labelConfig.labels) &&
              Array.isArray(
                labelConfig.labels.filter(
                  (label) => label.labelType === "GLOBAL",
                ),
              ),
            "标签配置身份或列表无效",
          );
          const data = structuredClone({ task, labelConfig });
          // API 调用方可能仍持有响应引用，缓存先复制再对外发布。
          snapshot.task = data.task;
          snapshot.labelConfig = data.labelConfig;
          return data;
        })
        .catch((error: unknown) => {
          // 旧请求失败不得清掉新任务正在使用的请求。
          if (epoch === taskEpoch) taskRequest = undefined;
          throw error;
        });
    }
    const data = await taskRequest;
    // 命中缓存也要复核版本：await 让出执行权期间仍可能发生任务切换。
    ensureAlive();
    requireContract(epoch === taskEpoch, "任务响应已过期");
    return structuredClone(data);
  }

  /** 完整校验候选样本后才提交上下文；同任务加载失败保留原画布对应的业务缓存。 */
  async function loadItem(taskId: ScenarioIframeId, itemId: ScenarioIframeId) {
    ensureAlive();
    if (!sameId(snapshot.taskId, taskId) || !sameId(snapshot.itemId, itemId))
      requireContract(
        !drafts.size &&
          !pendingIdentity.size &&
          !globalDraft &&
          !pendingGlobal &&
          !saving,
        "当前样本尚有未保存或待同步结果",
      );
    const taskPromise = loadTask(taskId);
    if (!sameId(requestedItemId, itemId)) {
      // 加载目标与已提交上下文分离，旧样本在请求失败时仍可继续编辑保存。
      itemLoadEpoch += 1;
      requestedItemId = itemId;
      itemRequest = undefined;
    }
    const epoch = itemLoadEpoch;
    if (!itemRequest) {
      itemRequest = taskPromise
        .then(async (data) => {
          ensureAlive();
          requireContract(epoch === itemLoadEpoch, "样本请求已过期");
          requireContract(
            data.task.samples.some((sample) => sameId(sample.itemId, itemId)),
            "样本不属于当前任务",
          );
          const firstPage = await api.getFrames(itemId);
          ensureAlive();
          requireContract(epoch === itemLoadEpoch, "样本响应已过期");
          requireContract(
            firstPage &&
              firstPage.pageNo === 1 &&
              Number.isSafeInteger(firstPage.pageSize) &&
              firstPage.pageSize > 0 &&
              Array.isArray(firstPage.list) &&
              Number.isSafeInteger(firstPage.total) &&
              firstPage.total >= firstPage.list.length,
            "首帧列表分页结构无效",
          );
          const pages = Math.ceil(firstPage.total / firstPage.pageSize);
          requireContract(
            pages === 0 || firstPage.list.length > 0,
            "帧列表首分页为空",
          );
          const allFrames = [...firstPage.list];
          for (let pageNo = 2; pageNo <= pages; pageNo += 1) {
            const page = await api.getFrames(itemId, {
              pageNo,
              pageSize: firstPage.pageSize,
            });
            ensureAlive();
            requireContract(epoch === itemLoadEpoch, "帧分页响应已过期");
            requireContract(
              page &&
                page.pageNo === pageNo &&
                page.pageSize === firstPage.pageSize &&
                page.total === firstPage.total &&
                Array.isArray(page.list) &&
                page.list.length > 0,
              "帧分页响应不连续或为空",
            );
            allFrames.push(...page.list);
          }
          requireContract(
            allFrames.length === firstPage.total,
            "帧列表总数不一致",
          );
          const frames = { ...firstPage, list: allFrames };
          // 数量相等不足以证明完整，重复主键也可能掩盖丢帧。
          const ids = frames.list.map((frame) => frame?.frameId);
          requireContract(
            ids.every(validId) && new Set(ids).size === ids.length,
            "帧 ID 无效或重复",
          );
          if (!sameId(snapshot.itemId, itemId)) {
            // 加载期间旧画布可能继续编辑，提交切换前再次拒绝丢弃新草稿或在途保存。
            requireContract(
              !drafts.size &&
                !pendingIdentity.size &&
                !globalDraft &&
                !pendingGlobal &&
                !saving,
              "当前样本尚有未保存或待同步结果",
            );
            itemEpoch += 1;
            frameCache.clear();
            drafts.clear();
            committedDrafts.clear();
            deletedOrigins.clear();
            pendingIdentity.clear();
            globalDraft = undefined;
            pendingGlobal = undefined;
            globalVersion += 1;
            snapshot = {
              taskId,
              task: snapshot.task,
              labelConfig: snapshot.labelConfig,
              itemId,
              cachedFrameIds: [],
            };
          }
          snapshot.frames = structuredClone(frames);
          return { ...data, frames: snapshot.frames };
        })
        .catch((error: unknown) => {
          if (epoch === itemLoadEpoch) itemRequest = undefined;
          throw error;
        });
    } else {
      // 复用样本请求时仍消费配置请求的失败，避免销毁后的未处理拒绝。
      await taskPromise;
    }
    const data = await itemRequest;
    // 已完成的同样本请求也可能在 await 期间失效。
    ensureAlive();
    requireContract(epoch === itemLoadEpoch, "样本响应已过期");
    return structuredClone(data);
  }

  /** 按帧查询并缓存原始结果，校验整批后才写入缓存。 */
  async function queryFrames(
    taskId: ScenarioIframeId,
    itemId: ScenarioIframeId,
    frameIds: number[],
  ): Promise<ScenarioIframeAnnotationsResult> {
    ensureAlive();
    requireContract(
      sameId(snapshot.taskId, taskId) &&
        sameId(snapshot.itemId, itemId) &&
        snapshot.frames,
      "当前任务或样本尚未加载",
    );
    const knownFrames = new Set(
      snapshot.frames.list.map((frame) => frame.frameId),
    );
    requireContract(
      frameIds.length > 0 &&
        new Set(frameIds).size === frameIds.length &&
        frameIds.every((id) => knownFrames.has(id)),
      "请求帧不属于当前样本或重复",
    );
    const epoch = itemEpoch;
    const queriedGlobalVersion = globalVersion;
    // 帧级缓存避免重复恢复；重叠并发请求允许重复读，不互相取消。
    const missing = frameIds.filter((id) => !frameCache.has(id));
    if (missing.length) {
      const result = await api.queryAnnotations(taskId, itemId, {
        scope: { targetTypes: ["GLOBAL", "FRAME"], frameIds: missing },
      });
      ensureAlive();
      requireContract(epoch === itemEpoch, "标注响应已过期");
      requireContract(
        result &&
          sameId(result.itemId, itemId) &&
          validId(result.annotationResultId) &&
          Array.isArray(result.FRAME) &&
          Object.prototype.hasOwnProperty.call(result, "GLOBAL") &&
          result.GLOBAL !== undefined,
        "标注结果身份或结构无效",
      );
      const received = new Set<number>();
      // 整批验证完毕才入缓存，单个坏对象不能造成半批数据已加载。
      for (const frame of result.FRAME) {
        requireContract(
          frame &&
            missing.includes(frame.frameId) &&
            !received.has(frame.frameId) &&
            Array.isArray(frame.objects),
          "标注帧缺少 objects、重复或不在请求范围",
        );
        validateObjects(frame.objects);
        received.add(frame.frameId);
      }
      requireContract(
        missing.every((id) => received.has(id)),
        "标注响应缺少请求帧，不能当作空帧",
      );
      // 服务端须显式返回 objects: []；省略一帧不能被解释为合法空帧。
      const copied = structuredClone(result);
      for (const frame of copied.FRAME ?? []) {
        frameCache.set(frame.frameId, projectFrame(frame.objects));
        // 显式未过滤查询也可接入；只记删除归属，恢复后不依赖墓碑继续返回。
        deletedOrigins.set(
          frame.frameId,
          new Set(
            frame.objects.flatMap((entry) =>
              entry.source === "HUMAN" &&
              entry.reviewAction === "DELETE" &&
              entry.originObjectId
                ? [entry.originObjectId]
                : [],
            ),
          ),
        );
      }
      snapshot.annotationResultId = copied.annotationResultId;
      if (
        queriedGlobalVersion === globalVersion &&
        !globalDraft &&
        !pendingGlobal
      )
        snapshot.GLOBAL = copied.GLOBAL;
      snapshot.cachedFrameIds = [...frameCache.keys()];
    }
    // 维持请求顺序；读取混合命中与未命中的帧时返回同一响应形状。
    return structuredClone({
      itemId: Number(itemId),
      annotationResultId: snapshot.annotationResultId!,
      GLOBAL: snapshot.GLOBAL!,
      scope: { targetTypes: ["GLOBAL", "FRAME"], frameIds },
      FRAME: frameIds.map((frameId) => ({
        frameId,
        objects: frameCache.get(frameId)!.objects,
      })),
    });
  }

  /** 返回独立投影，防止宿主编辑渲染数据时污染业务缓存。 */
  function getFrame(frameId: number) {
    return structuredClone(frameCache.get(frameId));
  }

  /** 供面板或宿主读取当前业务上下文，不暴露内部可变引用。 */
  function getSnapshot(): ScenarioBusinessSnapshot {
    return structuredClone({
      ...snapshot,
      ...(globalDraft ? { GLOBAL: globalDraft.attributes } : {}),
      ...(revision
        ? {
            globalAttributesDirty: Boolean(globalDraft),
            pendingGlobalIdentity: Boolean(pendingGlobal),
          }
        : {}),
      ...(revision
        ? {
            revision,
            dirtyFrameIds: [...drafts.keys()],
            pendingIdentityFrameIds: [...pendingIdentity.keys()],
          }
        : {}),
    });
  }

  /** 校验全局集合的标签归属，避免重复记录在保存时相互覆盖。 */
  function globalAttributes(
    value: ScenarioIframeGlobalLabelAttribute[] | null | undefined,
  ) {
    requireContract(
      value === null || Array.isArray(value),
      "全局属性尚未加载或结构无效",
    );
    const entries = value ?? [];
    const labels = new Set<number>();
    for (const entry of entries) {
      requireContract(
        entry &&
          validId(entry.labelId) &&
          !labels.has(entry.labelId) &&
          typeof entry.name === "string",
        "全局属性标签无效或重复",
      );
      labels.add(entry.labelId);
    }
    return entries;
  }

  /** 修改已加载样本的单个全局属性；保留其他标签、属性及已有后端身份。 */
  function setGlobalLabelAttribute(
    labelId: number,
    attributeId: string,
    value: ScenarioIframeJson,
  ) {
    ensureAlive();
    requireContract(
      snapshot.itemId !== undefined && frameCache.size > 0,
      "全局属性需要先加载样本及帧结果",
    );
    const label = snapshot.labelConfig?.labels
      .filter((label) => label.labelType === "GLOBAL")
      .find((entry) => entry.labelId === labelId);
    requireContract(
      label &&
        label.attributes.some(
          (entry) => String(entry.attributeId) === attributeId,
        ),
      "全局标签或属性不存在",
    );
    const entries = structuredClone(
      globalAttributes(globalDraft?.attributes ?? snapshot.GLOBAL),
    );
    let record = entries.find((entry) => entry.labelId === labelId);
    if (!record) {
      record = { labelId, name: label.labelName, labelAttributes: {} };
      entries.push(record);
    }
    const attributes = record.labelAttributes ?? {};
    requireContract(
      typeof attributes === "object" && !Array.isArray(attributes),
      "全局标签属性不是字段集合",
    );
    if (
      Object.prototype.hasOwnProperty.call(attributes, attributeId) &&
      isEqual(attributes[attributeId], value)
    )
      return;
    record.labelAttributes = {
      ...attributes,
      [attributeId]: structuredClone(value),
    };
    revision += 1;
    globalVersion += 1;
    globalDraft = { revision, attributes: entries };
  }

  /** 获取当前有效对象，人工草稿替换已保存人工层，删除标记不参与计数或校验。 */
  function getEffectiveFrameObjects(frameId: number) {
    const frame = frameCache.get(frameId);
    requireContract(frame, "当前帧尚未查询");
    const draft = drafts.get(frameId)?.objects;
    return draft
      ? [
          ...frame.modelObjects.filter(
            (model) =>
              !draft.some((entry) => entry.originObjectId === model.id),
          ),
          ...draft.filter((entry) => entry.reviewAction !== "DELETE"),
        ]
      : frame.effectiveObjects;
  }

  /** 首次绘制按同标签对象数量冻结名称和属性；redo 沿用命令值，不重新计数。 */
  function prepareCreation(
    frameId: number,
    labelId: number,
    frontId: string,
    trackId: string | null = null,
  ) {
    ensureAlive();
    requireContract(frameCache.has(frameId), "当前帧尚未查询");
    const label = snapshot.labelConfig?.labels.find(
      (entry) => entry.labelId === labelId,
    );
    requireContract(label && frontId, "创建标签或前端身份无效");
    const properties: Record<string, ScenarioIframeJson> = {};
    for (const attr of label.attributes) {
      const config = attr.config;
      if (
        config &&
        typeof config === "object" &&
        !Array.isArray(config) &&
        config.defaultValue !== undefined
      )
        properties[String(attr.attributeId)] = structuredClone(
          config.defaultValue,
        );
    }
    const objects = getEffectiveFrameObjects(frameId);
    const names = new Set(objects.map((entry) => entry.name));
    let index = objects.filter((entry) => entry.labelId === labelId).length + 1;
    // 删除或手工重命名后数量可能对应已占用名称，向后寻找下一个可用序号。
    while (names.has(`${label.labelName}${index}`)) index += 1;
    return {
      frontId,
      name: `${label.labelName}${index}`,
      labelId,
      labelAttributes: properties,
      trackId,
      source: "HUMAN" as const,
      generationType: "MANUAL" as const,
      reviewAction: "ADD" as const,
      originObjectId: null,
    };
  }

  /** 接受命令完成后的完整帧，公共层统一推导人工覆盖与删除墓碑。 */
  function replaceFrame(
    frameId: number,
    objects: ScenarioBusinessObjectDraft[],
  ) {
    replaceFrames([{ frameId, objects }]);
  }

  /** 全批校验后再提交同一版本，避免多帧命令失败时留下部分人工草稿。 */
  function replaceFrames(
    frames: { frameId: number; objects: ScenarioBusinessObjectDraft[] }[],
  ) {
    ensureAlive();
    const frameIds = new Set<number>();
    const changes: {
      frameId: number;
      objects: ScenarioIframeAnnotationInput[];
      effectiveObjects: ScenarioBusinessObjectDraft[];
    }[] = [];
    for (const { frameId, objects } of frames) {
      requireContract(!frameIds.has(frameId), "批量编辑帧 ID 重复");
      frameIds.add(frameId);
      const baseline = frameCache.get(frameId);
      requireContract(baseline, "不能编辑尚未查询的帧");
      const next = buildHumanSnapshot(
        baseline.objects,
        objects,
        drafts.get(frameId)?.objects ?? committedDrafts.get(frameId),
        deletedOrigins.get(frameId),
      );
      // 重复事件与已提交内容不产生版本，但仍须校验批次内其他帧。
      if (isEqual(next, drafts.get(frameId)?.objects)) continue;
      if (!drafts.has(frameId) && isEqual(next, committedDrafts.get(frameId)))
        continue;
      changes.push({
        frameId,
        objects: next,
        effectiveObjects: structuredClone(objects),
      });
    }
    if (!changes.length) return;
    // 此前只有局部计算，所有帧校验通过后才一起写入并推进全局版本。
    revision += 1;
    for (const change of changes) {
      drafts.set(change.frameId, {
        revision,
        objects: change.objects,
        effectiveObjects: change.effectiveObjects,
      });
    }
  }

  /** 供宿主检查完整人工草稿，不返回内部引用。 */
  function getFrameDraft(frameId: number) {
    return structuredClone(drafts.get(frameId)?.objects);
  }

  /** 回读必须恢复每个非删除对象的真实身份，不以成功 HTTP 代替映射完成。 */
  async function refreshIdentities(
    frameIds: number[],
    epoch: number,
  ): Promise<ScenarioBusinessSaveResult["frames"]> {
    // 全局结果独立回读；只有实际写入帧时才查询 FRAME，避免绑定无关帧。
    const result = await api.queryAnnotations(
      snapshot.taskId!,
      snapshot.itemId!,
      {
        scope: frameIds.length
          ? { targetTypes: ["GLOBAL", "FRAME"], frameIds }
          : { targetTypes: ["GLOBAL"] },
      },
    );
    ensureAlive();
    requireContract(epoch === itemEpoch, "保存回读上下文已过期");
    requireContract(
      sameId(result.itemId, snapshot.itemId!) &&
        validId(result.annotationResultId) &&
        (!frameIds.length || Array.isArray(result.FRAME)) &&
        result.GLOBAL !== undefined,
      "保存回读结构无效",
    );
    const refreshed = frameIds.map((frameId) => {
      const matches = result.FRAME!.filter(
        (frame) => frame.frameId === frameId,
      );
      requireContract(
        matches.length === 1 && Array.isArray(matches[0]?.objects),
        "保存回读缺少请求帧",
      );
      const objects = matches[0]!.objects;
      validateObjects(objects);
      const pending = pendingIdentity.get(frameId)!;
      const idMappings = pending.objects.flatMap((input) => {
        // 删除已由写入成功确认；过滤后的查询不承诺返回墓碑，不再追踪其身份。
        if (input.reviewAction === "DELETE") return [];
        const matches = objects.filter(
          (entry) =>
            entry.source === "HUMAN" &&
            entry.reviewAction !== "DELETE" &&
            (input.id
              ? entry.id === input.id
              : objectFrontId(entry) === input.frontId),
        );
        requireContract(
          matches.length === 1,
          `对象 ${input.frontId ?? input.id} 保存后身份未同步`,
        );
        const found = matches[0]!;
        return input.frontId
          ? [{ frontId: input.frontId, objectId: found.id }]
          : [];
      });
      const deleted = new Set(deletedOrigins.get(frameId));
      for (const input of pending.objects)
        if (input.reviewAction === "DELETE") deleted.add(input.originObjectId);
      // 以回读的可见范围重新投影保存基线，避免已过滤墓碑造成重复脏状态。
      const committed = buildHumanSnapshot(
        objects,
        pending.effectiveObjects,
        pending.objects.map((entry) => {
          const mapping = idMappings.find(
            (item) => item.frontId === entry.frontId,
          );
          return mapping ? { ...entry, id: mapping.objectId } : entry;
        }),
        deleted,
      );
      const current = drafts.get(frameId);
      const nextObjects =
        current && current.revision !== pending.revision
          ? buildHumanSnapshot(
              objects,
              current.effectiveObjects,
              current.objects,
              deleted,
            )
          : undefined;
      return {
        frameId,
        objects,
        pending,
        idMappings,
        deleted,
        committed,
        nextObjects,
      };
    });
    // 全局是样本级 JSON，按标签核对保存值；不套用帧对象的固定主键约束。
    const globalPending = pendingGlobal;
    const receivedGlobals = globalPending
      ? globalAttributes(result.GLOBAL)
      : undefined;
    if (globalPending) {
      for (const entry of globalPending.attributes) {
        const found = receivedGlobals!.find(
          (row) => row.labelId === entry.labelId,
        );
        requireContract(
          found && isEqual(found.labelAttributes, entry.labelAttributes),
          "全局属性保存后内容未同步",
        );
      }
    }
    // 整批映射通过再替换基线；新编辑只补身份，不能被旧回读覆盖。
    for (const {
      frameId,
      objects,
      pending,
      deleted,
      committed,
      nextObjects,
    } of refreshed) {
      frameCache.set(frameId, projectFrame(structuredClone(objects)));
      deletedOrigins.set(frameId, deleted);
      committedDrafts.set(frameId, committed);
      const current = drafts.get(frameId);
      if (current?.revision === pending.revision) drafts.delete(frameId);
      else if (current && nextObjects) current.objects = nextObjects;
      pendingIdentity.delete(frameId);
    }
    snapshot.annotationResultId = result.annotationResultId;
    snapshot.GLOBAL = structuredClone(result.GLOBAL);
    globalVersion += 1;
    if (globalPending) {
      if (globalDraft?.revision === globalPending.revision)
        globalDraft = undefined;
      else if (globalDraft) {
        globalDraft.attributes = globalDraft.attributes.map((entry) => {
          const saved = receivedGlobals!.find(
            (row) => row.labelId === entry.labelId,
          );
          return saved ? { ...entry, id: saved.id } : entry;
        });
      }
      pendingGlobal = undefined;
    }
    return refreshed.map(({ frameId, idMappings }) => ({
      frameId,
      idMappings,
    }));
  }

  /** 所有入口共用此保存；成功但回读失败时，下次先恢复身份而不是重复新增。 */
  function save(frameIds?: number[]): Promise<ScenarioBusinessSaveResult> {
    ensureAlive();
    if (saving) return saving;
    saving = saveOnce(frameIds).finally(() => {
      saving = undefined;
    });
    return saving;
  }

  /** 只有恢复已保存删除时才查原人工 ID；普通删除不读取或保存墓碑身份。 */
  async function resolveRestoredIdentities(
    writes: (FrameDraft & { frameId: number })[],
    epoch: number,
  ) {
    const restores = writes.flatMap((write) => {
      const objects = write.objects.filter(
        (entry) =>
          entry.reviewAction === "MODIFY" &&
          !entry.id &&
          deletedOrigins.get(write.frameId)?.has(entry.originObjectId),
      );
      return objects.length ? [{ frameId: write.frameId, objects }] : [];
    });
    if (!restores.length) return;
    const result = await api.queryAnnotations(
      snapshot.taskId!,
      snapshot.itemId!,
      {
        scope: {
          targetTypes: ["FRAME"],
          frameIds: restores.map((entry) => entry.frameId),
        },
        clearDeletes: false,
      },
    );
    ensureAlive();
    requireContract(epoch === itemEpoch, "恢复查询上下文已过期");
    requireContract(
      result &&
        sameId(result.itemId, snapshot.itemId!) &&
        Array.isArray(result.FRAME),
      "恢复查询结构无效",
    );
    for (const restore of restores) {
      const frames = result.FRAME.filter(
        (entry) => entry.frameId === restore.frameId,
      );
      requireContract(
        frames.length === 1 && Array.isArray(frames[0]?.objects),
        "恢复查询缺少请求帧",
      );
      const objects = frames[0]!.objects;
      validateObjects(objects);
      for (const input of restore.objects) {
        const matches = objects.filter(
          (entry) =>
            entry.source === "HUMAN" &&
            entry.originObjectId === input.originObjectId,
        );
        requireContract(
          matches.length === 1,
          `恢复对象 ${input.frontId} 缺少唯一人工身份`,
        );
        // 只更新即将提交的隔离快照；后续编辑仍由原版本草稿保留。
        input.id = matches[0]!.id;
      }
    }
  }

  /** 固定当前版本快照，未修改或未加载帧不加入覆盖请求。 */
  async function saveOnce(
    frameIds?: number[],
  ): Promise<ScenarioBusinessSaveResult> {
    const epoch = itemEpoch;
    const requested = frameIds ?? [
      ...new Set([...drafts.keys(), ...pendingIdentity.keys()]),
    ];
    requireContract(
      new Set(requested).size === requested.length &&
        requested.every((id) => frameCache.has(id)),
      "保存帧尚未查询",
    );
    const mappings: ScenarioBusinessSaveResult["frames"] = [];
    const recovering = requested.filter((id) => pendingIdentity.has(id));
    if (recovering.length || pendingGlobal)
      mappings.push(...(await refreshIdentities(recovering, epoch)));
    const writes = requested.flatMap((frameId) => {
      const draft = drafts.get(frameId);
      return draft ? [{ frameId, ...structuredClone(draft) }] : [];
    });
    const globalWrite = globalDraft ? structuredClone(globalDraft) : undefined;
    if (writes.length || globalWrite) {
      requireContract(api.saveAnnotations, "当前 API 未提供保存能力");
      await resolveRestoredIdentities(writes, epoch);
      const success = await api.saveAnnotations(
        snapshot.taskId!,
        snapshot.itemId!,
        {
          // 只写本次修改的分区；无帧修改时省略 FRAME，不能用空数组代替。
          ...(writes.length
            ? {
                FRAME: writes.map(({ frameId, objects }) => ({
                  frameId,
                  objects,
                })),
              }
            : {}),
          ...(globalWrite
            ? {
                GLOBAL: globalWrite.attributes.map(
                  (entry): ScenarioIframeAnnotationInput => ({
                    ...(entry.id != null
                      ? { id: entry.id }
                      : { frontId: `global:${entry.labelId}` }),
                    name: entry.name,
                    labelId: entry.labelId,
                    labelAttributes: entry.labelAttributes,
                    // 独立人工全局属性始终为 ADD，与是否已有数据库 ID 无关。
                    reviewAction: "ADD",
                    originObjectId: null,
                    classAttributes: { modelObject: null, frontObject: null },
                  }),
                ),
              }
            : {}),
        },
      );
      ensureAlive();
      requireContract(epoch === itemEpoch, "保存上下文已过期");
      requireContract(success === true, "保存结果未确认成功");
      if (globalWrite) pendingGlobal = globalWrite;
      for (const write of writes)
        pendingIdentity.set(write.frameId, {
          revision: write.revision,
          objects: write.objects,
          effectiveObjects: write.effectiveObjects,
        });
      mappings.push(
        ...(await refreshIdentities(
          writes.map((entry) => entry.frameId),
          epoch,
        )),
      );
    }
    return {
      frames: mappings,
      dirtyFrameIds: [...drafts.keys()],
      ...(snapshot.labelConfig?.labels.filter(
        (label) => label.labelType === "GLOBAL",
      ).length
        ? { globalAttributesDirty: Boolean(globalDraft) }
        : {}),
    };
  }

  /** 公共校验读取全样本及未保存草稿，避免只校验当前可见对象。 */
  async function validate(): Promise<ScenarioBusinessValidationResult> {
    ensureAlive();
    requireContract(
      snapshot.taskId !== undefined &&
        snapshot.itemId !== undefined &&
        snapshot.frames,
      "当前样本尚未加载",
    );
    const epoch = itemEpoch;
    const ids = snapshot.frames.list.map((frame) => frame.frameId);
    if (ids.length) await queryFrames(snapshot.taskId, snapshot.itemId, ids);
    requireContract(epoch === itemEpoch, "校验上下文已过期");
    const errors: ScenarioBusinessValidationResult["errors"] = [];
    for (const frameId of ids) {
      const objects = getEffectiveFrameObjects(frameId);
      for (const object of objects) {
        const labelId = object.labelId ?? 0;
        const frontId =
          "source" in object &&
          typeof object.id === "number" &&
          object.source !== undefined
            ? String(object.id)
            : "frontId" in object
              ? (object.frontId ?? String(object.id ?? ""))
              : String(object.id ?? "");
        const objectId = typeof object.id === "number" ? object.id : null;
        const objectName = typeof object.name === "string" ? object.name : null;
        const trackId =
          typeof object.trackId === "string" ? object.trackId : null;
        const label = snapshot.labelConfig?.labels.find(
          (entry) => entry.labelId === labelId,
        );
        if (!label) {
          errors.push({
            frameId,
            frontId,
            objectId,
            objectName,
            trackId,
            labelId,
            message: "对象标签不存在",
          });
          continue;
        }
        errors.push(
          ...validateAttributes(
            label.attributes,
            object.labelAttributes ?? null,
          ).map((error) => ({
            frameId,
            frontId,
            objectId,
            objectName,
            trackId,
            labelId,
            ...error,
          })),
        );
      }
    }
    return { valid: errors.length === 0, errors };
  }

  /** 属性检验仅供提示；提交只检查会话完整性、保存结果和版本一致性。 */
  async function submit() {
    ensureAlive();
    requireContract(api.submitSample, "当前 API 未提供提交能力");
    requireContract(
      snapshot.taskId !== undefined &&
        snapshot.itemId !== undefined &&
        snapshot.frames,
      "当前样本尚未加载",
    );
    const epoch = itemEpoch;
    const submittedRevision = revision;
    const ids = snapshot.frames.list.map((frame) => frame.frameId);
    if (ids.length) await queryFrames(snapshot.taskId, snapshot.itemId, ids);
    requireContract(epoch === itemEpoch, "提交上下文已过期");
    const result = await save();
    requireContract(
      epoch === itemEpoch &&
        revision === submittedRevision &&
        !drafts.size &&
        !pendingIdentity.size &&
        !globalDraft &&
        !pendingGlobal,
      "仍有未保存编辑，不能提交",
    );
    await api.submitSample(snapshot.taskId!, snapshot.itemId!);
    return result;
  }

  /** 同步清理并使所有在途请求失效，不触碰注入 API 的其他使用者。 */
  function destroy() {
    destroyed = true;
    taskEpoch += 1;
    clearItem();
    taskRequest = undefined;
    snapshot = { cachedFrameIds: [] };
  }

  return {
    loadTask,
    loadItem,
    queryFrames,
    getFrame,
    getSnapshot,
    prepareCreation,
    replaceFrame,
    replaceFrames,
    setGlobalLabelAttribute,
    getFrameDraft,
    validate,
    save,
    submit,
    destroy,
  };
}

export interface ScenarioBusinessSaveResult {
  globalAttributesDirty?: boolean;
  frames: {
    frameId: number;
    idMappings: { frontId: string; objectId: number }[];
  }[];
  dirtyFrameIds: number[];
}

export type ScenarioBusinessSession = ReturnType<
  typeof createScenarioBusinessSession
>;
