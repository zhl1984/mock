import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const llm = vi.hoisted(() => ({
  getLlmProject: vi.fn(),
  getLlmWorkbenchContext: vi.fn(),
}));
vi.mock("./llm-image-project", () => llm);

let api: typeof import("./image-annotation-workbench");
const images: Array<{ src: string; onload: () => void; onerror: () => void }> =
  [];

beforeEach(async () => {
  vi.resetModules();
  vi.resetAllMocks();
  images.splice(0);
  // 手动控制图片完成事件，验证加载完成前不能提前标记帧可用。
  vi.stubGlobal(
    "Image",
    class {
      src = "";
      onload = () => {};
      onerror = () => {};
      constructor() {
        images.push(this);
      }
    },
  );
  api = await import("./image-annotation-workbench");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.doUnmock("./image-annotation-samples");
});

describe("大模型试标图片", () => {
  it.each([
    [
      "/src/assets/image-annotation-samples/sample-1.png",
      "/assets/sample-1.C4T6.png",
    ],
    ["/files/a.png?token=test", "/api/files/a.png?token=test"],
    [
      "https://images.example.test/a.png?token=test",
      "https://images.example.test/a.png?token=test",
    ],
  ])("用可访问地址加载 %s，失败后可重试", async (storedUrl, expectedUrl) => {
    vi.stubEnv("VITE_API_BASE_URL", "/api");
    vi.resetModules();
    vi.doMock("./image-annotation-samples", () => ({
      IMAGE_ANNOTATION_SAMPLES: [
        { id: "sample-1", imageUrl: "/assets/sample-1.C4T6.png" },
      ],
    }));
    api = await import("./image-annotation-workbench");
    llm.getLlmProject.mockResolvedValue({});
    llm.getLlmWorkbenchContext.mockResolvedValue({
      sample: {
        id: "9200100",
        name: "a.png",
        imageUrl: storedUrl,
        imageWidth: 2560,
        imageHeight: 1440,
      },
    });
    const context = { projectId: "PJLOCAL9010", taskId: "trial" };
    const failure = expect(
      api.loadAnnotationFrame("9200100", 1, context),
    ).rejects.toThrow("Sample image failed to load");
    await vi.waitFor(() => expect(images).toHaveLength(1));
    images[0]!.onerror();
    await failure;

    const retry = api.loadAnnotationFrame("9200100", 1, context);
    await vi.waitFor(() => expect(images).toHaveLength(2));
    images[1]!.onload();
    await expect(retry).resolves.toMatchObject({
      sampleId: "9200100",
      imageUrl: expectedUrl,
      imageWidth: 2560,
      imageHeight: 1440,
    });
    expect(images.map(({ src }) => src)).toEqual([expectedUrl, expectedUrl]);
    expect(llm.getLlmWorkbenchContext).toHaveBeenLastCalledWith(
      "PJLOCAL9010",
      "trial",
      "9200100",
    );
  });
});

describe("2D 内置样本图片", () => {
  it("二十个样本使用各自的项目资源，等待图片加载且不伪造静态底图位移", async () => {
    const urls = new Set<string>();
    for (let index = 0; index < 20; index++) {
      const request = api.loadAnnotationFrame(`sample-${index + 1}`, 1);
      const image = images[index]!;
      expect(image.src).toContain(`sample-${index + 1}.png`);
      expect(image.src).not.toMatch(/file:|[A-Z]:[\\/]/);
      image.onload();
      const resource = await request;
      expect(resource.imageWidth).toBe(2560);
      expect(resource.imageHeight).toBe(1440);
      expect(resource.sceneOffset).toBe(0);
      urls.add(resource.imageUrl!);
    }
    expect(urls.size).toBe(20);
  });

  it("同一样本的各帧复用加载请求，图片失败后可以重试", async () => {
    const first = api.loadAnnotationFrame("sample-1", 1);
    const second = api.loadAnnotationFrame("sample-1", 2);
    expect(images).toHaveLength(1);
    images[0]!.onload();
    expect((await first).imageUrl).toBe((await second).imageUrl);
    const failed = api.loadAnnotationFrame("sample-2", 1);
    const failure = expect(failed).rejects.toThrow(
      "Sample image failed to load",
    );
    images[1]!.onerror();
    await failure;
    const retry = api.loadAnnotationFrame("sample-2", 1);
    expect(images).toHaveLength(3);
    images[2]!.onload();
    expect((await retry).sampleId).toBe("sample-2");
  });

  it("无效样本或帧不触发图片加载", async () => {
    await expect(api.loadAnnotationFrame("missing", 1)).rejects.toThrow();
    await expect(api.loadAnnotationFrame("sample-1", 0)).rejects.toThrow();
    expect(images).toHaveLength(0);
  });
});
