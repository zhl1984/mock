import { defineAsyncComponent, type Component } from "vue";

import type { ScenarioPanelId } from "../type";

export type {
  ScenarioLabelFormItem,
  ScenarioObjectFormItem,
  ScenarioTemplateItemId,
} from "./types";

/** 面板 ID 到懒加载 Vue 组件的受控注册表。 */
export const SCENARIO_TEMPLATE_COMPONENTS = {
  label: defineAsyncComponent(() => import("./LabelForm.vue")),
  object: defineAsyncComponent(() => import("./ObjectForm.vue")),
  property: defineAsyncComponent(() => import("./PropertyForm.vue")),
  qc: defineAsyncComponent(() => import("./QcForm.vue")),
  "qc-history": defineAsyncComponent(() => import("./QcHistory.vue")),
} satisfies Record<ScenarioPanelId, Component>;

/** 根据面板 ID 获取模板组件，未知 ID 返回 undefined。 */
export function getScenarioTemplateComponent(
  panelId: string,
): Component | undefined {
  if (!(panelId in SCENARIO_TEMPLATE_COMPONENTS)) return undefined;
  return SCENARIO_TEMPLATE_COMPONENTS[panelId as ScenarioPanelId];
}
