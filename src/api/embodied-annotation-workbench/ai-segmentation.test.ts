import { describe, expect, it, vi } from "vitest";
import {
  detectGripperInflections,
  detectTimelineGaps,
  generateAiPreCutSegments,
  runAiPreCutInference,
  snapTimelineGaps,
} from "./ai-segmentation";
import { buildTeleopGripperSeries } from "./seed-open";
import type { ActionSegment, EmbodiedEpisode } from "./types";

function makeAction(
  id: string,
  code: string,
  startMs: number,
  endMs: number,
): ActionSegment {
  return {
    id,
    code,
    label: "接近",
    verb: "接近",
    actor: "机械臂",
    phase: "接近",
    startMs,
    endMs,
    result: "成功",
    description: "测试动作",
    narration: "测试动作",
    observableFact: "",
    targetIds: [],
    events: [],
    status: "已完成",
    issues: [],
  };
}

function makeEpisode(
  actions: ActionSegment[],
  camerasCount = 1,
): EmbodiedEpisode {
  return {
    id: "EP-TEST-01",
    embodiedMode: "open-vocabulary",
    taskName: "测试开放动作",
    taskDescription: "",
    scene: "具身智能",
    source: "第一视角 RGB 视频",
    durationMs: 9000,
    fps: 30,
    resolution: "1920×1080",
    annotator: "林玥",
    version: "v2.0.0",
    actions,
    targets: [],
    media: [{ key: "rgb", label: "RGB", type: "video" }],
    saveState: "本地离线编辑",
    qualityState: "未提交",
    cameras: Array.from({ length: camerasCount }, (_, i) => ({
      id: `CAM_${i}`,
      label: `CAM_${i}`,
      role: i === 0 ? "head" : "left_wrist",
      url: "media/embodied-annotation/ego-retail-item-grasping.mp4",
    })),
  };
}

