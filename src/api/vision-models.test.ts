import { beforeEach, describe, expect, it, vi } from "vitest";

const { axiosGet, axiosPost } = vi.hoisted(() => ({
  axiosGet: vi.fn(),
  axiosPost: vi.fn(),
}));

vi.mock("axios", async (importOriginal) => {
  const actual = await importOriginal<typeof import("axios")>();
  return {
    ...actual,
    default: {
      ...actual.default,
      create: actual.default.create,
      get: axiosGet,
      post: axiosPost,
      isAxiosError: actual.default.isAxiosError,
    },
  };
});

import {
  DEMO_SAM3_ENDPOINT,
  DEMO_YOLOV10_ENDPOINT,
  detectVisionModelKind,
  runVisionModelInference,
  testVisionModelConnection,
} from "./vision-models";

describe("vision-models api", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("准确识别演示环境 YOLOv10 与 SAM3 接口地址", () => {
    expect(detectVisionModelKind(DEMO_YOLOV10_ENDPOINT)).toBe("yolov10");
    expect(
      detectVisionModelKind(
        "https://u619798-8bf2-18068a78.westb.seetacloud.com:8443/api/platform/yolov10/detect/",
      ),
    ).toBe("yolov10");
    expect(detectVisionModelKind(DEMO_SAM3_ENDPOINT)).toBe("sam3");
    expect(
      detectVisionModelKind("https://example.com/custom/detect"),
    ).toBeNull();
  });

  it("连通性探针在配置 apiKey 时附带 Bearer 头并校验业务响应码", async () => {
    axiosGet.mockResolvedValueOnce({
      data: {
        code: "0",
        data: {
          ok: true,
          model: "YOLOv10",
          revision: "yolov8s-worldv2.pt",
          device: "cuda",
          elapsedMs: 9,
        },
        message: "",
      },
    });

    const okResult = await testVisionModelConnection({
      kind: "yolov10",
      endpoint: DEMO_YOLOV10_ENDPOINT,
      apiKey: "tok-123",
    });
    expect(okResult).toMatchObject({
      ok: true,
      model: "YOLOv10",
      revision: "yolov8s-worldv2.pt",
      elapsedMs: 9,
    });
    expect(axiosGet).toHaveBeenCalledWith(
      "https://u619798-8bf2-18068a78.westb.seetacloud.com/api/platform/yolov10/health",
      expect.objectContaining({
        headers: { Authorization: "Bearer tok-123" },
      }),
    );

    axiosGet.mockResolvedValueOnce({
      data: { code: "SERVICE_ERROR", message: "推理服务未就绪" },
    });
    await expect(
      testVisionModelConnection({
        kind: "sam3",
        endpoint: DEMO_SAM3_ENDPOINT,
      }),
    ).rejects.toThrow("推理服务未就绪");
  });

  it("YOLOv10 推理格式化检测框列表并返回真实耗时", async () => {
    axiosPost.mockResolvedValueOnce({
      data: {
        code: "0",
        data: {
          model: "YOLOv10",
          width: 1920,
          height: 1080,
          count: 1,
          elapsedMs: 420,
          detections: [
            {
              id: "det-0",
              labelName: "person",
              score: 0.92,
              bbox: [100, 120, 300, 620],
            },
          ],
        },
        message: "",
      },
    });

    const file = new File(["img"], "sample.png", { type: "image/png" });
    const res = await runVisionModelInference({
      kind: "yolov10",
      endpoint: DEMO_YOLOV10_ENDPOINT,
      file,
      prompt: "person, car",
    });
    expect(res.model).toBe("YOLOv10");
    expect(res.elapsedMs).toBe(420);
    expect(res.targetCount).toBe(1);
    expect(res.imageSize).toEqual({ width: 1920, height: 1080 });
    const parsed = JSON.parse(res.output) as {
      objects: Array<{ labelName: string; bbox: number[]; score: number }>;
    };
    expect(parsed.objects[0]).toMatchObject({
      labelName: "person",
      bbox: [100, 120, 300, 620],
      score: 0.92,
    });
  });

  it("SAM3 推理透传遮罩预览图、类别摘要与分割多边形", async () => {
    axiosPost.mockResolvedValueOnce({
      data: {
        code: "0",
        data: {
          model: "SAM3",
          mode: "auto",
          width: 1280,
          height: 720,
          count: 2,
          elapsedMs: 1800,
          overlay: "data:image/jpeg;base64,/9j/mock",
          categories: [
            { id: "cat-0", label: "人", rawLabel: "person", count: 2 },
          ],
          detections: [
            {
              id: "mask-0",
              labelName: "person",
              bbox: [10, 20, 110, 220],
              area: 8000,
              segmentation: [[10, 20, 110, 20, 110, 220]],
            },
          ],
        },
        message: "",
      },
    });

    const file = new File(["img"], "seg.png", { type: "image/png" });
    const res = await runVisionModelInference({
      kind: "sam3",
      endpoint: DEMO_SAM3_ENDPOINT,
      file,
      apiKey: "secret-token",
    });
    expect(res.annotatedOverlayUrl).toBe("data:image/jpeg;base64,/9j/mock");
    expect(res.targetCount).toBe(2);
    expect(axiosPost).toHaveBeenCalledWith(
      DEMO_SAM3_ENDPOINT,
      expect.any(FormData),
      expect.objectContaining({
        headers: { Authorization: "Bearer secret-token" },
      }),
    );
  });
});
