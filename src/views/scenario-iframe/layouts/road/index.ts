import { defineAsyncComponent } from "vue";

import type { ScenarioLayoutCollection } from "../../type";

/** 道路场景布局集合。 */
export const roadLayouts: ScenarioLayoutCollection = {
  "road-2d": {
    scenarioType: "road",
    layoutId: "road-2d",
    platformType: "label",
    component: defineAsyncComponent(() => import("./road-2d.vue")),
  },
};
