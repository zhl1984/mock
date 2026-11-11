import { defineAsyncComponent } from "vue";
import type { ScenarioLayoutCollection } from "@/views/scenario-iframe/type";

/** 具身智能布局分别使用 label 与 property 身份，片段列表由后续 object 面板承接。 */
export const embodiedLayouts: ScenarioLayoutCollection = {
  "action-segments-panel": {
    scenarioType: "embodied",
    layoutId: "action-segments-panel",
    platformType: "object",
    component: defineAsyncComponent(() => import("./ActionSegmentsPanel.vue")),
    messageEvents: {
      ready: { type: "PLATFORM_READY", target: "scenario" },
      state: { type: "PLATFORM_STATE_CHANGE", target: "scenario" },
      sync: { type: "PLATFORM_FORM_SYNC", target: "property" },
    },
  },
  "action-property-panel": {
    scenarioType: "embodied",
    layoutId: "action-property-panel",
    platformType: "property",
    component: defineAsyncComponent(() => import("./ActionPropertyPanel.vue")),
    messageEvents: {
      "current-time": {
        type: "CURRENT_TIME",
        target: "scenario",
        request: true,
      },
      ready: { type: "PLATFORM_READY", target: "object" },
      sync: { type: "PLATFORM_FORM_SYNC", target: "object" },
      remove: { type: "ACTION_REMOVE", target: "scenario" },
    },
  },
  "global-label-panel": {
    scenarioType: "embodied",
    layoutId: "global-label-panel",
    platformType: "label",
    component: defineAsyncComponent(() => import("./GlobalLabelPanel.vue")),
    messageEvents: { ready: { type: "PLATFORM_READY", target: "scenario" } },
  },
};
