import { defineAsyncComponent } from "vue";
import type { ScenarioLayoutCollection } from "@/views/scenario-iframe/type";

/** 具身智能首期只注册全局标签配置面板，复用标签通信端点。 */
export const embodiedLayouts: ScenarioLayoutCollection = {
  "global-label-panel": {
    scenarioType: "embodied",
    layoutId: "global-label-panel",
    platformType: "label",
    component: defineAsyncComponent(() => import("./GlobalLabelPanel.vue")),
  },
};
