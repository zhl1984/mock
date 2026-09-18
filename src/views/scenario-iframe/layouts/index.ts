import { healthLayouts } from "./health";
import { roadLayouts } from "./road";
import type { ScenarioLayoutRegistry } from "../type";

/** 全部场景布局注册表，结构为 { [scenarioType]: { [layoutId]: config } }。 */
export const SCENARIO_LAYOUTS: ScenarioLayoutRegistry = {
  road: roadLayouts,
  health: healthLayouts,
};

/** 根据场景类型和布局 ID 查找布局。 */
export function getScenarioLayout(scenarioType: string, layoutId: string) {
  return SCENARIO_LAYOUTS[scenarioType as keyof ScenarioLayoutRegistry]?.[
    layoutId
  ];
}
