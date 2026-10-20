import { createApp, ref } from "vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import { loadAnnotationFrame } from "@/api/image-annotation-workbench";
import { useAnnotationFrames } from "./useAnnotationFrames";
import type { AnnotationFrameResource } from "./types";

vi.mock("@/api/image-annotation-workbench", () => ({
  loadAnnotationFrame: vi.fn(),
}));
const mountedApps: Array<() => void> = [];
const requests: Array<{
  sample: string;
  frame: number;
  resolve: (resource: AnnotationFrameResource) => void;
  reject: (error: Error) => void;
}> = [];
afterEach(() => {
  mountedApps.splice(0).forEach((unmount) => unmount());
  requests.splice(0);
  vi.mocked(loadAnnotationFrame).mockReset();
  document.body.innerHTML = "";
});

/** 手动完成资源请求，验证异步期间不会提前标记加载或跨样本写入。 */
function mountFrames(totalFrames = 4) {
  vi.mocked(loadAnnotationFrame).mockImplementation(
    (sample, frame) =>
      new Promise((resolve, reject) => {
        requests.push({ sample, frame, resolve, reject });
      }),
  );
  const sampleId = ref("sample-1");
  let state!: ReturnType<typeof useAnnotationFrames>;
  const container = document.createElement("div");
  document.body.append(container);
  const app = createApp({
    setup() {
      state = useAnnotationFrames(sampleId, totalFrames);
      return () => null;
    },
  });
  app.mount(container);
  const unmount = () => app.unmount();
  mountedApps.push(unmount);
  return { state, sampleId, unmount };
}

/** 刷新请求完成后的自动加载链，不依赖真实计时器。 */
async function finish(index: number) {
  const request = requests[index];
  request.resolve({
    sampleId: request.sample,
    frame: request.frame,
    sceneOffset: request.frame - 1,
  });
  for (let index = 0; index < 8; index++) await Promise.resolve();
}

describe("useAnnotationFrames", () => {
  it("首帧自动请求，切帧按需加载且缓存不重复请求", async () => {
    const { state } = mountFrames();
    expect(state.autoLoad.value).toBe(false);
    expect(state.loading.value).toBe(true);
    expect(state.loadedFrames.value).toEqual([]);
    expect(requests.map((item) => item.frame)).toEqual([1]);
    await finish(0);
    expect(state.loadedFrames.value).toEqual([1]);
    state.moveToFrame(3);
    expect(state.currentFrame.value).toBe(3);
    expect(state.loading.value).toBe(true);
    state.moveToFrame(3);
    expect(requests).toHaveLength(2);
    await finish(1);
    state.moveToFrame(1);
    expect(state.loading.value).toBe(false);
    expect(requests).toHaveLength(2);
  });

  it("自动加载从首帧按顺序执行并复用在途请求，关闭后停止调度", async () => {
    const { state } = mountFrames();
    state.autoLoad.value = true;
    expect(requests.map((item) => item.frame)).toEqual([1]);
    await finish(0);
    expect(requests.map((item) => item.frame)).toEqual([1, 2]);
    await finish(1);
    expect(requests.map((item) => item.frame)).toEqual([1, 2, 3]);
    state.autoLoad.value = false;
    await finish(2);
    expect(requests).toHaveLength(3);
    state.autoLoad.value = true;
    for (let index = 0; index < 12; index++) await Promise.resolve();
    expect(requests.map((item) => item.frame)).toEqual([1, 2, 3, 4]);
    await finish(3);
    expect(state.loadedFrames.value).toEqual([1, 2, 3, 4]);
    expect(state.currentFrame.value).toBe(1);
  });

  it("失败帧不标记加载，同帧点击可重试", async () => {
    const { state } = mountFrames();
    requests[0].reject(new Error("network"));
    for (let index = 0; index < 8; index++) await Promise.resolve();
    expect(state.failed.value).toBe(true);
    expect(state.loadedFrames.value).toEqual([]);
    state.moveToFrame(1);
    expect(state.failed.value).toBe(false);
    await finish(1);
    expect(state.loadedFrames.value).toEqual([1]);
    expect(state.loading.value).toBe(false);
  });

  it("换样本及卸载后忽略旧响应，自动加载不会继续旧样本", async () => {
    const { state, sampleId, unmount } = mountFrames();
    state.autoLoad.value = true;
    sampleId.value = "sample-2";
    expect(requests.map((item) => item.sample)).toEqual([
      "sample-1",
      "sample-2",
    ]);
    await finish(0);
    expect(state.loadedFrames.value).toEqual([]);
    await finish(1);
    expect(state.resource.value?.sampleId).toBe("sample-2");
    expect(requests[2]).toMatchObject({ sample: "sample-2", frame: 2 });
    mountedApps.pop();
    unmount();
    await finish(2);
    expect(requests).toHaveLength(3);
    expect(state.loadedFrames.value).toEqual([1]);
  });
});
