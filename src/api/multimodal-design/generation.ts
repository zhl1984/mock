import { getConfigIssues, configFingerprint } from "./configuration";
import { sampleIsValid } from "./geometry";
import { inheritSample, validateMappings } from "./inheritance";
import type { DesignConfig, DesignSample, DesignState, Trial } from "./types";

/** 此轮视频全部为12秒道路设计模拟，不读取、抽帧或推理真实视频。 */
const DESIGN_VIDEO_DURATION = 12;

/**
 * 设计输入按当前配置确定性生成，每个片段从起点采样并保留尾段。
 * @param state 素材模板与当前草稿；模板只代表固定尺寸的道路模拟场景。
 * @returns 新的输入快照，视频时间限制在本轮12秒模拟范围内。
 * 同一片段内对象trackId稳定；相同编号不会导致跨片段合并。
 */
function inputSamples(state: DesignState): DesignSample[] {
  const config = state.config;
  const templates = state.sampleSets[config.inputMode];
  if (config.inputMode === "image") return structuredClone(templates);
  const videos = [...new Set(templates.map((sample) => sample.videoId))];
  const samples: DesignSample[] = [];
  for (const videoId of videos) {
    const template = templates.find((sample) => sample.videoId === videoId)!;
    const duration =
      config.inputMode === "clips"
        ? config.clipDuration
        : DESIGN_VIDEO_DURATION;
    // 有界样例防止极小采样间隔耗尽浏览器内存；这是设计模拟限制。
    if (
      Math.ceil(DESIGN_VIDEO_DURATION / config.frameInterval) +
        Math.ceil(DESIGN_VIDEO_DURATION / duration) >
      1000
    )
      throw new Error("invalidVideo");
    for (
      let clipStart = 0;
      clipStart < DESIGN_VIDEO_DURATION;
      clipStart += duration
    ) {
      const clipEnd = Math.min(clipStart + duration, DESIGN_VIDEO_DURATION);
      for (
        let index = 0;
        clipStart + index * config.frameInterval < clipEnd;
        index += 1
      ) {
        const time = Number(
          (clipStart + index * config.frameInterval).toFixed(9),
        );
        const sample = structuredClone(template);
        sample.id = `${config.inputMode}-${videoId}-${time}`;
        sample.name = `${videoId} · ${time}s`;
        sample.time = time;
        sample.mediaVersion = template.mediaVersion ?? "design-road-v1";
        sample.clipId =
          config.inputMode === "clips"
            ? `${videoId}:${clipStart}-${clipEnd}`
            : "";
        // 独立帧不携带片段参数，片段对象ID只在该片段内保持关联。
        if (config.inputMode === "clips") {
          sample.clipStart = clipStart;
          sample.clipEnd = clipEnd;
        } else {
          delete sample.clipStart;
          delete sample.clipEnd;
        }
        samples.push(sample);
      }
    }
  }
  return samples;
}

/**
 * 同一模拟管线处理试跑与正式生成；继承值只补缺，不由默认值覆盖。
 * @param sample 正式待处理样本或试跑副本；不会触碰其他成功项。
 * @param config 当前批次已冻结的输出规范。
 * 校验失败保留结果及错误状态，不能因调用结束而标为成功。
 */
