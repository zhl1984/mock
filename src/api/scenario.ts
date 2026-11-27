import * as mock from "@/mock/configuration/scenarios";

/** 统一业务响应包装，业务成功由 code=0 判定。 */
export interface ScenarioApiResponse<T> {
  code: string;
  message: string;
  data: T;
}
export type ScenarioAnnotationType = "MANUAL" | "PRE_ANNOTATION";
export type ScenarioRuleStatus = "ENABLED" | "DISABLED";
export interface ScenarioLabelModelInput {
  labelId: number;
  annotationType: ScenarioAnnotationType;
  modelId: number | null;
  modelVersionId: number | null;
}
export interface ScenarioRuleMappingInput {
  ruleId: number;
  status: ScenarioRuleStatus;
}
export interface ScenarioLabelModelMapping extends ScenarioLabelModelInput {
  id: number | null;
  sceneId: number | null;
  labelName: string;
}
export interface ScenarioRuleMapping {
  id: number;
  sceneId: number;
  ruleId: number;
  ruleName: string;
  status: ScenarioRuleStatus;
  ruleDescription: string;
}
export interface Scenario {
  sceneId: number;
  sceneName: string;
  sceneDesc: string;
  annotationTypeId: number;
  qualityPlanId: number;
  annotationTypeName: string;
  qualityPlanName: string;
  labelModelMappings: ScenarioLabelModelMapping[];
  ruleMappings: ScenarioRuleMapping[] | null;
}
export interface ScenarioInput {
  sceneName: string;
  sceneDesc: string;
  annotationTypeId: number;
  qualityPlanId: number;
  labelModels: ScenarioLabelModelInput[];
  ruleMappings: ScenarioRuleMappingInput[];
}
export interface ScenarioListQuery {
  keyword?: string;
  pageNo?: string;
  pageSize?: string;
}
export interface ScenarioPage {
  pageNo: number;
  pageSize: number;
  total: number;
  list: Scenario[];
}

/** 分页查询本地场景。 */
export async function getScenarioListApi(
  query: ScenarioListQuery = {},
): Promise<ScenarioPage> {
  return mock.listScenarios(query);
}
/** 查询指定场景及关联配置。 */
export async function getScenarioDetailApi(id: string): Promise<Scenario> {
  return mock.getScenario(id);
}
/** 新建场景。 */
export async function createScenarioApi(
  input: ScenarioInput,
): Promise<boolean> {
  return mock.saveScenario(input);
}
/** 更新指定场景。 */
export async function updateScenarioApi(
  id: string,
  input: ScenarioInput,
): Promise<boolean> {
  return mock.saveScenario(input, id);
}
/** 删除指定场景。 */
export async function deleteScenarioApi(id: string): Promise<boolean> {
  return mock.deleteScenario(id);
}
/** 根据标签查询可用于预标注的模型。 */
export async function getScenarioLabelModelsApi(
  ids: number[],
): Promise<ScenarioLabelModelMapping[]> {
  return mock.listLabelModels(ids);
}
