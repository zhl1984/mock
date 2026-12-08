import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  getModelConfigPageApi,
  getLocalModelSearchSettings,
  loadModelCardOverrides,
  testMultimodalConnection,
  preparePromptTrialSample,
  runPromptTemplateTrial,
  testVisionModelConnection,
  runVisionModelInference,
} = vi.hoisted(() => ({
  getModelConfigPageApi: vi.fn(),
  getLocalModelSearchSettings: vi.fn(),
  loadModelCardOverrides: vi.fn(),
  testMultimodalConnection: vi.fn(),
  preparePromptTrialSample: vi.fn(),
  runPromptTemplateTrial: vi.fn(),
  testVisionModelConnection: vi.fn(),
  runVisionModelInference: vi.fn(),
}));

vi.mock("@/api/model-config", () => ({
  getModelConfigPageApi,
}));

vi.mock("@/api/model-search-settings", () => ({
  getLocalModelSearchSettings,
}));

vi.mock("@/api/model-card-overrides", () => ({
  loadModelCardOverrides,
}));

vi.mock("@/api/semantic-search", () => ({
  liveSearchRoot:
    "https://u619798-8bf2-18068a78.westb.seetacloud.com/api/platform",
  testMultimodalConnection,
}));

vi.mock("@/api/prompt-template-trial", () => ({
  preparePromptTrialSample,
  runPromptTemplateTrial,
}));

vi.mock("@/api/vision-models", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/api/vision-models")>();
  return {
    ...actual,
    testVisionModelConnection,
    runVisionModelInference,
  };
});

import {
  getInitialModelTestRecordsApi,
  isLiveMultimodalModel,
  listTestableModelsApi,
  runModelImageTestApi,
  testModelApiConnectionApi,
} from "./model-test";

