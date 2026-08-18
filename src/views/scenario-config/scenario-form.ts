import type { Scenario, ScenarioInput } from "@/api/scenario";
import utils from "@/utils";

export type ScenarioModalMode = "create" | "view" | "edit" | "copy";
export const SCENARIO_LABELING_TYPE = "Lung CT annotation";

/** 创建新增或详情模式的场景草稿。 */
export function createScenarioDraft(source?: Scenario): ScenarioInput {
  if (source) return utils.cloneDeep(source);
  return {
    name: "",
    labelingType: SCENARIO_LABELING_TYPE,
    description: "",
    labelList: [],
    ruleList: [],
    qualityId: "",
    projectList: [],
  };
}
/** 创建复制模式草稿，并移除原场景的项目引用。 */
export function createCopyScenarioDraft(source: Scenario): ScenarioInput {
  return {
    ...createScenarioDraft(source),
    name: `${source.name} - 副本`,
    projectList: [],
  };
}
/** 返回场景草稿缺少的必填业务字段。 */
export function validateScenarioDraft(draft: ScenarioInput): string[] {
  const errors: string[] = [];
  if (!draft.name.trim()) errors.push("name");
  if (!draft.labelingType) errors.push("labelingType");
  if (!draft.labelList.length) errors.push("labels");
  if (!draft.qualityId) errors.push("qualityId");
  return errors;
}
