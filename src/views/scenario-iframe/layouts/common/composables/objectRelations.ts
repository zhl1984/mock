import type { ScenarioLabelPanelObject } from "../../../type";

type ItemId = string | number;

/** 去除重复对象和标注关联，第一次明确归属优先；不使用当前选择重建历史关系。 */
export function normalizeObjectRelations(objects: ScenarioLabelPanelObject[]) {
  const byId = new Map<ItemId, ScenarioLabelPanelObject>();
  const annotationIds = new Set<ItemId>();
  for (const object of objects) {
    let target = byId.get(object.id);
    // 重复对象保留首次字段，继续收集明确关联，避免去重时丢失不同标注。
    if (!target) {
      target = { ...object, annotations: [] };
      byId.set(object.id, target);
    }
    for (const id of object.annotations) {
      // 同一标注第一次明确归属优先，重复推送不能产生多个对象归属。
      if (annotationIds.has(id)) continue;
      annotationIds.add(id);
      target.annotations.push(id);
    }
  }
  return [...byId.values()];
}

interface AnnotationAssignment {
  objects: ScenarioLabelPanelObject[];
  annotationIds: ItemId[];
  labelId: number;
  objectId: ItemId | null;
  allowMultipleAnnotationsPerObject: boolean;
  createObject: (annotationId: ItemId) => ScenarioLabelPanelObject;
}

/** 仅处理明确的新增事件；全量同步和撤销恢复必须沿用宿主已有关系。 */
export function assignAnnotationsToObjects(options: AnnotationAssignment) {
  const objects = normalizeObjectRelations(options.objects);
  const knownIds = new Set(objects.flatMap((object) => object.annotations));
  const additions = options.annotationIds.filter((id) => {
    if (knownIds.has(id)) return false;
    knownIds.add(id);
    return true;
  });
  if (!additions.length)
    return { objects, objectId: options.objectId, annotationId: null };
  const active = objects.find(
    (object) =>
      object.id === options.objectId &&
      object.labelKey === options.labelId &&
      object.visible !== false,
  );
  // 多标注模式才允许续写当前对象；隐藏或跨标签选择不能接收新标注。
  if (options.allowMultipleAnnotationsPerObject && active) {
    active.annotations = [...active.annotations, ...additions];
    return { objects, objectId: active.id, annotationId: additions[0]! };
  }
  // 多标注无有效选择时本批归入一个新对象；单标注模式逐项创建。
  const groups = options.allowMultipleAnnotationsPerObject
    ? [additions]
    : additions.map((id) => [id]);
  const created = groups.map((ids) => ({
    ...options.createObject(ids[0]!),
    labelKey: options.labelId,
    annotations: ids,
  }));
  return {
    objects: [...objects, ...created],
    objectId: created[0]!.id,
    annotationId: additions[0]!,
  };
}
