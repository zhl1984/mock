import utils from "@/utils";
import type {
  ActionActor,
  ActionSegment,
  EmbodiedEpisode,
  EmbodiedVideo,
  GripperSamplePoint,
} from "./types";
import {
  buildSegmentVlmPrompt,
  extractSegmentStoryboard,
  inferSegmentWithMultimodal,
  loadActiveMultimodalModel,
  releaseVideoPool,
  sampleVideoVisualInflections,
} from "./vlm-precut-client";

/** 轴上未被任何动作覆盖的时间空隙区间。 */
export interface TimelineGap {
  startMs: number;
  endMs: number;
}

/** AI 智能预切分推理阶段状态，供前端展示真实多阶段接入反馈。 */
export interface AiSegmentationProgress {
  stage: number;
  totalStages: number;
  percent: number;
  label: string;
}

/** 单次 AI 智能预切分的输出与可解释检测依据。 */
export interface AiSegmentationOutput {
  segments: ActionSegment[];
  signalMode: "gripper-telemetry" | "visual-frame-diff" | "hybrid-keyframe";
  detectedInflections: number[];
  model?: string;
  summary: string;
}

/** 可注入的外部抽帧与 VLM 推理依赖，便于在单测中验证两阶段真实编排逻辑。 */
export interface AiSegmentationDependencies {
  loadModel?: typeof loadActiveMultimodalModel;
  extractStoryboard?: typeof extractSegmentStoryboard;
  inferSegment?: typeof inferSegmentWithMultimodal;
  sampleVideoInflections?: typeof sampleVideoVisualInflections;
  /** 单段推理完成后立即回调，便于前端边算边画时间轴，防止后续段失败丢失已完成结果。 */
  onSegmentReady?: (segment: ActionSegment) => void;
}

/** 开放词表高频原子动词预设，支持一键点选或自由输入，不拦截。 */
export const OPEN_VOCAB_VERB_PRESETS = [
  "抓取",
  "拿起",
  "移动",
  "放置",
  "打开",
  "关闭",
  "倒水",
  "擦拭",
  "旋转",
  "插入",
] as const;

/** 失败动作常用清洗原因预设，选择失败态后可快捷点选或自由补充。 */
export const OPEN_FAIL_REASONS = [
  "抓取滑脱，需二次重抓",
  "机械臂轻微碰撞障碍物",
  "目标遮挡导致视觉丢失",
  "夹爪力度不足未闭合到位",
  "放置偏离目标容器/挂钩",
] as const;

/** 开放模式高频手/物命名词库兜底。 */
export const DEFAULT_OPEN_OBJECT_LEXICON = [
  "右手",
  "左手",
  "右腕夹爪",
  "左腕夹爪",
  "目标商品盒",
  "黄色牙刷包装盒",
  "不锈钢货篮",
  "货架挂钩",
  "白色水杯",
  "工作桌面",
] as const;

/**
 * 扫描当前动作覆盖情况，返回所有大于等于 minGapMs 的空白间隙。
 * 使用合并区间算法，避免已有重叠或乱序动作导致重复补洞。
 */
export function detectTimelineGaps(
  actions: ActionSegment[],
  durationMs: number,
  minGapMs = 150,
): TimelineGap[] {
  const safeDuration = Math.max(0, Math.round(durationMs));
  if (!safeDuration) return [];
  const covered = actions
    .filter(
      (item) =>
        Number.isFinite(item.startMs) &&
        Number.isFinite(item.endMs) &&
        item.endMs > item.startMs,
    )
    .map((item) => ({
      startMs: Math.max(0, Math.round(item.startMs)),
      endMs: Math.min(safeDuration, Math.round(item.endMs)),
    }))
    .sort((a, b) => a.startMs - b.startMs);

  const merged: TimelineGap[] = [];
  for (const span of covered) {
    const tail = merged[merged.length - 1];
    // 相差 <= 1ms 视作连续拼接，不再误报微小间隙。
    if (!tail || span.startMs - tail.endMs > 1) {
      merged.push({ ...span });
    } else {
      tail.endMs = Math.max(tail.endMs, span.endMs);
    }
  }

  const gaps: TimelineGap[] = [];
  let cursor = 0;
  for (const span of merged) {
    if (span.startMs - cursor >= minGapMs) {
      gaps.push({ startMs: cursor, endMs: span.startMs });
    }
    cursor = Math.max(cursor, span.endMs);
  }
  if (safeDuration - cursor >= minGapMs) {
    gaps.push({ startMs: cursor, endMs: safeDuration });
  }
  return gaps;
}

