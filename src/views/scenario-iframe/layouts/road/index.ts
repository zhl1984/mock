import { defineAsyncComponent } from "vue";

import type { ScenarioLayoutCollection } from "../../type";

/** 道路场景布局集合。 */
export const roadLayouts: ScenarioLayoutCollection = {
  "pc-property": {
    scenarioType: "road",
    layoutId: "pc-property",
    platformType: "property",
    component: defineAsyncComponent(() => import("./PropertyEntry.vue")),
    messageEvents: {
      "property-ready": { type: "PROPERTY_PANEL_READY", target: "scenario" },
      "property-change": { type: "PROPERTY_VALUES_CHANGE", target: "scenario" },
      "road-intent": { type: "ROAD_PANEL_INTENT", target: "scenario" },
    },
  },
  pc: {
    scenarioType: "road",
    layoutId: "pc",
    platformType: "label",
    component: defineAsyncComponent(() => import("./Pc.vue")),
    messageEvents: {
      "label-ready": { type: "LABEL_PANEL_READY", target: "scenario" },
      "road-intent": { type: "ROAD_PANEL_INTENT", target: "scenario" },
    },
  },
  qc: {
    scenarioType: "road",
    layoutId: "qc",
    platformType: "qc",
    component: defineAsyncComponent(() => import("../common/QualityPanel.vue")),
  },
  "qc-history": {
    scenarioType: "road",
    layoutId: "qc-history",
    platformType: "qc-history",
    component: defineAsyncComponent(() => import("../common/QcHistory.vue")),
  },
};
