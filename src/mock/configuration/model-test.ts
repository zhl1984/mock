import sample1 from "@/assets/image-annotation-samples/sample-1.png";
import sample2 from "@/assets/image-annotation-samples/sample-2.png";
import sample3 from "@/assets/image-annotation-samples/sample-3.png";
import sample4 from "@/assets/image-annotation-samples/sample-4.png";
import sample5 from "@/assets/image-annotation-samples/sample-5.png";
import sample6 from "@/assets/image-annotation-samples/sample-6.png";
import sample7 from "@/assets/image-annotation-samples/sample-7.png";
import sample8 from "@/assets/image-annotation-samples/sample-8.png";
import sample9 from "@/assets/image-annotation-samples/sample-9.png";
import sample10 from "@/assets/image-annotation-samples/sample-10.png";
import sample11 from "@/assets/image-annotation-samples/sample-11.png";
import sample12 from "@/assets/image-annotation-samples/sample-12.png";
import type {
  ModelApiConnectionResult,
  ModelTestResultRecord,
} from "@/api/model-test";
import { i18n } from "@/locales";

interface MockTargetTemplate {
  labelName: string;
  ratios: [number, number, number, number];
  confidence: number;
  attributes: Record<string, string | number | boolean>;
}

const SAMPLE_PRESETS: ReadonlyArray<{
  filePath: string;
  imageUrl: string;
  targets: MockTargetTemplate[];
  elapsedMs: number;
}> = [
  {
    filePath: "samples/urban-road/frame-001.png",
    imageUrl: sample1,
    elapsedMs: 312,
    targets: [
      {
        labelName: "乘用车",
        ratios: [0.14, 0.42, 0.46, 0.78],
        confidence: 0.96,
        attributes: { color: "银白色", orientation: "车尾", occlusion: "无" },
      },
      {
        labelName: "交通信号灯",
        ratios: [0.58, 0.12, 0.67, 0.34],
        confidence: 0.91,
        attributes: { lightState: "绿灯", mountType: "悬臂式" },
      },
    ],
  },
  {
    filePath: "samples/urban-road/frame-002.png",
    imageUrl: sample2,
    elapsedMs: 286,
    targets: [
      {
        labelName: "行人",
        ratios: [0.22, 0.35, 0.33, 0.79],
        confidence: 0.94,
        attributes: { posture: "行走", clothing: "深色外套", crossing: true },
      },
      {
        labelName: "非机动车",
        ratios: [0.52, 0.48, 0.74, 0.82],
        confidence: 0.89,
        attributes: { vehicleType: "电动自行车", riderCount: 1 },
      },
    ],
  },
  {
    filePath: "samples/highway/frame-003.png",
    imageUrl: sample3,
    elapsedMs: 345,
    targets: [
      {
        labelName: "厢式货车",
        ratios: [0.36, 0.28, 0.69, 0.74],
        confidence: 0.95,
        attributes: { color: "蓝色", lane: "中间车道", brakeLight: false },
      },
    ],
  },
  {
    filePath: "samples/intersection/frame-004.png",
    imageUrl: sample4,
    elapsedMs: 410,
    targets: [
      {
        labelName: "网约车",
        ratios: [0.11, 0.46, 0.42, 0.83],
        confidence: 0.93,
        attributes: { color: "黑色", turnSignal: "左转", occlusion: "轻微" },
      },
      {
        labelName: "指示牌",
        ratios: [0.68, 0.16, 0.86, 0.39],
        confidence: 0.9,
        attributes: { signType: "指路标志", readable: true },
      },
    ],
  },
  {
    filePath: "samples/campus/frame-005.png",
    imageUrl: sample5,
    elapsedMs: 268,
    targets: [
      {
        labelName: "公交车",
        ratios: [0.24, 0.25, 0.65, 0.77],
        confidence: 0.97,
        attributes: { color: "蓝白涂装", doorState: "关闭" },
      },
    ],
  },
  {
    filePath: "samples/night/frame-006.png",
    imageUrl: sample6,
    elapsedMs: 492,
    targets: [
      {
        labelName: "乘用车",
        ratios: [0.43, 0.44, 0.72, 0.79],
        confidence: 0.88,
        attributes: { headlight: "开启", lighting: "夜间弱光" },
      },
    ],
  },
  {
    filePath: "samples/parking/frame-007.png",
    imageUrl: sample7,
    elapsedMs: 254,
    targets: [
      {
        labelName: "SUV",
        ratios: [0.18, 0.38, 0.52, 0.81],
        confidence: 0.95,
        attributes: { color: "深灰色", parked: true },
      },
      {
        labelName: "锥桶",
        ratios: [0.66, 0.62, 0.74, 0.84],
        confidence: 0.92,
        attributes: { color: "橙白反光", intact: true },
      },
    ],
  },
  {
    filePath: "samples/rainy/frame-008.png",
    imageUrl: sample8,
    elapsedMs: 378,
    targets: [
      {
        labelName: "乘用车",
        ratios: [0.29, 0.41, 0.61, 0.76],
        confidence: 0.91,
        attributes: { weather: "雨天", wiperActive: true },
      },
    ],
  },
  {
    filePath: "samples/tunnel/frame-009.png",
    imageUrl: sample9,
    elapsedMs: 334,
    targets: [
      {
        labelName: "货车",
        ratios: [0.32, 0.31, 0.64, 0.73],
        confidence: 0.93,
        attributes: { scene: "隧道内", taillight: "常亮" },
      },
    ],
  },
  {
    filePath: "samples/crosswalk/frame-010.png",
    imageUrl: sample10,
    elapsedMs: 298,
    targets: [
      {
        labelName: "行人",
        ratios: [0.45, 0.36, 0.56, 0.8],
        confidence: 0.96,
        attributes: { zone: "斑马线", umbrella: false },
      },
    ],
  },
  {
    filePath: "samples/arterial/frame-011.png",
    imageUrl: sample11,
    elapsedMs: 319,
    targets: [
      {
        labelName: "出租车",
        ratios: [0.16, 0.45, 0.47, 0.82],
        confidence: 0.94,
        attributes: { color: "绿白", roofLamp: "空车" },
      },
      {
        labelName: "限速标志",
        ratios: [0.74, 0.2, 0.84, 0.36],
        confidence: 0.9,
        attributes: { speedLimit: 60 },
      },
    ],
  },
  {
    filePath: "samples/ramp/frame-012.png",
    imageUrl: sample12,
    elapsedMs: 361,
    targets: [
      {
        labelName: "乘用车",
        ratios: [0.35, 0.44, 0.68, 0.79],
        confidence: 0.92,
        attributes: { rampDirection: "汇入主路", occlusion: "无" },
      },
    ],
  },
];

