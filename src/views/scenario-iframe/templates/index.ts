import { defineAsyncComponent, type Component } from "vue";

import type { ScenarioPanelId } from "../type";

/** 面板 ID 到懒加载 Vue 组件的受控注册表。 */
export const SCENARIO_TEMPLATE_COMPONENTS = {
  label: defineAsyncComponent(() => import("./label-form.vue")),
  object: defineAsyncComponent(() => import("./object-form.vue")),
  property: defineAsyncComponent(() => import("./property-form.vue")),
  qc: defineAsyncComponent(() => import("./qc-form.vue")),
  "qc-history": defineAsyncComponent(() => import("./qc-history.vue")),
} satisfies Record<ScenarioPanelId, Component>;

/** 根据面板 ID 获取模板组件，未知 ID 返回 undefined。 */
export function getScenarioTemplateComponent(
  panelId: string,
): Component | undefined {
  if (!(panelId in SCENARIO_TEMPLATE_COMPONENTS)) return undefined;
  return SCENARIO_TEMPLATE_COMPONENTS[panelId as ScenarioPanelId];
}
