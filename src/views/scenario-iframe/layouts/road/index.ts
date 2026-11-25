import { defineAsyncComponent } from "vue";

import type { ScenarioLayoutCollection } from "../../type";

/** 道路场景布局集合。 */
export const roadLayouts: ScenarioLayoutCollection = {
  "pc-qc": {
    scenarioType: "road",
    layoutId: "pc-qc",
    platformType: "qc",
    component: defineAsyncComponent(() => import("./QualityEntry.vue")),
    messageEvents: {
      "quality-ready": { type: "QUALITY_PANEL_READY", target: "scenario" },
      "quality-close": { type: "QUALITY_CLOSE", target: "scenario" },
      "quality-saved": { type: "QUALITY_SAVED", target: "scenario" },
      "quality-validate": { type: "QUALITY_VALIDATE", target: "scenario" },
      "quality-locate": { type: "QUALITY_LOCATE", target: "scenario" },
    },
  },
  "pc-qc-history": {
    scenarioType: "road",
    layoutId: "pc-qc-history",
    platformType: "qc-history",
    component: defineAsyncComponent(() => import("./QualityEntry.vue")),
    messageEvents: {
      "quality-ready": { type: "QUALITY_PANEL_READY", target: "scenario" },
      "quality-open-sample": {
        type: "QUALITY_OPEN_SAMPLE",
        target: "scenario",
      },
      "quality-saved": { type: "QUALITY_SAVED", target: "scenario" },
      "quality-validate": { type: "QUALITY_VALIDATE", target: "scenario" },
      "quality-close": { type: "QUALITY_CLOSE", target: "scenario" },
      "quality-locate": { type: "QUALITY_LOCATE", target: "scenario" },
    },
  },
  "pc-property": {
    scenarioType: "road",
    layoutId: "pc-property",
    platformType: "property",
    component: defineAsyncComponent(() => import("./PropertyEntry.vue")),
    messageEvents: {
      "property-ready": { type: "PROPERTY_PANEL_READY", target: "scenario" },
      "quality-saved": { type: "QUALITY_SAVED", target: "scenario" },
      "quality-validate": { type: "QUALITY_VALIDATE", target: "scenario" },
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
      close: { type: "LABEL_PANEL_CLOSE", target: "scenario" },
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