const DEFAULT_IMAGE_SIZE = { width: 1280, height: 720 };

/** 根据比例模板和目标图片宽高生成整数像素坐标框。 */
function materializeTargets(
  templates: readonly MockTargetTemplate[],
  width: number,
  height: number,
) {
  return templates.map((item) => ({
    labelName: item.labelName,
    bbox: [
      Math.round(item.ratios[0] * width),
      Math.round(item.ratios[1] * height),
      Math.round(item.ratios[2] * width),
      Math.round(item.ratios[3] * height),
    ],
    confidence: item.confidence,
    attributes: { ...item.attributes },
  }));
}

/** 根据字符串内容生成稳定哈希，用于模拟确定性目标分布与耗时。 */
function hashText(input: string): number {
  let hash = 0;
  for (let index = 0; index < input.length; index += 1) {
    hash = (hash * 31 + input.charCodeAt(index)) >>> 0;
  }
  return hash;
}

/** 在非测试环境下提供轻量异步延迟，模拟真实接口交互过程。 */
async function simulateLatency(ms: number): Promise<void> {
  if (import.meta.env.VITEST || ms <= 0) return;
  await new Promise((resolve) => setTimeout(resolve, ms));
}

/** 模拟普通模型或自定义 API 的连通性探测。 */
export async function testMockModelApiConnection(input: {
  modelName: string;
  apiEndpoint: string;
}): Promise<ModelApiConnectionResult> {
  const endpoint = input.apiEndpoint.trim();
  if (!endpoint) {
    throw new Error(i18n.global.t("modelTest.connection.endpointRequired"));
  }
  if (!/^https?:\/\/\S+/i.test(endpoint)) {
    throw new Error(i18n.global.t("modelTest.connection.invalidEndpoint"));
  }
  const elapsedMs = 65 + (hashText(endpoint) % 95);
  await simulateLatency(120);
  const model = input.modelName.trim() || "custom-vision-model";
  return {
    ok: true,
    model,
    elapsedMs,
    mode: "mock",
    message: i18n.global.t("modelTest.connection.successMock", {
      model,
      elapsedMs,
    }),
  };
}

/** 模拟图片 + 提示词请求模型 API，返回带目标框与属性的结构化 JSON。 */
export async function runMockModelInference(input: {
  modelName: string;
  apiEndpoint: string;
  filePath: string;
  prompt: string;
  imageSize: { width: number; height: number };
}): Promise<{
  output: string;
  model: string;
  elapsedMs: number;
  mode: "mock";
}> {
  const endpoint = input.apiEndpoint.trim();
  if (!/^https?:\/\/\S+/i.test(endpoint)) {
    throw new Error(i18n.global.t("modelTest.connection.invalidEndpoint"));
  }
  const seed = hashText(`${input.filePath}|${input.prompt}|${endpoint}`);
  const elapsedMs = 190 + (seed % 260);
  await simulateLatency(180);

  const width = Math.max(120, Math.round(input.imageSize.width));
  const height = Math.max(120, Math.round(input.imageSize.height));
  const preset = SAMPLE_PRESETS[seed % SAMPLE_PRESETS.length];
  const promptHint = input.prompt.trim().slice(0, 18);
  const targets = materializeTargets(preset.targets, width, height).map(
    (target, index) => ({
      ...target,
      attributes: {
        ...target.attributes,
        targetOrder: index + 1,
        promptMatch: promptHint || "默认检测",
      },
    }),
  );

  return {
    output: JSON.stringify(targets, null, 2),
    model: input.modelName.trim() || "custom-vision-model",
    elapsedMs,
    mode: "mock",
  };
}

/** 生成超过默认单页长度（12 条）的初始测试样例，确保列表与分页可直接体验。 */
export async function listInitialModelTestSeeds(): Promise<
  ModelTestResultRecord[]
> {
  return SAMPLE_PRESETS.map((preset, index) => {
    const targets = materializeTargets(
      preset.targets,
      DEFAULT_IMAGE_SIZE.width,
      DEFAULT_IMAGE_SIZE.height,
    );
    return {
      id: `seed-model-test-${index + 1}`,
      filePath: preset.filePath,
      originalImageUrl: preset.imageUrl,
      annotatedImageUrl: preset.imageUrl,
      annotationJson: JSON.stringify(targets, null, 2),
      elapsedMs: preset.elapsedMs,
      modelName: "Qwen4-35B-A3B-UD-IQ4_XS",
      apiEndpoint:
        "https://u619798-8bf2-18068a78.westb.seetacloud.com/api/platform/multimodal",
      prompt: i18n.global.t("modelTest.form.samplePrompt"),
      status: "success",
      mode: "mock",
      imageSize: { ...DEFAULT_IMAGE_SIZE },
    };
  });
}
