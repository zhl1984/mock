import CommonHeader from "@/views/scenario-iframe/test/components/CommonHeader.vue";
import EmbodiedViewer from "./EmbodiedViewer.vue";
import type { WorkbenchConfig } from "@/views/scenario-iframe/test/types";
import { createEmbodiedConnection, createEmbodiedFrame } from "./workbench";

/** 默认展示全部正式面板；任意节点可改为按钮创建以演练按需接入。 */
export const embodiedWorkbench: WorkbenchConfig = {
  scenarioType: "embodied",
  createFrame: createEmbodiedFrame,
  /** 所有 SDK 回调在 scenario.js 接线，基座仅转交场景回显。 */
  createClient: createEmbodiedConnection,
  header: { component: CommonHeader },
  viewer: { component: EmbodiedViewer, minWidth: 360 },
  panels: {
    width: 1000,
    items: [
      {
        id: "global",
        layoutId: "global-label-panel",
        platformType: "global",
        width: 300,
        createBy: "init",
      },
      {
        id: "actions",
        layoutId: "action-segments-panel",
        platformType: "actions",
        width: 300,
        createBy: "init",
      },
      {
        id: "property",
        layoutId: "action-property-panel",
        platformType: "actionProperties",
        width: 328,
        createBy: "init",
      },
      {
        id: "objects",
        layoutId: "annotation-objects-panel",
        platformType: "annotations",
        width: 320,
        createBy: "init",
      },
    ],
  },
  requiredFor: {
    "annotation-draft": ["objects", "actions", "global"],
    "annotation-submit": ["objects", "actions", "global"],
  },
};