describe("model-test api", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getModelConfigPageApi.mockResolvedValue({
      list: [
        {
          modelId: 101,
          modelName: "路侧目标检测模型",
          apiEndpoint: "https://mock-model.example.com/v1/detect",
        },
      ],
      pageNo: 1,
      pageSize: 200,
      total: 1,
    });
    getLocalModelSearchSettings.mockResolvedValue({
      endpoint:
        "https://u619798-8bf2-18068a78.westb.seetacloud.com/api/platform",
      model: "Qwen3-VL-Embedding-2B",
      multimodal: {
        enabled: true,
        endpoint:
          "https://u619798-8bf2-18068a78.westb.seetacloud.com/api/platform/multimodal",
        model: "Qwen4-35B-A3B-UD-IQ4_XS",
      },
      generation: {
        enabled: true,
        endpoint:
          "https://u619798-8bf2-18068a78.westb.seetacloud.com/api/platform/generation",
        model: "Qwen3-VL-2B-Instruct",
      },
      threshold: 0.6,
      historyDays: 30,
      connections: [],
    });
    loadModelCardOverrides.mockResolvedValue({});
  });

  it("聚合检索多模态模型与普通模型列表", async () => {
    const options = await listTestableModelsApi();
    expect(options.map((item) => item.key)).toEqual([
      "search-multimodal",
      "search-generation",
      "101",
    ]);
    expect(options[0].isLiveMultimodal).toBe(true);
    expect(options[2].isLiveMultimodal).toBe(false);
  });

  it("按混合模式路由演示多模态与自定义 API 连通性测试", async () => {
    expect(
      isLiveMultimodalModel(
        "https://u619798-8bf2-18068a78.westb.seetacloud.com/api/platform/multimodal/",
      ),
    ).toBe(true);
    expect(isLiveMultimodalModel("https://custom.example.com/v1/predict")).toBe(
      false,
    );

    testMultimodalConnection.mockResolvedValue({
      ok: true,
      model: "Qwen4-35B-A3B-UD-IQ4_XS",
      revision: "rev-001",
      elapsedMs: 148,
    });
    const liveResult = await testModelApiConnectionApi({
      modelKey: "search-multimodal",
      modelName: "Qwen4-35B-A3B-UD-IQ4_XS",
      apiEndpoint:
        "https://u619798-8bf2-18068a78.westb.seetacloud.com/api/platform/multimodal",
    });
    expect(liveResult.mode).toBe("live");
    expect(testMultimodalConnection).toHaveBeenCalledTimes(1);

    const mockResult = await testModelApiConnectionApi({
      modelKey: "101",
      modelName: "路侧目标检测模型",
      apiEndpoint: "https://mock-model.example.com/v1/detect",
    });
    expect(mockResult.mode).toBe("mock");
    expect(mockResult.ok).toBe(true);
  });

  it("自定义模型图片推理走本地 Mock 并返回结构化 JSON，演示多模态走真实接口", async () => {
    const file = new File(["img"], "road.png", { type: "image/png" });

    const mockRun = await runModelImageTestApi({
      file,
      filePath: "demo/road.png",
      modelKey: "101",
      modelName: "路侧目标检测模型",
      apiEndpoint: "https://mock-model.example.com/v1/detect",
      prompt: "识别车辆",
    });
    expect(mockRun.mode).toBe("mock");
    const parsed = JSON.parse(mockRun.output) as Array<{
      labelName: string;
      bbox: number[];
    }>;
    expect(parsed.length).toBeGreaterThan(0);
    expect(parsed[0].bbox).toHaveLength(4);

    preparePromptTrialSample.mockResolvedValue({
      image: "data:image/jpeg;base64,abc",
      width: 560,
      height: 420,
      original: { width: 1280, height: 960 },
    });
    runPromptTemplateTrial.mockResolvedValue({
      output: '[{"labelName":"乘用车","bbox":[100,100,400,500]}]',
      model: "Qwen4-35B-A3B-UD-IQ4_XS",
      elapsedMs: 520,
      detectionGrid: 1000,
    });
    const liveRun = await runModelImageTestApi({
      file,
      filePath: "demo/road.png",
      modelKey: "search-multimodal",
      modelName: "Qwen4-35B-A3B-UD-IQ4_XS",
      apiEndpoint:
        "https://u619798-8bf2-18068a78.westb.seetacloud.com/api/platform/multimodal",
      prompt: "识别车辆",
    });
    expect(liveRun.mode).toBe("live");
    expect(liveRun.detectionGrid).toBe(1000);
    expect(runPromptTemplateTrial).toHaveBeenCalledTimes(1);
  });

  it("初始测试结果样例超过默认一页（12 条）", async () => {
    const seeds = await getInitialModelTestRecordsApi();
    expect(seeds.length).toBeGreaterThan(10);
  });

  it("YOLOv10 与 SAM3 走真实视觉网关推理，允许空提示词并透传 apiKey", async () => {
    getModelConfigPageApi.mockResolvedValueOnce({
      list: [
        {
          modelId: 23,
          modelName: "YOLOv10",
          apiEndpoint:
            "https://u619798-8bf2-18068a78.westb.seetacloud.com/api/platform/yolov10/detect",
          apiKey: "",
        },
        {
          modelId: 24,
          modelName: "SAM3",
          apiEndpoint:
            "https://u619798-8bf2-18068a78.westb.seetacloud.com/api/platform/sam3/segment",
          apiKey: "bearer-demo-key",
        },
      ],
      pageNo: 1,
      pageSize: 200,
      total: 2,
    });

    const options = await listTestableModelsApi();
    const yolo = options.find((item) => item.modelName === "YOLOv10");
    const sam3 = options.find((item) => item.modelName === "SAM3");
    expect(yolo?.visionKind).toBe("yolov10");
    expect(yolo?.isLiveMultimodal).toBe(true);
    expect(sam3?.visionKind).toBe("sam3");
    expect(sam3?.apiKey).toBe("bearer-demo-key");

    testVisionModelConnection.mockResolvedValueOnce({
      ok: true,
      model: "SAM3",
      revision: "sam3.pt",
      elapsedMs: 12,
    });
    const conn = await testModelApiConnectionApi({
      modelKey: sam3?.key,
      modelName: "SAM3",
      apiEndpoint: sam3!.apiEndpoint,
      apiKey: sam3?.apiKey,
    });
    expect(conn.mode).toBe("live");
    expect(testVisionModelConnection).toHaveBeenCalledWith({
      kind: "sam3",
      endpoint: sam3!.apiEndpoint,
      apiKey: "bearer-demo-key",
    });

    const file = new File(["img"], "street.png", { type: "image/png" });
    runVisionModelInference.mockResolvedValueOnce({
      output: JSON.stringify({ objects: [{ labelName: "person" }] }),
      model: "SAM3",
      elapsedMs: 1500,
      imageSize: { width: 1280, height: 720 },
      annotatedOverlayUrl: "data:image/jpeg;base64,overlay",
      targetCount: 4,
    });
    const runRes = await runModelImageTestApi({
      file,
      filePath: "street.png",
      modelKey: sam3?.key,
      modelName: "SAM3",
      apiEndpoint: sam3!.apiEndpoint,
      apiKey: sam3?.apiKey,
      prompt: "",
    });
    expect(runRes.mode).toBe("live");
    expect(runRes.annotatedOverlayUrl).toBe("data:image/jpeg;base64,overlay");
    expect(runRes.targetCount).toBe(4);
    expect(runVisionModelInference).toHaveBeenCalledWith({
      kind: "sam3",
      endpoint: sam3!.apiEndpoint,
      file,
      prompt: "",
      apiKey: "bearer-demo-key",
    });
  });
});
