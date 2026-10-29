import { defineAsyncComponent } from "vue";

import type { ScenarioLayoutCollection } from "../../type";

/** 医疗场景布局集合。 */
export const healthLayouts: ScenarioLayoutCollection = {
  "label-panel": {
    scenarioType: "health",
    layoutId: "label-panel",
    platformType: "label",
    component: defineAsyncComponent(() => import("./LabelPanel.vue")),
    messageEvents: {
      "label-ready": { type: "LABEL_PANEL_READY", target: "scenario" },
      "label-catalog": { type: "LABEL_CATALOG", target: "scenario" },
      "annotation-results": { type: "ANNOTATION_RESULTS", target: "scenario" },
      "annotation-activate": {
        type: "ANNOTATION_ACTIVATE",
        target: "scenario",
      },
      "annotation-attributes-change": {
        type: "ANNOTATION_ATTRIBUTES_CHANGE",
        target: "scenario",
      },
      "annotation-remove": { type: "ANNOTATION_REMOVE", target: "scenario" },
      "property-sync": { type: "PROPERTY_OBJECT_SYNC", target: "property" },
      "property-open": { type: "PROPERTY_PANEL_OPEN", target: "scenario" },
      "annotation-visibility": {
        type: "ANNOTATION_VISIBILITY",
        target: "scenario",
      },
      "annotations-save-request": {
        type: "ANNOTATIONS_SAVE_REQUEST",
        target: "scenario",
      },
      close: { type: "LABEL_PANEL_CLOSE", target: "scenario" },
      expand: { type: "LABEL_PANEL_EXPAND", target: "scenario" },
    },
  },
  "property-panel": {
    scenarioType: "health",
    layoutId: "property-panel",
    platformType: "property",
    component: defineAsyncComponent(() => import("./PropertyPanel.vue")),
    messageEvents: {
      "property-ready": { type: "PROPERTY_PANEL_READY", target: "label" },
      "property-resize": { type: "PROPERTY_PANEL_RESIZE", target: "scenario" },
      "property-change": { type: "PROPERTY_VALUES_CHANGE", target: "label" },
      "property-clear": { type: "PROPERTY_PANEL_CLEAR", target: "label" },
      close: { type: "PROPERTY_PANEL_CLOSE", target: "scenario" },
    },
  },
  qc: {
    scenarioType: "health",
    layoutId: "qc",
    platformType: "qc",
    component: defineAsyncComponent(() => import("../common/QualityPanel.vue")),
  },
  "qc-history": {
    scenarioType: "health",
    layoutId: "qc-history",
    platformType: "qc-history",
    component: defineAsyncComponent(() => import("../common/QcHistory.vue")),
  },
};
