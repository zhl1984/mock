import { defineAsyncComponent } from "vue";

import type { ScenarioLayoutCollection } from "../../type";

/** 医疗场景布局集合。 */
export const healthLayouts: ScenarioLayoutCollection = {
  "label-panel": {
    scenarioType: "health",
    layoutId: "label-panel",
    platformType: "label",
    component: defineAsyncComponent(() => import("./label-panel.vue")),
    messageEvents: {
      "state-change": { type: "LABEL_PANEL_STATE_SYNC", target: "scenario" },
    },
  },
  qc: {
    scenarioType: "health",
    layoutId: "qc",
    platformType: "qc",
    component: defineAsyncComponent(() => import("./qc.vue")),
  },
  "qc-history": {
    scenarioType: "health",
    layoutId: "qc-history",
    platformType: "qc-history",
    component: defineAsyncComponent(() => import("./qc-history.vue")),
  },
};