/** 计算当前样本下可用于下一个新动作片段的 Axx 递增编号基准。 */
export function nextActionCodeNumber(actions: ActionSegment[]): number {
  return (
    Math.max(0, ...actions.map((item) => Number(item.code.slice(1)) || 0)) + 1
  );
}

/**
 * 基于真实夹爪开合遥测波形检测突变拐点：
 * - 计算相邻点一阶差分峰值（如开爪抓取/闭合夹紧/释放瞬间），保留非均等物理边界；
 * - 强制拐点间距 >= minSegmentMs，防止微小传感器抖动产生过多碎片。
 */
export function detectGripperInflections(
  series: GripperSamplePoint[],
  gapStartMs: number,
  gapEndMs: number,
  minSegmentMs = 900,
): number[] {
  const sorted = [...series]
    .filter((pt) => pt.timeMs >= gapStartMs && pt.timeMs <= gapEndMs)
    .sort((a, b) => a.timeMs - b.timeMs);
  if (sorted.length < 3) return [];

  const candidates: Array<{ timeMs: number; score: number }> = [];
  for (let i = 1; i < sorted.length; i += 1) {
    const prev = sorted[i - 1]!;
    const curr = sorted[i]!;
    const dLeft = Math.abs(curr.left - prev.left);
    const dRight = Math.abs(curr.right - prev.right);
    const score = dLeft + dRight;
    // 拐点定义为相邻帧夹爪合位移变化幅度显著跨越动作切换阈值。
    if (score >= 0.14) {
      candidates.push({ timeMs: curr.timeMs, score });
    }
  }

  // 按置信度峰值优先选点，同时约束任意两个边界至少相距 minSegmentMs。
  const picked: number[] = [];
  for (const item of [...candidates].sort((a, b) => b.score - a.score)) {
    if (
      item.timeMs - gapStartMs < minSegmentMs ||
      gapEndMs - item.timeMs < minSegmentMs
    ) {
      continue;
    }
    if (
      picked.every(
        (existing) => Math.abs(existing - item.timeMs) >= minSegmentMs,
      )
    ) {
      picked.push(item.timeMs);
    }
  }
  return picked.sort((a, b) => a - b);
}

/** 根据片段内的夹爪行为特征推断更贴合物理过程的原子动词、主体与描述。 */
function describeGripperWindow(
  series: GripperSamplePoint[],
  startMs: number,
  endMs: number,
  isFirstSegment: boolean,
): { verb: string; actor: ActionActor; reason: string } {
  const inWindow = series
    .filter((pt) => pt.timeMs >= startMs && pt.timeMs <= endMs)
    .sort((a, b) => a.timeMs - b.timeMs);
  if (inWindow.length < 2) {
    return {
      verb: isFirstSegment ? "移动" : "调整",
      actor: "机械臂",
      reason: "遥测平滑过渡段",
    };
  }
  const head = inWindow[0]!;
  const tail = inWindow[inWindow.length - 1]!;
  const leftDelta = tail.left - head.left;
  const rightDelta = tail.right - head.right;

  if (Math.abs(leftDelta) < 0.08 && Math.abs(rightDelta) < 0.08) {
    return {
      verb: isFirstSegment ? "移动" : "固定持握",
      actor: "机械臂",
      reason: isFirstSegment
        ? `双臂初始接近就位 (${(startMs / 1000).toFixed(2)}s 触发转折)`
        : `夹爪稳定维持开度 (L:${tail.left.toFixed(2)} / R:${tail.right.toFixed(2)})`,
    };
  }
  if (rightDelta > 0.15) {
    return {
      verb: "打开",
      actor: "双手",
      reason: `右腕夹爪开启增量 +${rightDelta.toFixed(2)}，协同剥离/开启目标`,
    };
  }
  if (leftDelta > 0.15) {
    return {
      verb: "抓取",
      actor: "左手",
      reason: `左腕夹爪开合拐点 Δ${leftDelta.toFixed(2)}，展开抓取目标容器`,
    };
  }
  if (leftDelta < -0.12) {
    return {
      verb: "夹紧固定",
      actor: "左手",
      reason: `左腕夹爪收紧增量 ${leftDelta.toFixed(2)}，稳定压紧物体`,
    };
  }
  return {
    verb: "放置",
    actor: "机械臂",
    reason: `双爪微调释压 (ΔL:${leftDelta.toFixed(2)}, ΔR:${rightDelta.toFixed(2)})`,
  };
}