export function generateSample(
  sample: DesignSample,
  config: DesignConfig,
): void {
  try {
    const fields = Object.fromEntries(
      config.fields.map((field) => [
        field.name,
        field.type === "number"
          ? 0
          : field.type === "enum"
            ? field.options.split(/[,，]/)[0]!.trim()
            : "道路通畅，注意右侧行人",
      ]),
    );
    let inherited: Record<string, unknown> = {};
    if (sample.semantic && config.outputFormat === "structured") {
      const parsed: unknown = JSON.parse(sample.semantic);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
        throw new Error("invalidResult");
      inherited = parsed as Record<string, unknown>;
    }
    sample.semantic =
      config.outputFormat === "structured"
        ? JSON.stringify({ ...fields, ...inherited }, null, 2)
        : sample.semantic || "道路场景中有车辆和行人，画面清晰。";
    sample.status = "success";
    // 原始输出在结果校验之前固定，失败输出也必须保留供人工诊断。
    if (!sample.original) {
      sample.original = {
        semantic: sample.semantic,
        objects: structuredClone(sample.objects),
      };
      sample.originalSemantic ||= sample.semantic;
    }
    if (!sampleIsValid(sample, config)) throw new Error("invalidResult");
    sample.error = "";
  } catch (error) {
    sample.status = "failed";
    sample.error =
      error instanceof Error && error.message === "mappingUnsupported"
        ? error.message
        : "invalidResult";
  }
}

/**
 * 冻结输入及来源并验证继承结果，样例缺失与不支持的映射明确阻断。
 * @param state 当前配置和可读取的来源版本；来源样本始终深拷贝。
 * @returns 可交给正式生成的独立待处理样本集合。
 * 代表样本之外的继承项也验证，不能靠挑选正常样本绕过来源冲突。
 */
export function prepareSamples(state: DesignState): DesignSample[] {
  const config = state.config;
  const source = state.sources.find(
    (item) => item.id === config.inheritSourceId,
  );
  if (config.inheritSourceId && !source?.samples)
    throw new Error("sourceUnavailable");
  if (source) validateMappings(config, source);
  const samples = inputSamples(state);
  if (!samples.length) throw new Error("emptySamples");
  for (const sample of samples) {
    // 输入模板只提供模拟素材和候选几何，不能携带上一轮的执行或审核结论。
    sample.status = "pending";
    sample.error = "";
    sample.semantic = "";
    sample.originalSemantic = "";
    delete sample.original;
    sample.objects = sample.objects.filter(
      (object) =>
        config.tools.includes(object.tool) &&
        config.categories.some((category) => category.name === object.category),
    );
    sample.objects.forEach((object) => {
      object.inherited = false;
      // 仅设计模型候选按配置点名顺序生成骨骼；继承几何在下方保持原样并严格校验。
      if (object.tool === "skeleton" && object.points.length) {
        const anchors = object.points;
        object.points = config.skeletonPoints
          .split(/[,，]/)
          .filter((name) => name.trim())
          .map(
            (_, index) =>
              [...anchors[index % anchors.length]!] as [number, number],
          );
      }
    });
    if (source) inheritSample(sample, source, config);
    // 对全部继承项验证一次，避免代表样本未覆盖到的坏来源在建批时漏检。
    if (source?.samples?.some((item) => item.id === sample.id)) {
      const preview = structuredClone(sample);
      generateSample(preview, config);
      if (!sampleIsValid(preview, config))
        throw new Error(preview.error || "invalidResult");
    }
  }
  return samples;
}

/** 真实执行局部mock的代表试跑，不以配置合法冒充结果校验通过。 */
export function runTrial(state: DesignState): Trial {
  const trial: Trial = {
    fingerprint: configFingerprint(state.config),
    confirmed: false,
    issues: getConfigIssues(state.config, state.models, state.sources),
    semantic: "",
    samples: [],
  };
  if (trial.issues.length) return trial;
  try {
    const samples = prepareSamples(state);
    // 图片取首张，视频每个片段取一帧；输入及继承准入此前已整体检查。
    const seen = new Set<string>();
    trial.samples = samples.filter((sample) => {
      const key = sample.videoId
        ? `${sample.videoId}:${sample.clipId}`
        : "image";
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    trial.samples.forEach((sample) => generateSample(sample, state.config));
    trial.semantic = trial.samples[0]?.semantic ?? "";
    if (!trial.samples.every((sample) => sampleIsValid(sample, state.config)))
      trial.issues.push("invalidResult");
  } catch (error) {
    if (!(error instanceof Error)) throw error;
    trial.issues.push(error.message);
  }
  return trial;
}
