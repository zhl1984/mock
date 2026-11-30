import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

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
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("2D 内置样本图片", () => {
  it("缓存图片仍逐帧等待准备时间，第100帧共用底图且无位移", async () => {
    vi.useFakeTimers();
    let completed = false;
    const first = api.loadAnnotationFrame("sample-1", 1).then((resource) => {
      completed = true;
      return resource;
    });
    images[0]!.onload();
    await vi.advanceTimersByTimeAsync(99);
    expect(completed).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    const source = await first;
    completed = false;
    const last = api.loadAnnotationFrame("sample-1", 100).then((resource) => {
      completed = true;
      return resource;
    });
    await vi.advanceTimersByTimeAsync(99);
    expect(completed).toBe(false);
    expect(images).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(await last).toMatchObject({
      frame: 100,
      imageUrl: source.imageUrl,
      sceneOffset: 0,
    });
  });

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