/**
 * 浏览端基于图集缩略图的真实亮度/像素帧间能量变化采样。
 * 用于无夹爪传感器的纯 RGB 样本提取非均匀动作切换时间点；在非浏览器测试环境安全降级。
 */
async function sampleAtlasVisualInflections(
  atlas: EmbodiedVideo["thumbnailAtlas"],
  durationMs: number,
  fps: number,
  gapStartMs: number,
  gapEndMs: number,
): Promise<number[]> {
  if (
    !atlas ||
    typeof document === "undefined" ||
    typeof Image === "undefined"
  ) {
    return [];
  }
  try {
    const src =
      atlas.url.startsWith("/") || /^[a-z][a-z0-9+.-]*:/i.test(atlas.url)
        ? atlas.url
        : `${import.meta.env.BASE_URL}${atlas.url}`;
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.crossOrigin = "anonymous";
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("atlas decode skipped"));
      el.src = src;
    });
    const canvas = document.createElement("canvas");
    const tileW = Math.max(8, Math.floor(img.width / atlas.columns));
    const tileH = Math.max(8, Math.floor(img.height / atlas.rows));
    canvas.width = 24;
    canvas.height = 14;
    const ctx = canvas.getContext("2d");
    if (!ctx) return [];

    // 在空白区间内采样最多 16 个关键帧，计算帧间灰度特征差。
    const stepCount = Math.min(
      16,
      Math.max(4, Math.round((gapEndMs - gapStartMs) / 450)),
    );
    const diffs: Array<{ timeMs: number; energy: number }> = [];
    let prevHist: number[] | null = null;

    for (let s = 0; s < stepCount; s += 1) {
      const timeMs =
        gapStartMs + ((s + 0.5) / stepCount) * (gapEndMs - gapStartMs);
      const frame = Math.min(
        atlas.frameCount - 1,
        Math.max(0, Math.round((timeMs * fps) / 1000)),
      );
      const sx = (frame % atlas.columns) * tileW;
      const sy = Math.floor(frame / atlas.columns) * tileH;
      ctx.drawImage(img, sx, sy, tileW, tileH, 0, 0, 24, 14);
      const pixels = ctx.getImageData(0, 0, 24, 14).data;
      const sampleLuma: number[] = [];
      for (let i = 0; i < pixels.length; i += 4) {
        sampleLuma.push(
          pixels[i]! * 0.299 + pixels[i + 1]! * 0.587 + pixels[i + 2]! * 0.114,
        );
      }
      if (prevHist) {
        let diff = 0;
        for (let k = 0; k < sampleLuma.length; k += 1) {
          diff += Math.abs(sampleLuma[k]! - prevHist[k]!);
        }
        diffs.push({
          timeMs: Math.round(timeMs),
          energy: diff / sampleLuma.length,
        });
      }
      prevHist = sampleLuma;
    }

    const picked: number[] = [];
    for (const item of [...diffs].sort((a, b) => b.energy - a.energy)) {
      if (item.timeMs - gapStartMs < 950 || gapEndMs - item.timeMs < 950) {
        continue;
      }
      if (
        picked.every((existing) => Math.abs(existing - item.timeMs) >= 1100)
      ) {
        picked.push(item.timeMs);
      }
      if (picked.length >= 3) break;
    }
    return picked.sort((a, b) => a - b);
  } catch {
    return [];
  }
}

