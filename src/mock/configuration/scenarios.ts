import type {
  Scenario,
  ScenarioInput,
  ScenarioLabelModelMapping,
  ScenarioListQuery,
} from "@/api/scenario";
import {
  createScenarioDesignApi,
  deleteScenarioDesignApi,
  getScenarioDesignListApi,
  updateScenarioDesignApi,
} from "@/api/scenario-design";
import utils from "@/utils";
import { getAnnotationType } from "./development";
import { getLabel } from "./labels";
import { getModel, listModels } from "./models";
import { getPlan } from "./quality-plans";
import { getRule } from "./rules";
import { matches, pageOf, requireRecord } from "./collection";

const configuration = new Map<
  number,
  Omit<Scenario, "sceneId" | "sceneName" | "sceneDesc">
>();

/** 设计列表和关联选择共享场景 ID，既有样例可继续直达。 */
async function listAll(): Promise<Scenario[]> {
  const rows = await getScenarioDesignListApi();
  return rows.map((row) => {
    const input = configuration.get(row.id);
    const annotationType = getAnnotationType(
      input?.annotationTypeId ?? (row.id === 1 ? 2 : 1),
    );
    const plan = getPlan(input?.qualityPlanId ?? 1);
    return {
      sceneId: row.id,
      sceneName: row.name,
      sceneDesc: row.description,
      annotationTypeId: annotationType.annotationTypeId,
      annotationTypeName: annotationType.annotationTypeName,
      qualityPlanId: plan.id,
      qualityPlanName: plan.name,
      labelModelMappings: [],
      ruleMappings: [],
      ...utils.cloneDeep(input),
    };
  });
}

/** 分页查询包含既有关联数据的场景。 */
export async function listScenarios(query: ScenarioListQuery) {
  return pageOf(
    (await listAll()).filter((row) =>
      matches(query.keyword, row.sceneName, row.sceneDesc),
    ),
    query.pageNo,
    query.pageSize,
    10,
  );
}

/** 按业务 ID 查询场景。 */
export async function getScenario(id: string) {
  return requireRecord(
    await listAll(),
    (row) => row.sceneId === Number(id),
    "场景不存在",
  );
}

/** 为预标注下拉框提供所选标签已启用的模型。 */
export function listLabelModels(ids: number[]): ScenarioLabelModelMapping[] {
  const models = listModels({ pageSize: Number.MAX_SAFE_INTEGER }).list;
  return [...new Set(ids)].map((labelId) => {
    const label = getLabel(labelId);
    const model = models.find(
      (item) =>
        item.status === "ENABLED" &&
        item.labels.some((entry) => entry.platformLabelId === labelId),
    );
    return {
      id: null,
      sceneId: null,
      labelId,
      labelName: label.labelName,
      annotationType: model ? "PRE_ANNOTATION" : "MANUAL",
      modelId: model?.modelId ?? null,
      modelVersionId: model?.latestVersionId ?? null,
    };
  });
}

/** 主配置与设计场景共用名称和描述，扩展关联使用相同的场景编号。 */
export async function saveScenario(input: ScenarioInput, id?: string) {
  const annotationType = getAnnotationType(input.annotationTypeId);
  const plan = getPlan(input.qualityPlanId);
  const labelMappings = input.labelModels.map((entry) => {
    const label = getLabel(entry.labelId);
    if (entry.annotationType === "PRE_ANNOTATION") {
      const model =
        entry.modelId === null ? undefined : getModel(entry.modelId);
      if (!model?.labels.some((item) => item.platformLabelId === entry.labelId))
        throw new Error("该预标注模型未关联所选标签");
    }
    return { ...entry, labelName: label.labelName };
  });
  const ruleMappings = await Promise.all(
    input.ruleMappings.map(async (entry) => {
      const { data } = await getRule(entry.ruleId);
      return {
        ...entry,
        ruleName: data.ruleName,
        ruleDescription: data.ruleDescription ?? "",
      };
    }),
  );
  const fields = { name: input.sceneName, description: input.sceneDesc };
  const sceneId =
    id === undefined ? (await createScenarioDesignApi(fields)).id : Number(id);
  if (id !== undefined) await updateScenarioDesignApi(sceneId, fields);
  configuration.set(sceneId, {
    annotationTypeId: annotationType.annotationTypeId,
    annotationTypeName: annotationType.annotationTypeName,
    qualityPlanId: plan.id,
    qualityPlanName: plan.name,
    labelModelMappings: labelMappings.map((entry, index) => ({
      ...entry,
      id: index + 1,
      sceneId,
    })),
    ruleMappings: ruleMappings.map((entry, index) => ({
      ...entry,
      id: index + 1,
      sceneId,
    })),
  });
  return true;
}

/** 移除场景及关联配置。 */
export async function deleteScenario(id: string) {
  const { sceneId } = await getScenario(id);
  await deleteScenarioDesignApi(sceneId);
  configuration.delete(sceneId);
  return true;
}
