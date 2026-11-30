import type {
  LlmWorkbenchContext,
  JsonValue,
} from "@/api/llm-image-project/types";

/** 独立上下文使用真实嵌套映射，未知字段可检测出重建JSON造成的数据损失。 */
export function createLlmWorkbenchContext(): LlmWorkbenchContext {
  const raw: JsonValue = {
    extra: { keep: true },
    data: {
      targets: [{ kind: "car", box: [100, 50, 300, 150], untouched: "source" }],
      tags: { road: "城区" },
      caption: "原描述",
    },
  };
  const sample: LlmWorkbenchContext["sample"] = {
    id: "dataset-real-9",
    name: "真实样本",
    imageUrl: "/image.jpg",
    imageWidth: 1000,
    imageHeight: 500,
    status: "generated",
    result: {
      raw,
      current: structuredClone(raw),
      objects: [
        {
          id: "object-1",
          label: "car",
          bbox: [100, 50, 300, 150],
          geometry: "rectangle",
          score: null,
          attributes: {},
        },
      ],
      tags: { road: "城区" },
      caption: "原描述",
      history: [],
    },
  };
  const task: LlmWorkbenchContext["task"] = {
    id: "task-1",
    annotationTaskId: "ann-1",
    reviewTaskIds: ["review-1"],
    name: "试标",
    isTrial: true,
    samples: [sample],
    generation: "ready",
    status: "review",
    reviewLevel: 1,
    completedLevels: [],
    reviewedSampleIds: [],
    rejectedSampleIds: [],
    requiresInspection: false,
  };
  const project: LlmWorkbenchContext["project"] = {
    projectCode: "PJ-LLM",
    projectName: "图像项目",
    datasetId: 8,
    configVersion: 1,
    revision: 1,
    gateOpen: false,
    tasks: [task],
    published: [],
    events: [],
    config: {
      prompt: "检测图像",
      modelId: "model-1",
      modelName: "视觉模型",
      trialEnabled: true,
      trialCount: 10,
      inputMode: "image",
      frameInterval: 1,
      samples: [sample],
      levelCount: 1,
      reviewPercent: 100,
      templateMappings: {},
      mapping: {
        objectsPath: "data.targets",
        labelPath: "kind",
        geometryPath: "box",
        attributesPath: "",
        tagsPath: "data.tags",
        captionPath: "data.caption",
        geometry: "rectangle",
        coordinateFormat: "xyxy",
        coordinateSpace: "pixels",
      },
    },
  };
  return {
    project,
    task,
    sample,
    designer: "llm-image-annotation-workbench",
    mode: "review-edit",
    reviewLevel: 1,
    canEdit: true,
    reviewed: false,
  };
}
