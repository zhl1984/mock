import { defineAsyncComponent } from "vue";

import type { ScenarioLayoutCollection } from "../../type";

/** 道路场景布局集合。 */
export const roadLayouts: ScenarioLayoutCollection = {
  pc: {
    scenarioType: "road",
    layoutId: "pc",
    platformType: "label",
    component: defineAsyncComponent(() => import("./Pc.vue")),
  },
  qc: {
    scenarioType: "road",
    layoutId: "qc",
    platformType: "qc",
    component: defineAsyncComponent(() => import("../common/qc.vue")),
  },
  "qc-history": {
    scenarioType: "road",
    layoutId: "qc-history",
    platformType: "qc-history",
    component: defineAsyncComponent(() => import("../common/QcHistory.vue")),
  },
};
