import utils from "@/utils";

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
  qualityId: string;
  projectList: ScenarioProject[];
}
export type ScenarioInput = Omit<Scenario, "id">;

let mockScenarios: Scenario[] = [
  {
    id: 1,
    name: "Lung CT Validation",
    labelingType: "Lung CT annotation",
    description: "用于肺部 CT 标注与质量检查。",
    labelList: [{ id: 1, name: "结节", labelType: "manual" }],
    ruleList: [{ id: 1, enabled: true }],
    qualityId: "quality-plan-001",
    projectList: [],
  },
  {
    id: 2,
    name: "Referenced Lung CT Scenario",
    labelingType: "Lung CT annotation",
    description: "已被项目引用的肺部 CT 标注场景。",
    labelList: [{ id: 1, name: "结节", labelType: "manual" }],
    ruleList: [{ id: 1, enabled: true }],
    qualityId: "quality-plan-001",
    projectList: [{ id: 1, name: "肺部 CT 标注项目" }],
  },
];
let nextScenarioId = 3;

/** 校验并规范化场景提交数据。 */
function normalizeScenarioInput(input: ScenarioInput): ScenarioInput {
  const name = input.name.trim();
  if (!name) throw new Error("Scenario name is required");
  if (!input.labelList.length) throw new Error("Scenario labels are required");
  if (!input.qualityId) throw new Error("Scenario quality plan is required");
  return utils.cloneDeep({ ...input, name });
}

/** 获取全部场景的隔离副本。 */
export async function getScenarioListApi(): Promise<Scenario[]> {
  return utils.cloneDeep(mockScenarios);
}
/** 获取指定场景详情。 */
export async function getScenarioDetailApi(id: number): Promise<Scenario> {
  const scenario = mockScenarios.find((item) => item.id === id);
  if (!scenario) throw new Error(`Scenario not found: ${id}`);
  return utils.cloneDeep(scenario);
}
/** 创建场景并生成新的数字 ID。 */
export async function createScenarioApi(
  input: ScenarioInput,
): Promise<Scenario> {
  const scenario = { id: nextScenarioId++, ...normalizeScenarioInput(input) };
  mockScenarios = [scenario, ...mockScenarios];
  return utils.cloneDeep(scenario);
}
/** 更新指定场景并保留原 ID。 */
export async function updateScenarioApi(
  id: number,
  input: ScenarioInput,
): Promise<Scenario> {
  const currentScenario = mockScenarios.find((item) => item.id === id);
  if (!currentScenario) throw new Error(`Scenario not found: ${id}`);
  if (currentScenario.projectList.length > 0)
    throw new Error(`Scenario is referenced: ${id}`);
  const scenario = { id, ...normalizeScenarioInput(input) };
  mockScenarios = mockScenarios.map((item) =>
    item.id === id ? scenario : item,
  );
  return utils.cloneDeep(scenario);
}

/** 删除未被项目引用的场景。 */
export async function deleteScenarioApi(id: number): Promise<void> {
  const scenario = mockScenarios.find((item) => item.id === id);
  if (!scenario) throw new Error(`Scenario not found: ${id}`);
  if (scenario.projectList.length > 0)
    throw new Error(`Scenario is referenced: ${id}`);
  mockScenarios = mockScenarios.filter((item) => item.id !== id);
}