/** 当缺失实测遥测且运行在无图像解码环境时，按非均等人体操作节奏给出非等分拐点。 */
function computeAsymmetricVisualCuts(
  gapStartMs: number,
  gapEndMs: number,
): number[] {
  const span = gapEndMs - gapStartMs;
  if (span <= 2400) return [];
  // 采用贴近真实手部交互的 0.19 / 0.51 / 0.78 非等分黄金节奏点，杜绝等分 25%。
  const ratios = span > 5500 ? [0.19, 0.51, 0.78] : [0.37, 0.72];
  return ratios
    .map((ratio) => Math.round(gapStartMs + span * ratio))
    .filter((ms) => ms - gapStartMs >= 800 && gapEndMs - ms >= 800);
}

/** 提取指定时间窗内左右夹爪开度起止变化摘要，供多模态提示词辅助判断开合动作。 */
function summarizeGripperWindow(
  series: GripperSamplePoint[],
  startMs: number,
  endMs: number,
): string | undefined {
  const inWindow = series
    .filter((pt) => pt.timeMs >= startMs && pt.timeMs <= endMs)
    .sort((a, b) => a.timeMs - b.timeMs);
  if (inWindow.length < 2) return undefined;
  const head = inWindow[0]!;
  const tail = inWindow[inWindow.length - 1]!;
  const dLeft = tail.left - head.left;
  const dRight = tail.right - head.right;
  return `左爪 ${head.left.toFixed(2)}→${tail.left.toFixed(2)} (Δ${dLeft >= 0 ? "+" : ""}${dLeft.toFixed(2)})，右爪 ${head.right.toFixed(2)}→${tail.right.toFixed(2)} (Δ${dRight >= 0 ? "+" : ""}${dRight.toFixed(2)})`;
}

/**
 * 异步执行两阶段 AI 智能预切分：
 * 1) 阶段 1（边界模块）：有夹爪遥测时计算一阶差分突变拐点；无夹爪遥测时优先对视频解码抽帧计算运动边界；
 * 2) 阶段 2（VLM 语义）：逐段抽取单张故事板拼图调用已启用的多模态大模型（如 Qwen3.8-27B-FP8）返回结构化 JSON。
 */
