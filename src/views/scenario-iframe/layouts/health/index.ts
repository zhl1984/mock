import { defineAsyncComponent } from "vue";

import type { ScenarioLayoutCollection } from "../../type";
import SampleCommentDialog from "../common/SampleCommentDialog.vue";
import HealthQcHistory from "./QcHistory.vue";

/** 质检历史只通知宿主定位、打开样本批注或关闭右栏。面板切换由宿主工具栏完成。 */
const qualityHistoryEvents = {
  "annotation-activate": {
    type: "ANNOTATION_ACTIVATE",
    target: "scenario",
  },
  "sample-comment": { type: "SAMPLE_COMMENT_OPEN", target: "scenario" },
  "issue-removed": { type: "QUALITY_ISSUE_REMOVED", target: "scenario" },
  "targets-request": { type: "QUALITY_TARGETS_REQUEST", target: "scenario" },
  close: { type: "LABEL_PANEL_CLOSE", target: "scenario" },
} as const;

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
      "quality-saved": { type: "QUALITY_COMMENT_SAVED", target: "scenario" },
      close: { type: "PROPERTY_PANEL_CLOSE", target: "scenario" },
    },
  },
  qc: {
    scenarioType: "health",
    layoutId: "qc",
    platformType: "qc",
    component: HealthQcHistory,
    messageEvents: qualityHistoryEvents,
  },
  "qc-history": {
    scenarioType: "health",
    layoutId: "qc-history",
    platformType: "qc-history",
    component: HealthQcHistory,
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
    scenarioType: "health",
    layoutId: "sample-comment",
    platformType: "modal",
    component: SampleCommentDialog,
    messageEvents: {
      ready: { type: "MODAL_READY", target: "scenario" },
      close: { type: "SAMPLE_COMMENT_CLOSE", target: "scenario" },
      saved: { type: "SAMPLE_COMMENT_SAVED", target: "scenario" },
    },
  },
};
