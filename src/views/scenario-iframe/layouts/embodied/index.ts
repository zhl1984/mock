import { defineAsyncComponent } from "vue";
import type { ScenarioLayoutCollection } from "@/views/scenario-iframe/type";

/** 四个面板使用独立通信身份，片段与属性通过各自身份定向中继。 */
export const embodiedLayouts: ScenarioLayoutCollection = {
  "annotation-objects-panel": {
    scenarioType: "embodied",
    layoutId: "annotation-objects-panel",
    platformType: "annotations",
    component: defineAsyncComponent(
      () => import("./AnnotationObjectsPanel.vue"),
    ),
    messageEvents: {
      ready: { type: "PLATFORM_READY", target: "scenario" },
      state: { type: "PLATFORM_STATE_CHANGE", target: "scenario" },
      tool: { type: "PLATFORM_ANNOTATION_TOOL_CLICK", target: "scenario" },
      frameLocate: { type: "PLATFORM_FRAME_LOCATE", target: "scenario" },
      sync: { type: "PLATFORM_ANNOTATION_SYNC", target: "scenario" },
      remove: { type: "ANNOTATION_REMOVE", target: "scenario" },
    },
  },
  "action-segments-panel": {
    scenarioType: "embodied",
    layoutId: "action-segments-panel",
    platformType: "actions",
    component: defineAsyncComponent(() => import("./ActionSegmentsPanel.vue")),
    messageEvents: {
      ready: { type: "PLATFORM_READY", target: "scenario" },
      state: { type: "PLATFORM_STATE_CHANGE", target: "scenario" },
      sync: { type: "PLATFORM_PROPERTY_FORM_SYNC", target: "actionProperties" },
    },
  },
  "action-property-panel": {
    scenarioType: "embodied",
    layoutId: "action-property-panel",
    platformType: "actionProperties",
    component: defineAsyncComponent(() => import("./ActionPropertyPanel.vue")),
    messageEvents: {
      ready: { type: "PLATFORM_READY", target: "actions" },
      sync: { type: "PLATFORM_PROPERTY_FORM_SYNC", target: "actions" },
      remove: { type: "PLATFORM_PROPERTY_DELETE", target: "actions" },
    },
  },
  "global-label-panel": {
    scenarioType: "embodied",
    layoutId: "global-label-panel",
    platformType: "global",
    component: defineAsyncComponent(() => import("./GlobalLabelPanel.vue")),
    messageEvents: { ready: { type: "PLATFORM_READY", target: "scenario" } },
  },
};
