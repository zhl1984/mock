import { getModelConfigPageApi } from "@/api/model-config";
import { getLocalModelSearchSettings } from "@/api/model-search-settings";
import { loadModelCardOverrides } from "@/api/model-card-overrides";
import {
  liveSearchRoot,
  testMultimodalConnection,
} from "@/api/semantic-search";
import {
  preparePromptTrialSample,
  runPromptTemplateTrial,
} from "@/api/prompt-template-trial";
import {
  detectVisionModelKind,
  runVisionModelInference,
  testVisionModelConnection,
  type VisionModelKind,
} from "@/api/vision-models";
import * as mock from "@/mock/configuration/model-test";
import { i18n } from "@/locales";

/** 模型测试页下拉可选的模型项。 */
export interface TestableModelOption {
  key: string;
  modelName: string;
  apiEndpoint: string;
  apiKey?: string;
  source: "normal" | "search";
  isLiveMultimodal: boolean;
  visionKind?: VisionModelKind | null;
}

/** 模型 API 连通性测试响应结果。 */
export interface ModelApiConnectionResult {
  ok: boolean;
  model: string;
  revision?: string;
  elapsedMs: number;
  mode: "live" | "mock";
  message: string;
}

/** 单张本地图片发起推理测试的入参。 */
export interface RunModelImageTestInput {
  file: File;
  filePath: string;
  modelKey?: string;
  modelName: string;
  apiEndpoint: string;
  apiKey?: string;
  prompt: string;
}

/** 单张本地图片推理测试返回结果。 */
export interface RunModelImageTestResult {
  output: string;
  model: string;
  elapsedMs: number;
  mode: "live" | "mock";
  detectionGrid?: number;
  imageSize: { width: number; height: number };
  annotatedOverlayUrl?: string;
  targetCount?: number;
}

/** 下方结果表格使用的标准业务记录结构。 */
export interface ModelTestResultRecord {
  id: string;
  filePath: string;
  originalImageUrl: string;
  annotatedImageUrl: string;
  annotationJson: string;
  elapsedMs: number | null;
  modelName: string;
  apiEndpoint: string;
  prompt: string;
  status: "testing" | "success" | "error";
  errorMessage?: string;
  mode: "live" | "mock";
  detectionGrid?: number;
  imageSize?: { width: number; height: number };
  targetCount?: number;
}

/** 规范化接口地址，忽略尾部斜杠及演示环境历史 :8443 端口差异。 */
function normalizeEndpoint(endpoint: string): string {
  return endpoint
    .trim()
    .replace(/\/+$/, "")
    .replace(
      "https://u619798-8bf2-18068a78.westb.seetacloud.com:8443/api/platform",
      liveSearchRoot,
    );
}

/** 判断当前模型或 API 是否匹配已接入的 SeetaCloud 演示多模态或视觉服务。 */
export function isLiveMultimodalModel(
  endpoint: string,
  modelKey?: string,
): boolean {
  if (modelKey === "search-multimodal") return true;
  if (normalizeEndpoint(endpoint) === `${liveSearchRoot}/multimodal`) {
    return true;
  }
  return detectVisionModelKind(endpoint) !== null;
}

/** 聚合模型管理中的普通模型与已接入的检索/多模态模型列表。 */
export async function listTestableModelsApi(): Promise<TestableModelOption[]> {
  const [normalPage, searchSettings, overrides] = await Promise.all([
    getModelConfigPageApi({ pageNo: 1, pageSize: 200 }),
    getLocalModelSearchSettings(),
    loadModelCardOverrides(),
  ]);

  const options: TestableModelOption[] = [];
  // 先加入已配置的检索/多模态/生成模型（过滤目录中已软删除或未配置的项）。
  const supplementalCandidates: Array<{
    key: string;
    name: string;
    endpoint: string;
    liveMultimodal: boolean;
  }> = [
    {
      key: "search-multimodal",
      name:
        searchSettings.multimodal?.model?.trim() ||
        i18n.global.t("semanticSearch.multimodalService"),
      endpoint: searchSettings.multimodal?.endpoint?.trim() || "",
      liveMultimodal: true,
    },
    {
      key: "search-generation",
      name:
        searchSettings.generation?.model?.trim() ||
        i18n.global.t("semanticSearch.generationService"),
      endpoint: searchSettings.generation?.endpoint?.trim() || "",
      liveMultimodal: false,
    },
  ];

  for (const item of supplementalCandidates) {
    if (overrides[item.key] === null || !item.endpoint) continue;
    options.push({
      key: item.key,
      modelName: item.name,
      apiEndpoint: item.endpoint,
      source: "search",
      isLiveMultimodal: item.liveMultimodal,
      visionKind: null,
    });
  }

  for (const record of normalPage.list) {
    const visionKind = detectVisionModelKind(record.apiEndpoint);
    options.push({
      key: String(record.modelId),
      modelName: record.modelName,
      apiEndpoint: record.apiEndpoint,
      apiKey: record.apiKey ?? undefined,
      source: "normal",
      isLiveMultimodal: isLiveMultimodalModel(record.apiEndpoint),
      visionKind,
    });
  }

  return options;
}

