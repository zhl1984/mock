import type {
  CreateModelConfigInput,
  ModelConfigPageParams,
  ModelConfigRecord,
  ModelOutputLabelInput,
  ModelVersionRecord,
  UpdateModelConfigInput,
} from "@/api/model-config";
import { DEMO_SAM3_ENDPOINT, DEMO_YOLOV10_ENDPOINT } from "@/api/vision-models";
import { i18n } from "@/locales";
import { getLabel } from "./labels";
import { matches, pageOf, requireRecord } from "./collection";
import { createLocalSnapshot } from "@/mock/shared/local-snapshot";

type ModelCatalog = { models: ModelConfigRecord[]; nextModelId: number };

const DEFAULT_DEMO_VISION_MODELS: ModelConfigRecord[] = [
  {
    accuracy: null,
    apiEndpoint: DEMO_YOLOV10_ENDPOINT,
    apiKey: "",
    apiProtocol: "HTTP_JSON",
    createdAt: "2026-12-08T10:00:00.000Z",
    createdBy: 1,
    latestVersionId: 2301,
    labels: [],
    modelDesc: "演示环境 YOLOv10 目标检测服务（支持全类检测与自定义类别筛选）",
    modelId: 23,
    modelName: "YOLOv10",
    selfIterationEnabled: false,
    selfIterationSupported: false,
    status: "ENABLED",
    updatedAt: "2026-12-08T10:00:00.000Z",
    updatedBy: 1,
    versionId: 2301,
    versionNo: "v1",
  },
  {
    accuracy: null,
    apiEndpoint: DEMO_SAM3_ENDPOINT,
    apiKey: "",
    apiProtocol: "HTTP_JSON",
    createdAt: "2026-12-08T10:00:00.000Z",
    createdBy: 1,
    latestVersionId: 2401,
    labels: [],
    modelDesc: "演示环境 SAM3 实例分割服务（支持文本提示词分割与全图自动分割）",
    modelId: 24,
    modelName: "SAM3",
    selfIterationEnabled: false,
    selfIterationSupported: false,
    status: "ENABLED",
    updatedAt: "2026-12-08T10:00:00.000Z",
    updatedBy: 1,
    versionId: 2401,
    versionNo: "v1",
  },
];

const catalog = createLocalSnapshot(
  "model-config-v1",
  { models: DEFAULT_DEMO_VISION_MODELS, nextModelId: 25 } as ModelCatalog,
  (value): value is ModelCatalog => {
    const state = value as Partial<ModelCatalog> | null;
    return (
      Array.isArray(state?.models) &&
      Number.isSafeInteger(state.nextModelId) &&
      state.models.every(
        (row) =>
          Number.isSafeInteger(row?.modelId) && Array.isArray(row.labels),
      )
    );
  },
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
async function withLabelNames(labels: ModelOutputLabelInput[]) {
  return Promise.all(
    labels.map(async (label) => ({
      ...label,
      platformLabelName: (await getLabel(label.platformLabelId)).labelName,
    })),
  );
}

/** 查询同一会话中的模型记录。 */
function requireModel(models: ModelConfigRecord[], id: string | number) {
  return requireRecord(
    models,
    (model) => model.modelId === Number(id),
    i18n.global.t("modelConfig.feedback.operationFailed"),
  );
}

/** 返回具有实时标签名称的副本。 */
async function snapshot(model: ModelConfigRecord): Promise<ModelConfigRecord> {
  const labels = await Promise.all(
    model.labels.map(async (label) => {
      // A label can be removed independently. Keep the saved name for that mapping.
      const live = await getLabel(label.platformLabelId, true);
      return live ? { ...label, platformLabelName: live.labelName } : label;
    }),
  );
  return { ...model, labels };
}

/** 查询已关联模型的去重标签 ID。 */
export async function listAssociatedModelLabelIds() {
  const { models } = await catalog.read();
  return [
    ...new Set(
      models.flatMap((model) =>
        model.labels.map((label) => label.platformLabelId),
      ),
    ),
  ];
}

/** 查询模型列表，先过滤再分页。 */
export async function listModels(params: ModelConfigPageParams) {
  const { models } = await catalog.read();
  const rows = models.filter(
    (model) =>
      matches(params.keyword, model.modelName, model.modelDesc) &&
      (params.selfIterationEnabled === undefined ||
        model.selfIterationEnabled === params.selfIterationEnabled) &&
      (params.selfIterationSupported === undefined ||
        model.selfIterationSupported === params.selfIterationSupported),
  );
  const page = pageOf(rows, params.pageNo, params.pageSize, 10);
  return { ...page, list: await Promise.all(page.list.map(snapshot)) };
}

/** 查询模型详情及输出标签。 */
export async function getModel(id: string | number) {
  return snapshot(requireModel((await catalog.read()).models, id));
}

/** 保存前校验名称、关联标签和自迭代组合。 */
function normalize(
  models: ModelConfigRecord[],
  input: UpdateModelConfigInput,
  currentId?: number,
) {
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
  return { ...input, modelName };
}

/** 创建模型与第一个版本。 */
export async function createModel(input: CreateModelConfigInput) {
  const labels = await withLabelNames(input.labels);
  return catalog.update((state) => {
    const fields = normalize(state.models, input);
    const modelId = state.nextModelId++;
    const versionId = modelId * 100 + 1;
    const now = new Date().toISOString();
    state.models.unshift({
      ...fields,
      labels,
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
  });
}

/** 更新当前版本参数并保留旧模型编号。 */
export async function updateModel(
  id: string | number,
  input: UpdateModelConfigInput,
) {
  const labels = await withLabelNames(input.labels);
  return catalog.update(({ models }) => {
    const model = requireModel(models, id);
    Object.assign(model, normalize(models, input, model.modelId), {
      labels,
      updatedAt: new Date().toISOString(),
    });
    return true;
  });
}

/** 从当前会话移除模型。 */
export function deleteModel(id: string | number) {
  return catalog.update(({ models }) => {
    const model = requireModel(models, id);
    models.splice(models.indexOf(model), 1);
    return true;
  });
}

/** 返回当前模型版本供版本列表展示。 */
export async function listModelVersions(id: string | number) {
  return [toVersion(requireModel((await catalog.read()).models, id))];
}
