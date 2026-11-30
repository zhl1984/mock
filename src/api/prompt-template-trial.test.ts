import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  preparePromptTrialImage,
  runPromptTemplateTrial,
} from "./prompt-template-trial";
import {
  liveSearchRoot,
  loadRemoteState,
  remoteRequest,
} from "@/api/semantic-search/remote";

vi.mock("@/api/semantic-search/remote", () => ({
  liveSearchRoot: "https://example.test/api/platform",
  loadRemoteState: vi.fn(),
  remoteRequest: vi.fn(),
}));

const image = "data:image/jpeg;base64,AA==";

it("将宽幅测试图缩放到标注服务接收的像素网格，避免模型二次缩放", async () => {
  vi.stubGlobal(
    "createImageBitmap",
    vi.fn().mockResolvedValue({
      width: 1920,
      height: 640,
      close: vi.fn(),
    }),
  );
  const drawImage = vi.fn();
  const getContext = vi
    .spyOn(HTMLCanvasElement.prototype, "getContext")
    .mockReturnValue({
      fillRect: vi.fn(),
      drawImage,
    } as unknown as CanvasRenderingContext2D);
  const toDataURL = vi
    .spyOn(HTMLCanvasElement.prototype, "toDataURL")
    .mockReturnValue(image);
  try {
    await expect(
      preparePromptTrialImage(new File([], "sample.jpg")),
    ).resolves.toBe(image);
    expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 756, 252);
  } finally {
    getContext.mockRestore();
    toDataURL.mockRestore();
    vi.unstubAllGlobals();
  }
});

describe("提示词试跑", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(loadRemoteState).mockResolvedValue({
      settings: {
        multimodal: {
          enabled: true,
          endpoint: liveSearchRoot + "/multimodal",
          model: "preview-model",
        },
      },
    } as Awaited<ReturnType<typeof loadRemoteState>>);
  });

  it("将未保存的正文原样与单张图片送入当前模型，保留真实输出", async () => {
    vi.mocked(remoteRequest).mockResolvedValue({
      model: "preview-model",
      choices: [{ message: { content: "  原始输出\n" } }],
    });
    const draft = "  当前草稿\n描述图片";
    await expect(runPromptTemplateTrial(draft, image)).resolves.toMatchObject({
      output: "  原始输出\n",
      model: "preview-model",
    });
    expect(remoteRequest).toHaveBeenCalledWith(
      "POST",
      "/multimodal/v1/chat/completions",
      expect.objectContaining({
        model: "preview-model",
        messages: [
          {
            role: "user",
            content: [
              { type: "text", text: draft },
              { type: "image_url", image_url: { url: image } },
            ],
          },
        ],
      }),
      expect.any(Object),
    );
  });

  it("上游截断的内容不显示为成功", async () => {
    vi.mocked(remoteRequest).mockResolvedValue({
      model: "preview-model",
      choices: [{ finish_reason: "length", message: { content: "部分输出" } }],
    });
    await expect(runPromptTemplateTrial("描述图片", image)).rejects.toThrow(
      "未返回完整结果",
    );
  });

  it("工作流选择的模型与服务不一致时不发送提示词或图片", async () => {
    await expect(
      runPromptTemplateTrial("描述图片", image, "different-model"),
    ).rejects.toThrow("服务模型已变化");
    expect(remoteRequest).not.toHaveBeenCalled();
  });

  it("工作流保留选定模型的响应并拒绝其他模型的结果", async () => {
    vi.mocked(remoteRequest).mockResolvedValue({
      model: "preview-model",
      choices: [{ message: { content: "  描述结果\n" } }],
    });
    await expect(
      runPromptTemplateTrial("描述图片", image, "preview-model"),
    ).resolves.toMatchObject({
      model: "preview-model",
      output: "  描述结果\n",
    });
    vi.mocked(remoteRequest).mockResolvedValue({
      model: "different-model",
      choices: [{ message: { content: "来自另一个模型" } }],
    });
    await expect(
      runPromptTemplateTrial("描述图片", image, "preview-model"),
    ).rejects.toThrow();
  });
});