/** 测试模型 API 连通性：演示多模态与 YOLOv10/SAM3 走真实探针，其余模型走本地模拟。 */
export async function testModelApiConnectionApi(input: {
  modelKey?: string;
  modelName: string;
  apiEndpoint: string;
  apiKey?: string;
}): Promise<ModelApiConnectionResult> {
  const endpoint = input.apiEndpoint.trim();
  if (!endpoint) {
    throw new Error(i18n.global.t("modelTest.connection.endpointRequired"));
  }
  if (!/^https?:\/\/\S+/i.test(endpoint)) {
    throw new Error(i18n.global.t("modelTest.connection.invalidEndpoint"));
  }

  const visionKind = detectVisionModelKind(endpoint);
  if (visionKind) {
    const result = await testVisionModelConnection({
      kind: visionKind,
      endpoint,
      apiKey: input.apiKey,
    });
    return {
      ok: result.ok,
      model: result.model,
      revision: result.revision,
      elapsedMs: result.elapsedMs,
      mode: "live",
      message: i18n.global.t("modelTest.connection.successLive", {
        model: result.model,
        revision: result.revision,
        elapsedMs: result.elapsedMs,
      }),
    };
  }

  if (isLiveMultimodalModel(endpoint, input.modelKey)) {
    const result = await testMultimodalConnection({
      enabled: true,
      endpoint,
      model: input.modelName.trim(),
    });
    return {
      ok: result.ok,
      model: result.model,
      revision: result.revision,
      elapsedMs: result.elapsedMs,
      mode: "live",
      message: i18n.global.t("modelTest.connection.successLive", {
        model: result.model,
        revision: result.revision,
        elapsedMs: result.elapsedMs,
      }),
    };
  }

  return mock.testMockModelApiConnection({
    modelName: input.modelName,
    apiEndpoint: endpoint,
  });
}

/** 请求模型 API 执行单张图片 + 提示词推理。 */
export async function runModelImageTestApi(
  input: RunModelImageTestInput,
): Promise<RunModelImageTestResult> {
  const endpoint = input.apiEndpoint.trim();
  if (!endpoint) {
    throw new Error(i18n.global.t("modelTest.connection.endpointRequired"));
  }
  const visionKind = detectVisionModelKind(endpoint);
  // YOLOv10 与 SAM3 支持无提示词自动检测/自动分割，其余模型仍要求非空提示词。
  if (!visionKind && !input.prompt.trim()) {
    throw new Error(i18n.global.t("modelTest.validation.promptRequired"));
  }

  if (visionKind) {
    const result = await runVisionModelInference({
      kind: visionKind,
      endpoint,
      file: input.file,
      prompt: input.prompt,
      apiKey: input.apiKey,
    });
    return {
      output: result.output,
      model: result.model,
      elapsedMs: result.elapsedMs,
      mode: "live",
      imageSize: result.imageSize,
      annotatedOverlayUrl: result.annotatedOverlayUrl,
      targetCount: result.targetCount,
    };
  }

  const isLive = isLiveMultimodalModel(endpoint, input.modelKey);
  if (isLive) {
    const prepared = await preparePromptTrialSample(input.file);
    const trial = await runPromptTemplateTrial(
      input.prompt,
      prepared.image,
      undefined,
      undefined,
      true,
    );
    return {
      output: trial.output,
      model: trial.model,
      elapsedMs: trial.elapsedMs,
      mode: "live",
      detectionGrid: trial.detectionGrid,
      imageSize: {
        width: prepared.original.width,
        height: prepared.original.height,
      },
    };
  }

  // 在浏览器环境解析真实图片尺寸以匹配后续 Canvas 绘图；测试环境无 createImageBitmap 时使用默认尺寸。
  let imageSize = { width: 1280, height: 720 };
  if (typeof createImageBitmap === "function") {
    try {
      const prepared = await preparePromptTrialSample(input.file);
      imageSize = {
        width: prepared.original.width,
        height: prepared.original.height,
      };
    } catch {
      imageSize = { width: 1280, height: 720 };
    }
  }

  const mocked = await mock.runMockModelInference({
    modelName: input.modelName,
    apiEndpoint: endpoint,
    filePath: input.filePath,
    prompt: input.prompt,
    imageSize,
  });
  return {
    ...mocked,
    imageSize,
  };
}

/** 获取初始展示的模型测试样例列表。 */
export async function getInitialModelTestRecordsApi(): Promise<
  ModelTestResultRecord[]
> {
  return mock.listInitialModelTestSeeds();
}
