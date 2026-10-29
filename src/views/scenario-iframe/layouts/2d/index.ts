import type { ScenarioLayoutCollection } from "../../type";
import { TwoDLabelPanel } from "./LabelPanel";
import { TwoDPropertyPanel } from "./PropertyPanel";
import { TwoDQcHistory } from "./QcHistory";
import SampleCommentDialog from "../common/SampleCommentDialog.vue";

/** 独立 2D iframe 布局集合，不改变既有场景工作台注册。 */
export const twoDLayouts: ScenarioLayoutCollection = {
  "property-panel": {
    scenarioType: "2d",
    layoutId: "property-panel",
    platformType: "property",
    component: TwoDPropertyPanel,
    messageEvents: {
      "property-ready": { type: "PROPERTY_PANEL_READY", target: "label" },
      "property-change": { type: "PROPERTY_VALUES_CHANGE", target: "label" },
      "property-clear": { type: "PROPERTY_PANEL_CLEAR", target: "label" },
      close: { type: "PROPERTY_PANEL_CLOSE", target: "scenario" },
    },
  },
  "label-panel": {
    scenarioType: "2d",
    layoutId: "label-panel",
    platformType: "label",
    component: TwoDLabelPanel,
    messageEvents: {
      // 面板挂载完成后再请求场景补发快照，覆盖宿主在 iframe load 时发送的首次同步。
      "label-ready": { type: "LABEL_PANEL_READY", target: "scenario" },
      "annotation-activate": {
        type: "ANNOTATION_ACTIVATE",
        target: "scenario",
      },
      "annotation-attributes-change": {
        type: "ANNOTATION_ATTRIBUTES_CHANGE",
        target: "scenario",
      },
      "property-sync": { type: "PROPERTY_OBJECT_SYNC", target: "property" },
      "property-open": { type: "PROPERTY_PANEL_OPEN", target: "scenario" },
      "annotation-visibility": {
        type: "ANNOTATION_VISIBILITY",
        target: "scenario",
      },
      "annotation-remove": { type: "ANNOTATION_REMOVE", target: "scenario" },
      "annotations-save-request": {
        type: "ANNOTATIONS_SAVE_REQUEST",
        target: "scenario",
      },
      "quality-create": { type: "OPEN_QUALITY_CREATE", target: "scenario" },
      close: { type: "LABEL_PANEL_CLOSE", target: "scenario" },
      expand: { type: "LABEL_PANEL_EXPAND", target: "scenario" },
      "quality-open": { type: "QUALITY_PANEL_OPEN", target: "scenario" },
    },
  },
  qc: {
    scenarioType: "2d",
    layoutId: "qc",
    platformType: "qc",
    component: TwoDQcHistory,
    messageEvents: {
      "label-open": { type: "LABEL_PANEL_OPEN", target: "scenario" },
      "annotation-activate": {
        type: "ANNOTATION_ACTIVATE",
        target: "scenario",
      },
      // 样本批注弹窗由宿主实现，面板只请求宿主打开。
      "sample-comment": { type: "SAMPLE_COMMENT_OPEN", target: "scenario" },
      close: { type: "LABEL_PANEL_CLOSE", target: "scenario" },
    },
  },
  "qc-history": {
    scenarioType: "2d",
    layoutId: "qc-history",
    platformType: "qc-history",
    component: TwoDQcHistory,
    messageEvents: {
      "label-open": { type: "LABEL_PANEL_OPEN", target: "scenario" },
      "sample-comment": { type: "SAMPLE_COMMENT_OPEN", target: "scenario" },
      close: { type: "LABEL_PANEL_CLOSE", target: "scenario" },
    },
  },
  "sample-comment": {
    scenarioType: "2d",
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
