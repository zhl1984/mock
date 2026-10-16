import { defineAsyncComponent } from "vue";

import type { ScenarioLayoutCollection } from "../../type.ts";

/** 医疗场景布局集合。 */
export const demoLayouts: ScenarioLayoutCollection = {
  "label-panel": {
    scenarioType: "health",
    layoutId: "label-panel",
    platformType: "label",
    component: defineAsyncComponent(() => import("./LabelPanel.vue")),
    messageEvents: {
      "annotation-activate": {
        type: "ANNOTATION_ACTIVATE",
        target: "scenario",
      },
      "state-change": { type: "PLATFORM_STATE_SYNC", target: "scenario" },
      "annotation-remove": { type: "ANNOTATION_REMOVE", target: "scenario" },
    },
  },
  qc: {
    scenarioType: "health",
    layoutId: "qc",
    platformType: "qc",
    component: defineAsyncComponent(() => import("../common/qc.vue")),
  },
  "qc-history": {
    scenarioType: "health",
    layoutId: "qc-history",
    platformType: "qc-history",
    component: defineAsyncComponent(() => import("../common/QcHistory.vue")),
  },
};
