import { defineAsyncComponent } from "vue";

import type { ScenarioLayoutCollection } from "../../type.ts";

/** 独立 mock Demo 布局集合。 */
export const demoLayouts: ScenarioLayoutCollection = {
  "label-panel": {
    scenarioType: "demo",
    layoutId: "label-panel",
    platformType: "label",
    component: defineAsyncComponent(() => import("./LabelPanel.vue")),
    messageEvents: {
      "label-ready": { type: "LABEL_PANEL_READY", target: "scenario" },
      "quality-create": { type: "OPEN_QUALITY_CREATE", target: "scenario" },
      "annotation-activate": {
        type: "ANNOTATION_ACTIVATE",
        target: "scenario",
      },
      "annotation-remove": { type: "ANNOTATION_REMOVE", target: "scenario" },
      "annotation-visibility": {
        type: "ANNOTATION_VISIBILITY",
        target: "scenario",
      },
      "property-sync": { type: "PROPERTY_OBJECT_SYNC", target: "property" },
    },
  },
  "property-panel": {
    scenarioType: "demo",
    layoutId: "property-panel",
    platformType: "property",
    component: defineAsyncComponent(() => import("./PropertyPanel.vue")),
    messageEvents: {
      "property-ready": { type: "PROPERTY_PANEL_READY", target: "label" },
      "property-change": { type: "PROPERTY_VALUES_CHANGE", target: "label" },
    },
  },
  qc: {
    scenarioType: "demo",
    layoutId: "qc",
    platformType: "qc",
    component: defineAsyncComponent(() => import("./QcPanel.vue")),
    messageEvents: {
      "quality-ready": { type: "QUALITY_PANEL_READY", target: "scenario" },
    },
  },
  "qc-history": {
    scenarioType: "demo",
    layoutId: "qc-history",
    platformType: "qc-history",
    messageEvents: {
      "quality-ready": { type: "QUALITY_PANEL_READY", target: "scenario" },
      "annotation-activate": {
        type: "ANNOTATION_ACTIVATE",
        target: "scenario",
      },
      "quality-view": { type: "OPEN_QUALITY_VIEW", target: "scenario" },
    },
    component: defineAsyncComponent(() => import("./QcHistoryPanel.vue")),
  },
};
