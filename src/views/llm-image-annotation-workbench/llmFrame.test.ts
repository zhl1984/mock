import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadLlmAnnotationFrame } from "@/api/llm-image-annotation-workbench";
import { getLlmProject, getLlmWorkbenchContext } from "@/api/llm-image-project";
import type { LlmWorkbenchContext } from "@/api/llm-image-project/types";

vi.mock("@/api/llm-image-project", () => ({
  getLlmProject: vi.fn(),
  getLlmWorkbenchContext: vi.fn(),
}));
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("VITE_API_BASE_URL", "/api");
  // 仅隔离图片解码，API仍需解析任务及真实样本身份。
  vi.stubGlobal(
    "Image",
    class {
      onload?: () => void;
      set src(_value: string) {
        this.onload?.();
      }
    },
  );
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("LLM frame resources", () => {
  it("使用任务样本的原图尺寸与文件引用，不复用内置演示样本", async () => {
    vi.mocked(getLlmProject).mockResolvedValue(
      {} as LlmWorkbenchContext["project"],
    );
    vi.mocked(getLlmWorkbenchContext).mockResolvedValue({
      sample: {
        id: "actual-frame-17",
        name: "video-17.png",
        imageUrl: "/dataset/frame17.png",
        imageWidth: 1920,
        imageHeight: 1080,
      },
    } as LlmWorkbenchContext);
    const resource = await loadLlmAnnotationFrame("actual-frame-17", 1, {
      projectId: "PJ-new",
      taskId: "review-2",
    });
    expect(resource).toMatchObject({
      sampleId: "actual-frame-17",
      imageUrl: "/api/dataset/frame17.png",
      imageWidth: 1920,
      imageHeight: 1080,
      imageName: "video-17.png",
    });
    expect(getLlmWorkbenchContext).toHaveBeenCalledWith(
      "PJ-new",
      "review-2",
      "actual-frame-17",
    );
  });

  it("抽样帧不伪造额外时间轴帧，不存在的任务不回退演示图片", async () => {
    vi.mocked(getLlmProject).mockResolvedValue(
      {} as LlmWorkbenchContext["project"],
    );
    await expect(
      loadLlmAnnotationFrame("sample-1", 2, {
        projectId: "PJ-new",
        taskId: "review-2",
      }),
    ).rejects.toThrow();
    vi.mocked(getLlmWorkbenchContext).mockRejectedValue(
      new Error("missing task"),
    );
    await expect(
      loadLlmAnnotationFrame("sample-1", 1, {
        projectId: "PJ-new",
        taskId: "missing",
      }),
    ).rejects.toThrow("missing task");
  });
});
