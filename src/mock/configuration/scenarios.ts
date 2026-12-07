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
import { getAnnotationType } from "./development";
import { getLabel } from "./labels";
import { getModel, listModels } from "./models";
import { getPlan } from "./quality-plans";
import { getRule } from "./rules";
import { matches, pageOf, requireRecord } from "./collection";

/** 设计列表和关联选择共享场景 ID，既有样例可继续直达。 */
async function listAll(): Promise<Scenario[]> {
  const rows = await getScenarioDesignListApi();
  return Promise.all(
    rows.map(async (row) => {
      const fields = {
        sceneId: row.id,
        sceneName: row.name,
        sceneDesc: row.description,
      };
      if (row.configuration) return { ...fields, ...row.configuration };
      const annotationType = await getAnnotationType(row.id === 1 ? 2 : 1);
      const plan = await getPlan(1);
      return {
        ...fields,
        annotationTypeId: annotationType.annotationTypeId,
        annotationTypeName: annotationType.annotationTypeName,
        qualityPlanId: plan.id,
        qualityPlanName: plan.name,
        labelModelMappings: [],
        ruleMappings: [],
      };
    }),
  );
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
export async function listLabelModels(
  ids: number[],
): Promise<ScenarioLabelModelMapping[]> {
  const models = (await listModels({ pageSize: Number.MAX_SAFE_INTEGER })).list;
  return Promise.all(
    [...new Set(ids)].map(async (labelId) => {
      const label = await getLabel(labelId);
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
    }),
  );
}

/** 主配置与设计场景共用名称和描述，扩展关联使用相同的场景编号。 */
export async function saveScenario(input: ScenarioInput, id?: string) {
  const annotationType = await getAnnotationType(input.annotationTypeId);
  const plan = await getPlan(input.qualityPlanId);
  const labelMappings = await Promise.all(
    input.labelModels.map(async (entry) => {
      const label = await getLabel(entry.labelId);
      if (entry.annotationType === "PRE_ANNOTATION") {
        const model =
          entry.modelId === null ? undefined : await getModel(entry.modelId);
        if (
          !model?.labels.some((item) => item.platformLabelId === entry.labelId)
        )
          throw new Error("该预标注模型未关联所选标签");
      }
      return { ...entry, labelName: label.labelName };
    }),
  );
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
  const fields = {
    name: input.sceneName,
    description: input.sceneDesc,
    configuration: {
      annotationTypeId: annotationType.annotationTypeId,
      annotationTypeName: annotationType.annotationTypeName,
      qualityPlanId: plan.id,
      qualityPlanName: plan.name,
      labelModelMappings: labelMappings.map((entry, index) => ({
        ...entry,
        id: index + 1,
      })),
      ruleMappings: ruleMappings.map((entry, index) => ({
        ...entry,
        id: index + 1,
      })),
    },
  };
  if (id === undefined) await createScenarioDesignApi(fields);
  else await updateScenarioDesignApi(Number(id), fields);
  return true;
}

/** 移除场景及关联配置。 */
export async function deleteScenario(id: string) {
  const { sceneId } = await getScenario(id);
  await deleteScenarioDesignApi(sceneId);
  return true;
}
