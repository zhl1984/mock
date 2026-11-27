import type {
  ImageAnnotation,
  AnnotationRequest,
} from "@/api/semantic-search/annotation";
import type {
  PromptStructurePreview,
  PromptPreviewField,
} from "@/api/llm-image-project/prompt-preview-types";
import { searchImages } from "@/api/semantic-search/seed";

/** 内置道路图文标注只演示模型结果结构，不向外部服务提交图片。 */
export async function createLocalImageAnnotation(
  request: AnnotationRequest,
): Promise<ImageAnnotation> {
  const image = searchImages.find((item) => item.id === request.sampleId);
  if (!image) throw new Error("未找到演示图片");
  return {
    sampleId: image.id,
    model: "mock-vision-v1",
    revision: "local-v1",
    schemaVersion: "road-v1",
    width: image.width,
    height: image.height,
    caption: `本地演示：${image.keywords.join("、")}`,
    tags: {
      roadType: "城市道路",
      roadShape: "直行",
      weather: "晴天",
      lighting: "白天",
      visibility: "良好",
      surface: "干燥",
      trafficDensity: "中等",
      laneMarkings: "清晰",
      trafficLights: "可见",
      pedestrians: "少量",
      cyclists: "未见",
      obstacles: "无",
      construction: "无",
      riskLevel: "低",
      drivableArea: "车道内",
      riskFactors: "路口交汇",
      sceneDescription: "道路交通演示图片",
      uncertainty: "模拟结果，仅供设计预览",
    },
    objects: [
      {
        id: `mock-${image.id}-car`,
        label: "car",
        bbox: [
          Math.round(image.width * 0.3),
          Math.round(image.height * 0.4),
          Math.round(image.width * 0.6),
          Math.round(image.height * 0.8),
        ],
        score: 0.86,
      },
    ],
  };
}

/** 从提示词中的显式字段生成稳定结构预览；这是本地模拟，不执行模型推理。 */
export async function previewLocalPrompt(
  prompt: string,
  version: number,
): Promise<PromptStructurePreview> {
  if (!prompt.trim()) throw new Error("请输入提示词");
  if (!Number.isSafeInteger(version) || version < 1)
    throw new Error("模拟配置版本无效");
  if (Array.from(prompt).length > 4000) throw new Error("提示词过长");
  const keys = [
    ...new Set(
      [...prompt.matchAll(/["`“]([\w\u4e00-\u9fa5-]{1,40})["`”]\s*[:：]/g)].map(
        (match) => match[1]!,
      ),
    ),
  ];
  const fields: PromptPreviewField[] = (
    keys.length ? keys : ["description", "objects"]
  ).map((name) => ({ name, type: name === "objects" ? "array" : "string" }));
  return {
    source: "model",
    systemConfigVersion: version,
    outputType: "object",
    sections: [{ title: "本地模拟输出结构", fields }],
    rules: ["本地演示结构，不代表真实模型推理结果"],
    issues: [],
  };
}

/** 提示词试运行输出可阅读的本地 JSON，不生成或发送真实推理请求。 */
export async function runLocalPromptTrial(
  prompt: string,
  image: string,
): Promise<{ output: string; model: string; elapsedMs: number }> {
  if (!prompt.trim()) throw new Error("请输入提示词");
  if (Array.from(prompt).length > 4000) throw new Error("提示词过长");
  if (!image.startsWith("data:image/jpeg;base64,") || image.length > 4_000_000)
    throw new Error("图片格式无效");
  return {
    output: JSON.stringify(
      {
        description: "本地模拟图文结果",
        objects: [{ category: "vehicle", confidence: 0.86 }],
        prompt: prompt.trim(),
      },
      null,
      2,
    ),
    model: "mock-vision-v1",
    elapsedMs: 24,
  };
}

/** 默认提示词随源码发布，编辑后的场景草稿由统一会话存储保存。 */
export async function getLocalPromptTemplate(): Promise<{
  prompt: string;
  maxLength: number;
}> {
  return {
    prompt:
      "请描述图片中的道路环境、交通参与者和可见目标，并以 JSON 输出 caption、tags 和 objects。",
    maxLength: 3800,
  };
}