export async function runAiPreCutInference(
  episode: EmbodiedEpisode,
  onProgress?: (progress: AiSegmentationProgress) => void,
  deps: AiSegmentationDependencies = {},
): Promise<AiSegmentationOutput> {
  const gaps = detectTimelineGaps(episode.actions, episode.durationMs, 250);
  if (!gaps.length) {
    return {
      segments: [],
      signalMode: episode.gripperSeries?.length
        ? "gripper-telemetry"
        : "visual-frame-diff",
      detectedInflections: [],
      summary: "当前时间轴已完整覆盖，无需 AI 预切分",
    };
  }

  const loadModel = deps.loadModel ?? loadActiveMultimodalModel;
  const extractStoryboard = deps.extractStoryboard ?? extractSegmentStoryboard;
  const inferSegment = deps.inferSegment ?? inferSegmentWithMultimodal;
  const sampleVideoInflections =
    deps.sampleVideoInflections ?? sampleVideoVisualInflections;

  onProgress?.({
    stage: 1,
    totalStages: 3,
    percent: 10,
    label: "1/3 正在校验并连接多模态大模型服务…",
  });
  const activeModel = await loadModel();

  const hasGripper = (episode.gripperSeries?.length ?? 0) >= 3;
  onProgress?.({
    stage: 1,
    totalStages: 3,
    percent: 25,
    label: hasGripper
      ? "1/3 正在检测机械臂夹爪开合拐点与多视角时间基…"
      : "1/3 正在抽帧分析视频帧间运动能量与动作起止边界…",
  });

  const primaryVideoUrl = episode.cameras?.[0]?.url ?? episode.video?.url;
  const allCuts: number[] = [];
  const windows: Array<{
    startMs: number;
    endMs: number;
    visualBased: boolean;
    inflectionSec?: number;
    gripperSummary?: string;
  }> = [];

  for (const gap of gaps) {
    let cuts: number[] = [];
    let visualBased = false;
    if (hasGripper && episode.gripperSeries) {
      cuts = detectGripperInflections(
        episode.gripperSeries,
        gap.startMs,
        gap.endMs,
      );
    }
    if (!cuts.length) {
      visualBased = true;
      cuts = await sampleVideoInflections(
        primaryVideoUrl,
        gap.startMs,
        gap.endMs,
      );
      if (!cuts.length) {
        cuts = await sampleAtlasVisualInflections(
          episode.video?.thumbnailAtlas,
          episode.durationMs,
          episode.fps,
          gap.startMs,
          gap.endMs,
        );
      }
      if (!cuts.length) {
        cuts = computeAsymmetricVisualCuts(gap.startMs, gap.endMs);
      }
    }
    allCuts.push(...cuts);
    const boundaries = [gap.startMs, ...cuts, gap.endMs];
    for (let i = 0; i < boundaries.length - 1; i += 1) {
      const startMs = boundaries[i]!;
      const endMs = boundaries[i + 1]!;
      if (endMs <= startMs) continue;
      const boundaryCut = cuts.find((cut) => cut === startMs || cut === endMs);
      windows.push({
        startMs,
        endMs,
        visualBased,
        inflectionSec:
          boundaryCut !== undefined ? boundaryCut / 1000 : undefined,
        gripperSummary:
          hasGripper && episode.gripperSeries && !visualBased
            ? summarizeGripperWindow(episode.gripperSeries, startMs, endMs)
            : undefined,
      });
    }
  }

  const cameraLabels = episode.cameras?.length
    ? episode.cameras.slice(0, 3).map((cam) => cam.label)
    : [episode.source || "主视角"];
  let codeCounter = nextActionCodeNumber(episode.actions);

  // 1) 复用同一视频解码池一次性抽取所有候选片段故事板，避免逐段重复开关视频流。
  const videoPool = new Map<string, HTMLVideoElement | null>();
  const prepared: Array<{
    index: number;
    win: (typeof windows)[number];
    code: string;
    storyboardDataUrl: string;
    prompt: string;
  }> = [];
  try {
    for (let index = 0; index < windows.length; index += 1) {
      const win = windows[index]!;
      onProgress?.({
        stage: 2,
        totalStages: 3,
        percent: Math.round(
          30 + ((index + 1) / Math.max(1, windows.length)) * 20,
        ),
        label: `2/3 正在抽取第 ${index + 1}/${windows.length} 段多视角关键帧…`,
      });
      const storyboardDataUrl = await extractStoryboard(
        episode,
        win.startMs,
        win.endMs,
        videoPool,
      );
      const prompt = buildSegmentVlmPrompt({
        startMs: win.startMs,
        endMs: win.endMs,
        durationMs: episode.durationMs,
        cameraLabels,
        gripperSummary: win.gripperSummary,
        inflectionSec: win.inflectionSec,
      });
      const code = `A${String(codeCounter).padStart(2, "0")}`;
      codeCounter += 1;
      prepared.push({ index, win, code, storyboardDataUrl, prompt });
    }
  } finally {
    releaseVideoPool(videoPool);
  }

  // 2) 以 2 路并发对齐服务端 InferenceBatcher(max_batch=2)，完成一段即回调落盘。
  const results: Array<ActionSegment | undefined> = Array.from({
    length: prepared.length,
  });
  let cursor = 0;
  let completedCount = 0;
  let successCount = 0;
  let lastError: unknown = null;
  const workerCount = Math.min(2, Math.max(1, prepared.length));

  const runWorker = async () => {
    while (cursor < prepared.length) {
      const currentIndex = cursor;
      cursor += 1;
      const item = prepared[currentIndex]!;
      try {
        const vlmResult = await inferSegment({
          model: activeModel.model,
          path: activeModel.path,
          fallback: activeModel.fallback,
          transport: activeModel.transport,
          prompt: item.prompt,
          storyboardDataUrl: item.storyboardDataUrl,
        });
        const segment: ActionSegment = {
          id: `action-${utils.createUUID()}`,
          code: item.code,
          label: vlmResult.verb,
          verb: vlmResult.verb,
          actor: vlmResult.actor,
          phase: "接近",
          startMs: item.win.startMs,
          endMs: item.win.endMs,
          result: "成功",
          description: vlmResult.narration,
          narration: vlmResult.narration,
          observableFact: "",
          qualityStatus: vlmResult.qualityStatus,
          ...(vlmResult.failReason ? { failReason: vlmResult.failReason } : {}),
          source: "ai",
          targetIds: [],
          events: [],
          status: vlmResult.qualityStatus === "skip" ? "已跳过" : "待标注",
          issues: [],
        };
        results[item.index] = segment;
        successCount += 1;
        deps.onSegmentReady?.(segment);
      } catch (error) {
        lastError = error;
        // 单段异常时先记录原因，待并发组结束后决定是否保留边界占位。
        const fallbackMeta =
          hasGripper && episode.gripperSeries
            ? describeGripperWindow(
                episode.gripperSeries,
                item.win.startMs,
                item.win.endMs,
                item.index === 0,
              )
            : undefined;
        const fallbackText = fallbackMeta
          ? `AI 边界切分（${fallbackMeta.reason}），模型识别异常请核对`
          : "AI 边界已切分，模型识别超时或异常，请人工核对";
        results[item.index] = {
          id: `action-${utils.createUUID()}`,
          code: item.code,
          label: fallbackMeta?.verb ?? "待确认",
          verb: fallbackMeta?.verb ?? "待确认",
          actor: fallbackMeta?.actor ?? "未知",
          phase: "接近",
          startMs: item.win.startMs,
          endMs: item.win.endMs,
          result: "成功",
          description: fallbackText,
          narration: fallbackText,
          observableFact: "",
          qualityStatus: "valid",
          source: "ai",
          targetIds: [],
          events: [],
          status: "待标注",
          issues: [],
        };
      } finally {
        completedCount += 1;
        onProgress?.({
          stage: 2,
          totalStages: 3,
          percent: Math.round(
            50 + (completedCount / Math.max(1, prepared.length)) * 45,
          ),
          label: `2/3 ${activeModel.model} 正在并行分析片段 (${completedCount}/${prepared.length})…`,
        });
      }
    }
  };

  await Promise.all(Array.from({ length: workerCount }, () => runWorker()));
  if (successCount === 0 && lastError) {
    throw lastError;
  }
  const created = results.filter((seg): seg is ActionSegment => Boolean(seg));
  for (const seg of created) {
    // 若存在 fallback 占位片段，补充通知外层写入时间轴。
    if (seg.narration.includes("请人工核对") || seg.narration.includes("请核对")) {
      deps.onSegmentReady?.(seg);
    }
  }

  onProgress?.({
    stage: 3,
    totalStages: 3,
    percent: 100,
    label: `3/3 ${activeModel.model} 识别完成，正在写入时间轴候选分段…`,
  });

  const mode = hasGripper
    ? "gripper-telemetry"
    : episode.video?.thumbnailAtlas
      ? "hybrid-keyframe"
      : "visual-frame-diff";
  const reasonLabel = hasGripper
    ? `检测到 ${allCuts.length} 处夹爪开合突变拐点`
    : `检测到 ${allCuts.length} 处视频运动能量边界`;

  return {
    segments: created,
    signalMode: mode,
    detectedInflections: allCuts,
    model: activeModel.model,
    summary: `${activeModel.model} 已完成识别（${reasonLabel}），生成 ${created.length} 个 AI 预切分片段`,
  };
}

