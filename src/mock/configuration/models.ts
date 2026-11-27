import type {
  CreateModelConfigInput,
  ModelConfigPageParams,
  ModelConfigRecord,
  ModelOutputLabelInput,
  ModelVersionRecord,
  UpdateModelConfigInput,
} from "@/api/model-config";
import { i18n } from "@/locales";
import utils from "@/utils";
import { getLabel } from "./labels";
import { matches, pageOf, requireRecord } from "./collection";

const createdAt = "2026-10-20T09:00:00+08:00";
const subjects = [
  "道路车辆",
  "园区行人",
  "肺部结节",
  "工业表面缺陷",
  "交通信号灯",
  "遥感水域",
];
const models: ModelConfigRecord[] = Array.from({ length: 24 }, (_, index) => {
  const modelId = index + 1;
  const subject = subjects[index % subjects.length]!;
  const label = getLabel([1, 2, 7, 13, 6, 20][index % subjects.length]!);
  const versionId = modelId * 100 + 2;
  return {
    accuracy: index % 3 ? 0.75 + (index % 20) / 100 : null,
    apiEndpoint: `https://mock.invalid/models/${modelId}`,
    apiKey: null,
    apiProtocol: "HTTP_JSON",
    createdAt,
    updatedAt: createdAt,
    createdBy: 1,
    updatedBy: 1,
    latestVersionId: versionId,
    versionId,
    labels: [
      {
        outputLabelName: subject,
        platformLabelId: label.id,
        platformLabelName: label.labelName,
      },
    ],
    modelDesc: index % 5 ? `${subject}预标注样例` : null,
    modelId,
    modelName: `${subject}模型 ${Math.floor(index / subjects.length) + 1}`,
    selfIterationEnabled: index % 4 === 0,
    selfIterationSupported: index % 2 === 0,
    status: index % 5 === 0 ? "DISABLED" : "ENABLED",
    versionNo: "v2",
  };
});
let nextModelId = models.length + 1;
const versionHistory = new Map(
  models.map((model) => [
    model.modelId,
    [
      {
        ...toVersion(model),
        versionId: model.latestVersionId - 1,
        versionNo: "v1",
        status: "DISABLED",
      },
    ],
  ]),
);

/** 构造版本页所需的独立记录。 */
function toVersion(model: ModelConfigRecord): ModelVersionRecord {
  return {
    accuracy: model.accuracy,
    apiEndpoint: model.apiEndpoint,
    apiKey: model.apiKey ?? null,
    apiProtocol: model.apiProtocol,
    selfIterationEnabled: model.selfIterationEnabled,
    selfIterationSupported: model.selfIterationSupported,
    status: model.status,
    versionId: model.latestVersionId,
    versionNo: model.versionNo,
  };
}

/** 关联标签名称随标签重命名一起更新。 */
function withLabelNames(labels: ModelOutputLabelInput[]) {
  return labels.map((label) => ({
    ...label,
    platformLabelName: getLabel(label.platformLabelId).labelName,
  }));
}

/** 查询同一会话中的模型记录。 */
function requireModel(id: string | number) {
  return requireRecord(
    models,
    (model) => model.modelId === Number(id),
    i18n.global.t("modelConfig.feedback.operationFailed"),
  );
}

/** 返回具有实时标签名称的副本。 */
function snapshot(model: ModelConfigRecord): ModelConfigRecord {
  return { ...model, labels: withLabelNames(model.labels) };
}

/** 查询已关联模型的去重标签 ID。 */
export function listAssociatedModelLabelIds() {
  return [
    ...new Set(
      models.flatMap((model) =>
        model.labels.map((label) => label.platformLabelId),
      ),
    ),
  ];
}

/** 查询模型列表，先过滤再分页。 */
export function listModels(params: ModelConfigPageParams) {
  const rows = models.filter(
    (model) =>
      matches(params.keyword, model.modelName, model.modelDesc) &&
      (params.selfIterationEnabled === undefined ||
        model.selfIterationEnabled === params.selfIterationEnabled) &&
      (params.selfIterationSupported === undefined ||
        model.selfIterationSupported === params.selfIterationSupported),
  );
  const page = pageOf(rows, params.pageNo, params.pageSize, 10);
  return { ...page, list: page.list.map(snapshot) };
}

/** 查询模型详情及输出标签。 */
export function getModel(id: string | number) {
  return snapshot(requireModel(id));
}

/** 保存前校验名称、关联标签和自迭代组合。 */
function normalize(input: UpdateModelConfigInput, currentId?: number) {
  const modelName = input.modelName.trim();
  if (
    !modelName ||
    !input.apiEndpoint.trim() ||
    (input.selfIterationEnabled && !input.selfIterationSupported) ||
    models.some(
      (model) => model.modelName === modelName && model.modelId !== currentId,
    )
  )
    throw new Error(i18n.global.t("modelConfig.feedback.operationFailed"));
  return { ...input, modelName, labels: withLabelNames(input.labels) };
}

/** 创建模型与第一个版本。 */
export function createModel(input: CreateModelConfigInput) {
  const fields = normalize(input);
  const modelId = nextModelId++;
  const versionId = modelId * 100 + 1;
  const now = new Date().toISOString();
  models.unshift({
    ...fields,
    apiProtocol: input.apiProtocol,
    accuracy: null,
    modelId,
    latestVersionId: versionId,
    versionId,
    versionNo: "v1",
    status: "ENABLED",
    createdBy: 1,
    updatedBy: 1,
    createdAt: now,
    updatedAt: now,
  });
  return true;
}

/** 更新当前版本参数并保留旧模型编号。 */
export function updateModel(
  id: string | number,
  input: UpdateModelConfigInput,
) {
  const model = requireModel(id);
  Object.assign(model, normalize(input, model.modelId), {
    updatedAt: new Date().toISOString(),
  });
  return true;
}

/** 移除模型与对应历史信息。 */
export function deleteModel(id: string | number) {
  const model = requireModel(id);
  models.splice(models.indexOf(model), 1);
  versionHistory.delete(model.modelId);
  return true;
}

/** 返回当前版本及可用的历史版本。 */
export function listModelVersions(id: string | number) {
  const model = requireModel(id);
  return utils.cloneDeep([
    toVersion(model),
    ...(versionHistory.get(model.modelId) ?? []),
  ]);
}
