import { readAction, type ActionForm } from "./actionProperty";

/** 对象身份只属于列表；属性面板继续编辑当前激活项的无身份表单。 */
export interface ActionSegment extends ActionForm {
  id: number;
  name: string;
}
export interface ActionSegments {
  items: ActionSegment[];
  activeId: number | null;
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
  const ids = new Set<number>();
  for (const item of value.items) {
    const form = readAction(item);
    if (
      !form ||
      typeof item.id !== "number" ||
      !Number.isFinite(item.id) ||
      ids.has(item.id) ||
      typeof item.name !== "string"
    )
      return null;
    ids.add(item.id);
    items.push({ ...form, id: item.id, name: item.name });
  }
  const activeId = "activeId" in value ? (value.activeId ?? null) : null;
  if (activeId !== null && (typeof activeId !== "number" || !ids.has(activeId)))
    return null;
  return { items, activeId };
}

/** 属性替换只作用于激活项；标签改变时旧名称不再具有业务意义。 */
export function updateSegment(
  items: ActionSegment[],
  activeId: number | null,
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