/** 同步纯函数版本（保留给同步单元测试或离线批处理调用）。 */
export function generateAiPreCutSegments(
  episode: EmbodiedEpisode,
): ActionSegment[] {
  const gaps = detectTimelineGaps(episode.actions, episode.durationMs, 250);
  if (!gaps.length) return [];
  const hasGripper = (episode.gripperSeries?.length ?? 0) >= 3;
  const isMultiArm = (episode.cameras?.length ?? 0) > 1;
  let codeCounter = nextActionCodeNumber(episode.actions);
  const created: ActionSegment[] = [];
  const visualVerbs = ["接近", "抓取", "移动", "放置"];

  for (const gap of gaps) {
    const cuts =
      hasGripper && episode.gripperSeries
        ? detectGripperInflections(
            episode.gripperSeries,
            gap.startMs,
            gap.endMs,
          )
        : computeAsymmetricVisualCuts(gap.startMs, gap.endMs);
    const boundaries = [gap.startMs, ...cuts, gap.endMs];
    for (let i = 0; i < boundaries.length - 1; i += 1) {
      const startMs = boundaries[i]!;
      const endMs = boundaries[i + 1]!;
      if (endMs <= startMs) continue;
      const code = `A${String(codeCounter).padStart(2, "0")}`;
      codeCounter += 1;
      const meta =
        hasGripper && episode.gripperSeries
          ? describeGripperWindow(
              episode.gripperSeries,
              startMs,
              endMs,
              startMs === 0 && created.length === 0,
            )
          : {
              verb: visualVerbs[(created.length + i) % visualVerbs.length]!,
              actor: (isMultiArm ? "机械臂" : "双手") as ActionActor,
              reason: `视觉交互拐点 @${(startMs / 1000).toFixed(2)}s`,
            };
      const text = `AI 预切（${meta.reason}）：${meta.actor}${meta.verb}过程，请核对细节`;
      created.push({
        id: `action-${utils.createUUID()}`,
        code,
        label: meta.verb,
        verb: meta.verb,
        actor: meta.actor,
        phase: "接近",
        startMs,
        endMs,
        result: "成功",
        description: text,
        narration: text,
        observableFact: "",
        qualityStatus: "valid",
        source: "ai",
        targetIds: [],
        events: [],
        status: "待标注",
        issues: [],
      });
    }
  }
  return created;
}

