import { createApp, h, nextTick, ref } from "vue";
import { afterEach, expect, it, vi } from "vitest";
import { useRerankScan, RERANK_SCAN_DURATION } from "./useRerankScan";

let dispose = () => {};
afterEach(() => {
  dispose();
  vi.useRealTimers();
});

/** 只驱动视觉生命周期，服务进度与筛选结果保持独立。 */
function mount() {
  vi.useFakeTimers();
  const ids = ref(["a", "b"]);
  const active = ref<string | null>("a");
  const scope = ref("query-1");
  let scan!: ReturnType<typeof useRerankScan>;
  const app = createApp({
    setup() {
      scan = useRerankScan(ids, active, scope);
      return () => h("div");
    },
  });
  app.mount(document.createElement("div"));
  dispose = () => app.unmount();
  return { ids, active, scope, scan };
}

it("finishes the previous pass while the next image starts, including removed results", async () => {
  const { ids, active, scan } = mount();
  await vi.advanceTimersByTimeAsync(400);
  ids.value = ["b"];
  active.value = "b";
  await nextTick();
  expect(scan.scanningIds.value).toEqual(["a", "b"]);
  expect(scan.displayIds.value).toEqual(["a", "b"]);
  await vi.advanceTimersByTimeAsync(RERANK_SCAN_DURATION - 400);
  expect(scan.scanningIds.value).toEqual(["b"]);
  expect(scan.displayIds.value).toEqual(["b"]);
  active.value = null;
  ids.value = [];
  await nextTick();
  expect(scan.displayIds.value).toEqual(["b"]);
  await vi.advanceTimersByTimeAsync(400);
  expect(scan.scanningIds.value).toEqual([]);
  expect(scan.displayIds.value).toEqual([]);
});

it("keeps an active scan looping and clears old effects on scope change and unmount", async () => {
  const { ids, active, scope, scan } = mount();
  await vi.advanceTimersByTimeAsync(RERANK_SCAN_DURATION * 2);
  expect(scan.scanningIds.value).toEqual(["a"]);
  ids.value = ["b"];
  active.value = null;
  scope.value = "query-2";
  await nextTick();
  expect(scan.scanningIds.value).toEqual([]);
  expect(scan.displayIds.value).toEqual(["b"]);
  expect(vi.getTimerCount()).toBe(0);
  active.value = "b";
  await nextTick();
  dispose();
  expect(vi.getTimerCount()).toBe(0);
});
