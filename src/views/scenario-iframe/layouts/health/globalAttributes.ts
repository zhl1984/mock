import type { ScenarioIframeJson } from "@/api/scenario-iframe";

import type { ScenarioLabelPanelObject } from "../../type";

/** 把查询结果里的样本级属性写进挂载前的全局标签条目。 */
export function applyGlobalLabelAttributes(
  objects: ScenarioLabelPanelObject[],
  raw: ScenarioIframeJson | null | undefined,
): ScenarioLabelPanelObject[] {
  if (!Array.isArray(raw)) return objects;
  const forms = new Map<number, Record<string, unknown>>();
  for (const item of raw) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const labelId = item.labelId;
    const attributes = item.labelAttributes;
    if (
      typeof labelId !== "number" ||
      !attributes ||
      typeof attributes !== "object" ||
      Array.isArray(attributes)
    ) {
      continue;
    }
    forms.set(labelId, { ...attributes });
  }
  return objects.map((object) => {
    const matched = /^global-(\d+)$/.exec(String(object.id));
    if (!matched) return object;
    const form = forms.get(Number(matched[1]));
    return form ? { ...object, form } : object;
  });
}
