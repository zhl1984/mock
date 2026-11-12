import { readAction, type ActionForm } from "./actionProperty";

/** 对象身份只属于列表；属性面板继续编辑当前激活项的无身份表单。 */
export interface ActionSegment extends ActionForm {
  id: number | string | null;
  name: string;
}
export interface ActionSegments {
  items: ActionSegment[];
  activeId: number | string | null;
}

/** 场景只传概要；按稳定 ID 合并，排序和拖动不丢失平台属性。 */
export function mergeSegmentState(
  value: unknown,
  previous: ActionSegment[],
): ActionSegments | null {
  if (
    !value ||
    typeof value !== "object" ||
    !("segmentList" in value) ||
    !Array.isArray(value.segmentList) ||
    !("segmentId" in value)
  )
    return null;
  const items = value.segmentList.map((entry: unknown) => {
    if (!entry || typeof entry !== "object") return null;
    // 身份尚未分配的草稿不匹配旧条目，也不阻断整批同步。
    const id = "id" in entry ? entry.id : null;
    const old =
      id == null ? undefined : previous.find((item) => item.id === id);
    const form = readAction({
      labelName:
        old && "labelId" in entry && old.labelId === entry.labelId
          ? old.labelName
          : "",
      ...entry,
      values:
        old && "labelId" in entry && old.labelId === entry.labelId
          ? old.values
          : {},
    });
    return form ? { ...form, id, name: old?.name ?? "" } : null;
  });
  return readSegments({ items, activeId: value.segmentId });
}

/** 全量同步必须整体有效，拒绝重复 ID 或悬空激活项，避免部分替换丢失草稿。 */
export function readSegments(value: unknown): ActionSegments | null {
  if (
    !value ||
    typeof value !== "object" ||
    !("items" in value) ||
    !Array.isArray(value.items)
  )
    return null;
  const items: ActionSegment[] = [];

  for (const item of value.items) {
    const form = readAction(item);
    if (!form) return null;

    items.push({
      ...form,
      id: item.id ?? null,
      name: typeof item.name === "string" ? item.name : form.labelName,
    });
  }
  // unknown 消息字段先收窄为身份类型；不执行片段完整性或业务校验。
  const rawActiveId = "activeId" in value ? value.activeId : null;
  const activeId =
    typeof rawActiveId === "string" || typeof rawActiveId === "number"
      ? rawActiveId
      : null;
  return { items, activeId };
}

/** 属性替换只作用于激活项；标签改变时旧名称不再具有业务意义。 */
export function updateSegment(
  items: ActionSegment[],
  activeId: number | string | null,
  form: ActionForm,
): ActionSegment[] {
  if (activeId === null) return items;
  return items.map((item) =>
    item.id === activeId
      ? {
          ...item,
          ...form,
          name: item.labelId === form.labelId ? item.name : "",
        }
      : item,
  );
}
