import { defineAsyncComponent } from "vue";
import type { ScenarioLayoutCollection } from "@/views/scenario-iframe/type";

/** 具身智能布局分别使用 label 与 property 身份，片段列表由后续 object 面板承接。 */
export const embodiedLayouts: ScenarioLayoutCollection = {
  "annotation-objects-panel": {
    scenarioType: "embodied",
    layoutId: "annotation-objects-panel",
    platformType: "label",
    component: defineAsyncComponent(
      () => import("./AnnotationObjectsPanel.vue"),
    ),
    messageEvents: {
      ready: { type: "PLATFORM_READY", target: "scenario" },
      state: { type: "PLATFORM_STATE_CHANGE", target: "scenario" },
      tool: { type: "PLATFORM_ANNOTATION_TOOL_CLICK", target: "scenario" },
      sync: { type: "PLATFORM_ANNOTATION_SYNC", target: "scenario" },
      remove: { type: "ANNOTATION_REMOVE", target: "scenario" },
    },
  },
  "action-segments-panel": {
    scenarioType: "embodied",
    layoutId: "action-segments-panel",
    platformType: "object",
    component: defineAsyncComponent(() => import("./ActionSegmentsPanel.vue")),
    messageEvents: {
      ready: { type: "PLATFORM_READY", target: "scenario" },
      state: { type: "PLATFORM_STATE_CHANGE", target: "scenario" },
      sync: { type: "PLATFORM_PROPERTY_FORM_SYNC", target: "property" },
    },
  },
  "action-property-panel": {
    scenarioType: "embodied",
    layoutId: "action-property-panel",
    platformType: "property",
    component: defineAsyncComponent(() => import("./ActionPropertyPanel.vue")),
    messageEvents: {
      ready: { type: "PLATFORM_READY", target: "object" },
      sync: { type: "PLATFORM_PROPERTY_FORM_SYNC", target: "object" },
      remove: { type: "PLATFORM_PROPERTY_DELETE", target: "object" },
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
