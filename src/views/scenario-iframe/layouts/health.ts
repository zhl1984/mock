import { SCENARIO_TEMPLATE_COMPONENTS } from "../templates";
import type { ScenarioLayoutCollection } from "../type";

/** 医疗场景布局集合。 */
export const healthLayouts: ScenarioLayoutCollection = {
  "label-panel": {
    scenarioType: "health",
    layoutId: "label-panel",
    className: "flex-column",
    layout: [
      {
        id: "label",
        component: SCENARIO_TEMPLATE_COMPONENTS.label,
        slots: [
          {
            name: "default",
            component: SCENARIO_TEMPLATE_COMPONENTS.object,
          },
        ],
      },
      {
        id: "property",
        className: "flex-1",
        component: SCENARIO_TEMPLATE_COMPONENTS.property,
      },
    ],
  },
  qc: {
    scenarioType: "health",
    layoutId: "qc",
    layout: [{ id: "qc", component: SCENARIO_TEMPLATE_COMPONENTS.qc }],
  },
  "qc-history": {
    scenarioType: "health",
    layoutId: "qc-history",
    layout: [
      {
        id: "qc-history",
        component: SCENARIO_TEMPLATE_COMPONENTS["qc-history"],
      },
    ],
  },
};
