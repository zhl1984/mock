import { effectScope, ref } from "vue";
import { describe, expect, it, vi } from "vitest";
import { useScrubSeek } from "./useScrubSeek";

/** 手动完成解码，模拟拖动输入快于源帧解码。 */
function deferred() {
  let resolve!: () => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<void>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}
/** 独立作用域覆盖会话切换及卸载清理。 */
function setup() {
  const source = ref<unknown>({ id: "A" });
  const operations: ReturnType<typeof deferred>[] = [];
  const seek = vi.fn(() => {
    const operation = deferred();
    operations.push(operation);
    return operation.promise;
  });
  const scope = effectScope();
  const state = scope.run(() => useScrubSeek(source, seek))!;
  return { source, operations, seek, scope, ...state };
}
describe("timeline scrub seeking", () => {
  it("previews immediately and decodes only the first and latest requested frames", async () => {
    const s = setup();
    const finished = s.request(1);
    for (let frame = 2; frame <= 100; frame++) await s.request(frame);
    expect(s.previewFrame.value).toBe(100);
    expect(s.seek.mock.calls).toEqual([[1]]);
    s.operations[0]!.resolve();
    await Promise.resolve();
    expect(s.seek.mock.calls).toEqual([[1], [100]]);
    s.operations[1]!.resolve();
    await finished;
    expect(s.previewFrame.value).toBeUndefined();
    s.scope.stop();
  });
  it("does not decode repeated input for the same source frame", async () => {
    const s = setup();
    const finished = s.request(8);
    await s.request(8);
    s.operations[0]!.resolve();
    await finished;
    expect(s.seek).toHaveBeenCalledTimes(1);
    s.scope.stop();
  });
  it("drops stale pending frames across a media switch without clearing the new preview", async () => {
    const s = setup();
    const old = s.request(10);
    await s.request(20);
    s.source.value = { id: "B" };
    expect(s.previewFrame.value).toBeUndefined();
    const current = s.request(30);
    s.operations[0]!.resolve();
    await old;
    expect(s.previewFrame.value).toBe(30);
    expect(s.seek.mock.calls).toEqual([[10], [30]]);
    s.operations[1]!.resolve();
    await current;
    s.scope.stop();
  });
  it("clears failed previews, reports the failure, and allows retry", async () => {
    const s = setup();
    const result = s.request(5);
    const check = expect(result).rejects.toThrow("decode failed");
    await s.request(6);
    s.operations[0]!.reject(new Error("decode failed"));
    await check;
    expect(s.previewFrame.value).toBeUndefined();
    const retry = s.request(7);
    s.operations[1]!.resolve();
    await retry;
    expect(s.seek.mock.calls).toEqual([[5], [7]]);
    s.scope.stop();
  });
  it("drops pending work on disposal and ignores absent media", async () => {
    const s = setup();
    s.source.value = undefined;
    await s.request(1);
    expect(s.seek).not.toHaveBeenCalled();
    s.source.value = {};
    const result = s.request(2);
    await s.request(3);
    s.scope.stop();
    s.operations[0]!.resolve();
    await result;
    expect(s.seek.mock.calls).toEqual([[2]]);
    expect(s.previewFrame.value).toBeUndefined();
  });
});
