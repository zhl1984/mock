import { healthLayouts } from "./health/index.ts";
import { roadLayouts } from "./road/index.ts";
import { demoLayouts } from "./demo/index.ts";
import { twoDLayouts } from "./2d/index.ts";
import { embodiedLayouts } from "./embodied/index";
import type { ScenarioLayoutRegistry } from "../type";

/** 全部场景布局注册表，结构为 { [scenarioType]: { [layoutId]: config } }。 */
export const SCENARIO_LAYOUTS: ScenarioLayoutRegistry = {
  "2d": twoDLayouts,
  demo: demoLayouts,
  road: roadLayouts,
  health: healthLayouts,
  embodied: embodiedLayouts,
};

/** 根据场景类型和布局 ID 查找布局。 */
export function getScenarioLayout(scenarioType: string, layoutId: string) {
  return SCENARIO_LAYOUTS[scenarioType as keyof ScenarioLayoutRegistry]?.[
    layoutId
  ];
}
