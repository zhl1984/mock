import { SCENARIO_TEMPLATE_COMPONENTS } from "../templates";
import type { ScenarioLayoutCollection } from "../type";

/** 道路场景布局集合。 */
export const roadLayouts: ScenarioLayoutCollection = {
  "road-2d": {
    scenarioType: "road",
    layoutId: "road-2d",
    layout: [
      { id: "label", component: SCENARIO_TEMPLATE_COMPONENTS.label },
      { id: "object", component: SCENARIO_TEMPLATE_COMPONENTS.object },
      { id: "property", component: SCENARIO_TEMPLATE_COMPONENTS.property },
    ],
  },
};
