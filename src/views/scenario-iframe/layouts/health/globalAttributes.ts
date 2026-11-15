import type {
  ScenarioIframeGlobalLabelAttribute,
  ScenarioIframeJson,
} from "@/api/scenario-iframe";

import type { ScenarioLabelPanelObject } from "../../type";

interface SavedGlobalLabel {
  form: Record<string, unknown>;
  id?: number;
}

/** 把查询结果里的样本级属性和结果 ID 写进挂载前的全局标签条目。 */
export function applyGlobalLabelAttributes(
  objects: ScenarioLabelPanelObject[],
  raw: ScenarioIframeJson | null | undefined,
): ScenarioLabelPanelObject[] {
  if (!Array.isArray(raw)) return objects;
  const savedByLabelId = new Map<number, SavedGlobalLabel>();
  for (const item of raw) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const labelId = item.labelId;
    const attributes = item.labelAttributes;
    // 缺标签或属性结构时跳过，避免用残缺记录覆盖已有条目。
    if (
      typeof labelId !== "number" ||
      !attributes ||
      typeof attributes !== "object" ||
      Array.isArray(attributes)
    ) {
      continue;
    }
    const id = item.id;
    savedByLabelId.set(labelId, {
      form: { ...attributes },
      // 只保留数字结果 ID；null 表示尚未保存，收集时省略 id。
      ...(typeof id === "number" ? { id } : {}),
    });
  }
  return objects.map((object) => {
    const matched = /^global-(\d+)$/.exec(String(object.id));
    if (!matched) return object;
    const saved = savedByLabelId.get(Number(matched[1]));
    if (!saved) return object;
    return {
      ...object,
      form: saved.form,
      ...(saved.id !== undefined ? { backendId: saved.id } : {}),
    };
  });
}

/** 把属性面板的增量写进全局标签草稿；普通画布对象不在这份草稿里。 */
export function applyGlobalAttributeChange(
  objects: ScenarioLabelPanelObject[],
  payload: unknown,
): ScenarioLabelPanelObject[] {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return objects;
  }
  const objectId = "objectId" in payload ? payload.objectId : undefined;
  const values = "values" in payload ? payload.values : undefined;
  if (objectId === undefined || objectId === null) return objects;
  if (!values || typeof values !== "object" || Array.isArray(values)) {
    return objects;
  }
  const changes = values as Record<string, unknown>;
  const target = objects.find((item) => item.id === objectId);
  // 画布对象的属性由宿主保存进帧，不能写进样本级全局标签。
  if (!target || target.businessLabelId === undefined) return objects;
  return objects.map((item) =>
    item.id === objectId
      ? { ...item, form: { ...item.form, ...changes } }
      : item,
  );
}

/** 按保存接口组装全局标签；已有结果带 id，新建条目省略 id。 */
export function toCollectedGlobalLabelAttributes(
  objects: ScenarioLabelPanelObject[],
): ScenarioIframeGlobalLabelAttribute[] {
  return objects.flatMap((item) => {
    if (item.businessLabelId === undefined) return [];
    return [
      {
        ...(item.backendId !== undefined ? { id: item.backendId } : {}),
        name: item.label,
        labelId: item.businessLabelId,
        labelAttributes: { ...item.form },
      },
    ];
  });
}
