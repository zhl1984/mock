export type ScenarioLabelType = "pre-annotation" | "manual";

export interface ScenarioLabel {
  id: number;
  name: string;
  labelType: ScenarioLabelType;
}

export interface ScenarioRule {
  id: number;
  enabled: boolean;
}

export interface ScenarioProject {
  id: number;
  name: string;
}

export interface Scenario {
  id: number;
  name: string;
  labelingType: string;
  description: string;
  labelList: ScenarioLabel[];
  ruleList: ScenarioRule[];
  qualityId: number;
  projectList: ScenarioProject[];
}

/** Fetches the global scenario list; backend integration will be added when its contract is available. */
export async function getScenarioListApi(): Promise<Scenario[]> {
  return [];
}