describe("AI 预切分与时间轴空白间隙检测", () => {
  it("准确识别头尾与中间空白间隙并忽略 1ms 相邻拼接边界", () => {
    const actions = [
      makeAction("a2", "A02", 4001, 6000),
      makeAction("a1", "A01", 1000, 4000),
    ];
    expect(detectTimelineGaps(actions, 9000, 150)).toEqual([
      { startMs: 0, endMs: 1000 },
      { startMs: 6000, endMs: 9000 },
    ]);
  });

  it("仅在未覆盖空白间隙生成 AI 预切分片段且保留既有手动片段", () => {
    const episode = makeEpisode([
      makeAction("a1", "A01", 0, 2000),
      makeAction("a3", "A03", 5000, 9000),
    ]);
    const generated = generateAiPreCutSegments(episode);
    expect(generated.length).toBeGreaterThanOrEqual(1);
    expect(generated[0]).toMatchObject({
      code: "A04",
      startMs: 2000,
      source: "ai",
      qualityStatus: "valid",
      status: "待标注",
    });
    expect(generated[generated.length - 1]?.endMs).toBe(5000);
    // 短空白（<= 2.4s）保持单个片段
    const shortGapEp = makeEpisode([
      makeAction("a1", "A01", 0, 2000),
      makeAction("a3", "A03", 3800, 9000),
    ]);
    expect(generateAiPreCutSegments(shortGapEp)).toHaveLength(1);
  });

  it("空白纯视觉视频采用非均等节奏点切分，绝不机械平均等分", () => {
    const blank = makeEpisode([], 1);
    const generated = generateAiPreCutSegments(blank);
    expect(generated.length).toBe(4);
    const durations = generated.map((item) => item.endMs - item.startMs);
    expect(new Set(durations).size).toBeGreaterThan(2);
    expect(generated.every((item) => item.source === "ai")).toBe(true);
  });

  it("携带真实夹爪遥测时异步 AI 推理结合 VLM 语义输出多阶段进度与非均等片段", async () => {
    const episode = makeEpisode([], 3);
    episode.durationMs = 8000;
    episode.gripperSeries = buildTeleopGripperSeries(8000);

    const inflections = detectGripperInflections(
      episode.gripperSeries,
      0,
      8000,
    );
    expect(inflections.length).toBeGreaterThanOrEqual(2);

    const extractStoryboard = vi
      .fn()
      .mockResolvedValue("data:image/jpeg;base64,c3Rvcnlib2FyZA==");
    const inferSegment = vi.fn().mockImplementation(async ({ prompt }) => ({
      verb: prompt.includes("1.40s") ? "抓取" : "打开",
      narration: `VLM 识别片段：${prompt.slice(0, 24)}`,
      qualityStatus: "valid" as const,
      actor: "左手" as const,
    }));

    const stages: string[] = [];
    const output = await runAiPreCutInference(
      episode,
      (progress) => {
        stages.push(progress.label);
      },
      {
        loadModel: vi.fn().mockResolvedValue({ model: "Qwen3.8-27B-FP8" }),
        extractStoryboard,
        inferSegment,
        sampleVideoInflections: vi.fn().mockResolvedValue([]),
      },
    );
    expect(stages.length).toBeGreaterThanOrEqual(3);
    expect(stages.some((label) => label.includes("Qwen3.8-27B-FP8"))).toBe(
      true,
    );
    expect(output.model).toBe("Qwen3.8-27B-FP8");
    expect(output.signalMode).toBe("gripper-telemetry");
    expect(output.segments.length).toBe(inflections.length + 1);
    expect(extractStoryboard).toHaveBeenCalledTimes(inflections.length + 1);
    expect(inferSegment).toHaveBeenCalledTimes(inflections.length + 1);
    expect(output.segments[0]?.startMs).toBe(0);
    expect(output.segments[output.segments.length - 1]?.endMs).toBe(8000);
    expect(output.segments[0]?.source).toBe("ai");
    // 验证分段时长受真实夹爪拐点控制、彼此不均等
    const lengths = output.segments.map((s) => s.endMs - s.startMs);
    expect(new Set(lengths).size).toBeGreaterThan(1);
  });

  it("多模态大模型未启用或推理失败时直接抛出真实错误，不伪造假片段", async () => {
    const episode = makeEpisode([], 1);
    await expect(
      runAiPreCutInference(episode, undefined, {
        loadModel: vi
          .fn()
          .mockRejectedValue(new Error("请先在模型管理中开启多模态大模型")),
      }),
    ).rejects.toThrow("请先在模型管理中开启多模态大模型");
  });

  it("支持逐段流式回调且单段模型异常时不丢失其余已识别片段", async () => {
    const episode = makeEpisode([], 3);
    episode.durationMs = 8000;
    episode.gripperSeries = buildTeleopGripperSeries(8000);
    const readyCodes: string[] = [];
    let callIdx = 0;

    const output = await runAiPreCutInference(episode, undefined, {
      loadModel: vi.fn().mockResolvedValue({ model: "Qwen3.8-27B-FP8" }),
      extractStoryboard: vi
        .fn()
        .mockResolvedValue("data:image/jpeg;base64,c3Rvcnlib2FyZA=="),
      inferSegment: vi.fn().mockImplementation(async () => {
        callIdx += 1;
        if (callIdx === 2) {
          throw new Error("单段超时");
        }
        return {
          verb: "抓取",
          narration: "左腕夹爪抓取目标",
          qualityStatus: "valid" as const,
          actor: "左手" as const,
        };
      }),
      onSegmentReady: (seg) => {
        readyCodes.push(seg.code);
      },
    });

    expect(output.segments.length).toBeGreaterThanOrEqual(3);
    expect(readyCodes.length).toBe(output.segments.length);
    expect(output.segments.some((s) => s.verb === "抓取")).toBe(true);
    expect(output.segments.some((s) => s.narration.includes("核对"))).toBe(
      true,
    );
  });

  it("吸附空白间隙延伸对齐相邻段及视频首尾，不改原数组", () => {
    const actions = [
      makeAction("a1", "A01", 300, 1450),
      makeAction("a2", "A02", 2350, 6400),
      makeAction("a3", "A03", 7500, 8600),
    ];
    const result = snapTimelineGaps(actions, 8986);
    expect(result.fixedCount).toBe(4);
    expect(result.actions.map((item) => [item.startMs, item.endMs])).toEqual([
      [0, 2350],
      [2350, 7500],
      [7500, 8986],
    ]);
    expect(actions[0]?.startMs).toBe(300);
  });
});
