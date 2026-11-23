import type { ScenarioIframeLabel } from "@/views/scenario-iframe/api";
import utils from "@/utils";
import type { BaselineObject, ObjectRecord, StoredObject } from "./types";
import { RelationIndex } from "./relations";

/**
 * 由对象卡片组装接口对象，当前对象只有一条绘图。
 * 绘图 JSON 保持场景原样，面板只覆盖自己负责的表单字段。
 * 保存范围来自全样本初始化和实时对象，不受当前片段过滤影响。
 */
export function collectObjects(
  items: ObjectRecord[],
  baseline: BaselineObject[],
  initializedFrames: number[] = [],
  labels: ScenarioIframeLabel[] = [],
) {
  const frames = new Map<number, StoredObject[]>();
  initializedFrames.forEach((frameId) => frames.set(frameId, []));
  for (const entry of baseline) frames.set(entry.frameId, []);
  const live = new Set<string>();
  // 批量收集共用一次根解析，不为每个对象重复遍历全样本。
  const relations = new RelationIndex(items);
  for (const item of items) {
    const frameId = item.meta.frameId;
    if (typeof frameId !== "number" || !Number.isSafeInteger(frameId))
      throw new Error("missingFrame");
    const children = item.annotations;
    children.forEach((child) => live.add(child.id));
    const original = baseline.find((entry) => entry.key === item.key)?.original;
    const drawing = children[0]?.drawing;
    let classAttributes = utils.cloneDeep(drawing?.classAttributes ?? null);
    // Persist label color in drawing metadata, keeping geometry intact.
    const label = labels.find((entry) => entry.labelId === item.labelId);
    if (label) {
      const front = classAttributes?.frontObject;
      classAttributes = {
        ...classAttributes,
        frontObject: {
          ...(front && typeof front === "object" && !Array.isArray(front)
            ? front
            : {}),
          color: label.labelColor,
        },
      };
    }
    // 未编辑旧模型不因自动推断根生成覆盖；明确的关联方向随前端 JSON 保存。
    if (item.relationRootId !== undefined) {
      const front = classAttributes?.frontObject;
      const root = relations.rootKey(item.key);
      classAttributes = {
        ...classAttributes,
        frontObject: {
          ...(front && typeof front === "object" && !Array.isArray(front)
            ? front
            : {}),
          relationRootId: root === item.key ? null : root,
        },
      };
    }
    const object: StoredObject = {
      // 保存只组装接口入参，不把场景临时身份或接口只读审计字段带回去。
      name: item.name,
      labelId: item.labelId,
      trackId: item.trackId,
      labelAttributes: utils.cloneDeep(item.values),
      classAttributes,
    };
    if (!frames.has(frameId)) frames.set(frameId, []);
    // 不把 id/source 等传输细节当成修改；只比较实际保存的业务与绘图内容。
    // MODEL 无变更就不提交，避免仅打开面板也产生人工覆盖结果。
    const content = (value: StoredObject) => ({
      name: value.name ?? "",
      labelId: value.labelId,
      trackId: value.trackId ?? null,
      labelAttributes: value.labelAttributes ?? {},
      classAttributes: value.classAttributes,
    });
    if (
      original?.source === "MODEL" &&
      utils.isEqual(content(object), content(original))
    )
      continue;
    if (original?.source === "MODEL") {
      delete object.id;
      object.originObjectId = original.id;
      object.reviewAction = "MODIFY";
    } else if (original) {
      object.id = original.id;
      object.originObjectId = original.originObjectId ?? null;
      object.reviewAction = original.originObjectId != null ? "MODIFY" : "ADD";
    } else {
      // 新建场景条目即使带临时数字 ID 也不允许拿它更新数据库。
      delete object.id;
      object.originObjectId = null;
      object.reviewAction = "ADD";
    }
    if (object.id == null) object.frontId = `annotation-object:${item.key}`;
    frames.get(frameId)!.push(object);
  }
  for (const entry of baseline) {
    // 删除判断独立于可见列表，必须使用初始化基准与所有存活子标注比较。
    if (live.has(entry.key)) continue;
    const original = entry.original;
    // 人工删除通过省略表达；模型只能追加人工删除覆盖，不能删除模型记录。
    if (original.source === "MODEL")
      frames.get(entry.frameId)!.push({
        frontId: `annotation-delete:${entry.key}`,
        name: original.name,
        labelId: original.labelId,
        labelAttributes: original.labelAttributes,
        trackId: original.trackId ?? null,
        reviewAction: "DELETE",
        originObjectId: original.id,
        classAttributes: null,
      });
    else if (original.reviewAction === "DELETE")
      frames.get(entry.frameId)!.push(utils.cloneDeep(original));
  }
  return {
    FRAME: [...frames].map(([frameId, objects]) => ({
      frameId,
      objects: utils.cloneDeep(objects),
    })),
  };
}