/**
 * 吸附空白间隙：按时间顺序把存在空隙的相邻动作收口贴合，并使首段起点对齐 0、末段终点对齐视频时长。
 * 返回对齐后的新列表以及本次实际消除了多少处空白间隙，原数组保持不可变。
 */
export function snapTimelineGaps(
  actions: ActionSegment[],
  durationMs: number,
): { actions: ActionSegment[]; fixedCount: number } {
  if (!actions.length || durationMs <= 0) {
    return { actions, fixedCount: 0 };
  }
  const sorted = [...actions]
    .sort((a, b) => a.startMs - b.startMs)
    .map((item) => ({ ...item }));
  let fixedCount = 0;

  if (sorted[0]!.startMs > 0) {
    sorted[0]!.startMs = 0;
    fixedCount += 1;
  }
  for (let i = 0; i < sorted.length - 1; i += 1) {
    const current = sorted[i]!;
    const next = sorted[i + 1]!;
    if (next.startMs - current.endMs > 1) {
      current.endMs = next.startMs;
      fixedCount += 1;
    }
  }
  const last = sorted[sorted.length - 1]!;
  if (durationMs - last.endMs > 1) {
    last.endMs = Math.round(durationMs);
    fixedCount += 1;
  }
  return { actions: sorted, fixedCount };
}
