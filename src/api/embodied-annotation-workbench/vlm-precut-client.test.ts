import { beforeEach, describe, expect, it, vi } from "vitest";
import { liveSearchRoot } from "@/api/semantic-search/remote";

const { loadRemoteState, remoteRequest } = vi.hoisted(() => ({
  loadRemoteState: vi.fn(),
  remoteRequest: vi.fn(),
}));

vi.mock("@/api/semantic-search/remote", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/api/semantic-search/remote")>();
  return {
    ...actual,
    loadRemoteState,
    remoteRequest,
  };
});

import {
  buildSegmentVlmPrompt,
  inferSegmentWithMultimodal,
  loadActiveMultimodalModel,
  parseVlmSegmentJson,
} from "./vlm-precut-client";

beforeEach(() => {
  loadRemoteState.mockReset();
  remoteRequest.mockReset();
});

describe("VLM 预切分客户端解析与协议校验", () => {
  it("正确解析纯 JSON、带围栏与 <think> 块的结构化动作输出并映射枚举", () => {
    const plain = parseVlmSegmentJson(
      JSON.stringify({
        verb: "抓取",
        narration: "夹爪拐点@1.40s：左腕夹爪张开环抱杯身中部并稳固收紧。",
        quality_status: "有效动作",
        operate_subject: "左手",
      }),
    );
    expect(plain).toEqual({
      verb: "抓取",
      narration: "夹爪拐点@1.40s：左腕夹爪张开环抱杯身中部并稳固收紧。",
      qualityStatus: "valid",
      actor: "左手",
    });

    const wrapped = parseVlmSegmentJson(
      `<think>观察左腕未抓稳杯盖</think>\n\`\`\`json\n${JSON.stringify({
        verb: "打开",
        narration: "右腕夹爪抓空导致杯盖滑脱。",
        quality_status: "失败动作",
        fail_reason: "抓取滑脱，需二次重抓",
        operate_subject: "右手",
      })}\n\`\`\``,
    );
    expect(wrapped).toEqual({
      verb: "打开",
      narration: "右腕夹爪抓空导致杯盖滑脱。",
      qualityStatus: "failed",
      failReason: "抓取滑脱，需二次重抓",
      actor: "右手",
    });

    const skipped = parseVlmSegmentJson(
      JSON.stringify({
        verb: "",
        narration: "",
        quality_status: "无效静止",
        operate_subject: "双手",
      }),
    );
    expect(skipped).toEqual({
      verb: "静止",
      narration: "片段内手部与物体基本静止",
      qualityStatus: "skip",
      actor: "双手",
    });

    const noisy = parseVlmSegmentJson(
      '分析结果如下：{"verb":"放置","narration":"将水杯放在桌面","quality_status":"有效","operate_subject":"右手"} 以上为识别结论。',
    );
    expect(noisy).toEqual({
      verb: "放置",
      narration: "将水杯放在桌面",
      qualityStatus: "valid",
      actor: "右手",
    });
  });

  it("非 JSON、缺少必填描述或无效质量状态时明确抛错", () => {
    expect(() => parseVlmSegmentJson("这不是 JSON")).toThrow();
    expect(() =>
      parseVlmSegmentJson(
        JSON.stringify({
          verb: "抓取",
          narration: "",
          quality_status: "有效动作",
        }),
      ),
    ).toThrow();
    expect(() =>
      parseVlmSegmentJson(
        JSON.stringify({
          verb: "抓取",
          narration: "描述",
          quality_status: "未知枚举",
        }),
      ),
    ).toThrow();
  });

  it("构造包含开放动词集合与拐点时刻的受控提示词", () => {
    const prompt = buildSegmentVlmPrompt({
      startMs: 1400,
      endMs: 4400,
      durationMs: 8000,
      cameraLabels: ["头部主视角", "左腕相机", "右腕相机"],
      gripperSummary: "左爪 0.03→0.91 (Δ+0.88)，右爪 0.02→0.02 (Δ+0.00)",
      inflectionSec: 1.4,
    });
    expect(prompt).toContain("1.40s");
    expect(prompt).toContain("4.40s");
    expect(prompt).toContain("头部主视角、左腕相机、右腕相机");
    expect(prompt).toContain("夹爪拐点@1.40s");
    expect(prompt).toContain("抓取");
    expect(prompt.length).toBeLessThanOrEqual(4000);
  });

  it("校验已启用多模态服务配置并兼容 443 与 8443 端口", async () => {
    const expectedUrl = new URL(`${liveSearchRoot}/multimodal`);
    expectedUrl.port = "8443";

    loadRemoteState.mockResolvedValueOnce({
      datasets: [],
      images: [],
      settings: {
        multimodal: {
          enabled: true,
          endpoint: expectedUrl.href,
          model: "Qwen3.8-27B-FP8",
        },
      },
    });
    const config = await loadActiveMultimodalModel();
    expect(config.model).toBe("Qwen3.8-27B-FP8");

    loadRemoteState.mockResolvedValueOnce({
      datasets: [],
      images: [],
      settings: {
        multimodal: {
          enabled: false,
          endpoint: expectedUrl.href,
          model: "Qwen3.8-27B-FP8",
        },
      },
    });
    await expect(loadActiveMultimodalModel()).rejects.toThrow();

    loadRemoteState.mockResolvedValueOnce({
      datasets: [],
      images: [],
      settings: {
        multimodal: {
          enabled: true,
          endpoint: "https://untrusted.example/multimodal",
          model: "Qwen3.8-27B-FP8",
        },
      },
    });
    await expect(loadActiveMultimodalModel()).rejects.toThrow();
  });

  it("发送单条 user 图文请求到 /multimodal/v1/chat/completions 并拒绝 length 截断响应", async () => {
    remoteRequest.mockResolvedValueOnce({
      model: "Qwen3.8-27B-FP8",
      choices: [
        {
          index: 0,
          finish_reason: "stop",
          message: {
            role: "assistant",
            content: JSON.stringify({
              verb: "打开",
              narration: "夹爪拐点@5.60s：右腕夹爪掀开白色杯盖。",
              quality_status: "有效动作",
              operate_subject: "双手",
            }),
          },
        },
      ],
    });

    const result = await inferSegmentWithMultimodal({
      model: "Qwen3.8-27B-FP8",
      prompt: "识别片段动作",
      storyboardDataUrl: "data:image/jpeg;base64,ZmFrZQ==",
    });

    expect(result).toEqual({
      verb: "打开",
      narration: "夹爪拐点@5.60s：右腕夹爪掀开白色杯盖。",
      qualityStatus: "valid",
      actor: "双手",
    });
    expect(remoteRequest).toHaveBeenCalledWith(
      "POST",
      "/multimodal/v1/chat/completions",
      {
        model: "Qwen3.8-27B-FP8",
        messages: [
          {
            role: "user",
            content: [
              { type: "text", text: "识别片段动作" },
              {
                type: "image_url",
                image_url: { url: "data:image/jpeg;base64,ZmFrZQ==" },
              },
            ],
          },
        ],
        max_tokens: 1024,
        temperature: 0,
      },
      { timeout: 180000 },
    );

    remoteRequest.mockResolvedValueOnce({
      model: "Qwen3.8-27B-FP8",
      choices: [
        {
          index: 0,
          finish_reason: "length",
          message: { role: "assistant", content: '{"verb":"抓取"' },
        },
      ],
    });
    await expect(
      inferSegmentWithMultimodal({
        model: "Qwen3.8-27B-FP8",
        prompt: "识别片段动作",
        storyboardDataUrl: "data:image/jpeg;base64,ZmFrZQ==",
      }),
    ).rejects.toThrow("长度上限截断");
  });
});
