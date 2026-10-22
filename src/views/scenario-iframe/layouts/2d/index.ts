import { defineAsyncComponent } from "vue";

import type { ScenarioLayoutCollection } from "../../type";

/** 独立 2D iframe 布局集合，不改变既有场景工作台注册。 */
export const twoDLayouts: ScenarioLayoutCollection = {
  "property-panel": {
    scenarioType: "2d",
    layoutId: "property-panel",
    platformType: "property",
    component: defineAsyncComponent(
      () => import("./components/PropertyPanel.vue"),
    ),
  },
  "label-panel": {
    scenarioType: "2d",
    layoutId: "label-panel",
    platformType: "label",
    component: defineAsyncComponent(
      () => import("./components/LabelPanel.vue"),
    ),
  },
  qc: {
    scenarioType: "2d",
    layoutId: "qc",
    platformType: "qc",
    component: defineAsyncComponent(() => import("../common/qc.vue")),
  },
  "qc-history": {
    scenarioType: "2d",
    layoutId: "qc-history",
    platformType: "qc-history",
    component: defineAsyncComponent(() => import("../common/QcHistory.vue")),
  },
};
