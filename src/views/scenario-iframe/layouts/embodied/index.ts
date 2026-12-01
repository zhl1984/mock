import { defineAsyncComponent } from "vue";
import type { ScenarioLayoutCollection } from "@/views/scenario-iframe/type";
import EmbodiedQcHistory from "./QcHistory.vue";
import SampleCommentDialog from "../common/SampleCommentDialog.vue";

/** 标注和审核布局各自使用独立通信身份。 */
export const embodiedLayouts: ScenarioLayoutCollection = {
  qc: {
    scenarioType: "embodied",
    layoutId: "qc",
    platformType: "qc",
    component: EmbodiedQcHistory,
    messageEvents: {
      "annotation-activate": {
        type: "ANNOTATION_ACTIVATE",
        target: "scenario",
      },
      "sample-comment": { type: "SAMPLE_COMMENT_OPEN", target: "scenario" },
      "issue-removed": { type: "QUALITY_ISSUE_REMOVED", target: "scenario" },
      "targets-request": {
        type: "QUALITY_TARGETS_REQUEST",
        target: "scenario",
      },
      close: { type: "LABEL_PANEL_CLOSE", target: "scenario" },
    },
  },
  "qc-history": {
    scenarioType: "embodied",
    layoutId: "qc-history",
    platformType: "qc-history",
    component: EmbodiedQcHistory,
    messageEvents: {
      "sample-comment": { type: "SAMPLE_COMMENT_OPEN", target: "scenario" },
      "targets-request": {
        type: "QUALITY_TARGETS_REQUEST",
        target: "scenario",
      },
      close: { type: "LABEL_PANEL_CLOSE", target: "scenario" },
    },
  },
  "sample-comment": {
    scenarioType: "embodied",
    layoutId: "sample-comment",
    platformType: "modal",
    component: SampleCommentDialog,
    messageEvents: {
      ready: { type: "MODAL_READY", target: "scenario" },
      close: { type: "SAMPLE_COMMENT_CLOSE", target: "scenario" },
      saved: { type: "SAMPLE_COMMENT_SAVED", target: "scenario" },
    },
  },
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
