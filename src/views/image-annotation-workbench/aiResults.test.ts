import { effectScope, ref } from "vue";
import { describe, expect, it } from "vitest";
import { useAnnotationSequence } from "./useAnnotationSequence";
import type { ImageAnnotationResult } from "./types";
import { encodeMask, maskBounds } from "./mask";

/** 模拟返回同类两个框，便于确认新身份、序号与撤回的原子性。 */
function detection(): Omit<ImageAnnotationResult, "id" | "order"> {
  return {
    label: "小轿车",
    x: 10,
    y: 20,
    width: 20,
    height: 20,
    visible: true,
    isAiSuggestion: true,
    shape: "rectangle",
  };
}
describe("AI 标注结果整批写入", () => {
  it("分割遵循后画覆盖，仅覆盖当前帧且可以整批撤回", () => {
    const scope = effectScope();
    try {
      scope.run(() => {
        const frame = ref(1);
        const state = useAnnotationSequence(ref("sample-1"), frame);
        const mask = encodeMask(new Uint8Array(100).fill(1), 10, 10);
        const input = {
          ...detection(),
          ...maskBounds(mask)!,
          shape: "mask" as const,
          mask,
        };
        const original = state.createResult(input)!;
        frame.value = 2;
        state.createResult(input);
        const before = state.sequence.value;
        const count = state.history.value.length;
        const created = state.addAiResults([input]);
        expect(state.history.value).toHaveLength(count + 1);
        expect(
          state.results.value
            .filter((result) => result.shape === "mask")
            .map((result) => result.id),
        ).toEqual([created[0]!.id]);
        expect(
          state.sequence.value.tracks.find((track) => track.id === original.id)
            ?.keyframes[1],
        ).toEqual(original);
        expect(
          state.sequence.value.tracks.find((track) => track.id === original.id)
            ?.keyframes[2],
        ).toBeUndefined();
        state.undo();
        expect(state.sequence.value).toEqual(before);
      });
    } finally {
      scope.stop();
    }
  });
  it("保留原对象和其他帧，忽略当前选中轨迹，并一次撤回/恢复整批结果", () => {
    const scope = effectScope();
    try {
      scope.run(() => {
        const frame = ref(1);
        const state = useAnnotationSequence(ref("sample-1"), frame);
        const original = state.createResult({
          ...detection(),
          isAiSuggestion: false,
        })!;
        frame.value = 2;
        const before = state.sequence.value;
        const historyCount = state.history.value.length;
        const created = state.addAiResults([detection(), detection()]);
        expect(new Set(created.map((result) => result.id)).size).toBe(2);
        expect(
          created.every(
            (result) => result.id !== original.id && result.isAiSuggestion,
          ),
        ).toBe(true);
        expect(created.map((result) => result.order)).toEqual([2, 3]);
        expect(
          state.sequence.value.tracks.find((track) => track.id === original.id),
        ).toBe(before.tracks[0]);
        expect(state.history.value).toHaveLength(historyCount + 1);
        expect(
          created.every(
            (result) =>
              state.sequence.value.tracks.find(
                (track) => track.id === result.id,
              )?.keyframes[2],
          ),
        ).toBe(true);
        state.undo();
        expect(state.sequence.value).toEqual(before);
        state.redo();
        expect(
          state.results.value.filter((result) => !result.isGlobalTag),
        ).toHaveLength(2);
        const historyAfter = state.history.value.length;
        state.addAiResults([]);
        expect(state.history.value).toHaveLength(historyAfter);
      });
    } finally {
      scope.stop();
    }
  });
});
