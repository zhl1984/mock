import { computed, shallowRef, ref } from "vue";
import { describe, expect, it } from "vitest";
import { snapshot, completeDraft } from "../domain/fixtures.test-helper";
import { useEpisodeEditor } from "./useEpisodeEditor";
import type { TaskSnapshot, BoundingBox } from "../domain/model";

/** 用真实领域命令驱动编辑器，模拟页面整体替换而非镜像内部历史实现。 */
function setup() {
  const value = shallowRef(snapshot());
  value.value.episodes[0]!.clips = [completeDraft()];
  const id = ref("episode-a");
  const task = computed(() => value.value);
  const episode = computed(() =>
    value.value.episodes.find((item) => item.id === id.value),
  );
  let writes = 0;
  const editor = useEpisodeEditor(task, episode, (next: TaskSnapshot) => {
    writes++;
    value.value = {
      ...next,
      task: { ...next.task, revision: value.value.task.revision + 1 },
    };
  });
  editor.selectedId.value = "clip-a";
  return { value, id, editor, writes: () => writes };
}
describe("episode editor integration", () => {
  it("stores a reactive pointer preview once and undo restores all other targets", () => {
    const { editor, value, writes } = setup();
    const original = structuredClone(editor.selected.value!);
    const preview = ref<BoundingBox>([0.3, 0.4, 0.2, 0.2]);
    editor.box("clip-a-target-1", preview.value);
    expect(writes()).toBe(1);
    expect(editor.selected.value!.targets[1]).toEqual(original.targets[1]);
    expect(editor.selected.value!.targets[0]!.bbox).toEqual(preview.value);
    editor.restore();
    expect(editor.selected.value).toEqual(original);
    expect(value.value.task.revision).toBe(2);
    editor.restore(true);
    expect(editor.selected.value!.targets[0]!.bbox).toEqual(preview.value);
  });
  it("coalesces text edits, preserves episode histories, and clears redo on a new edit", () => {
    const { editor, id } = setup();
    editor.beginEdit();
    editor.patch({ reasoning: "a" });
    editor.patch({ reasoning: "ab" });
    editor.endEdit();
    id.value = "episode-b";
    editor.create(0, 0);
    expect(editor.clips.value).toHaveLength(1);
    editor.restore();
    expect(editor.clips.value).toHaveLength(0);
    id.value = "episode-a";
    editor.selectedId.value = "clip-a";
    editor.restore();
    expect(editor.selected.value!.reasoning).toBe("pick the cup");
    editor.patch({ reasoning: "new branch" });
    expect(editor.canRedo.value).toBe(false);
  });
  it("only explicit confirmation completes a clip and unchanged range keeps confirmation", () => {
    const { editor } = setup();
    expect(editor.selected.value!.confirmedRevision).toBeNull();
    editor.confirm();
    const confirmed = editor.selected.value!.confirmedRevision;
    editor.range("clip-a", 10, 30);
    expect(editor.selected.value!.confirmedRevision).toBe(confirmed);
    editor.patch({ reasoning: "changed" });
    expect(editor.selected.value!.confirmedRevision).toBeNull();
    editor.restore();
    expect(editor.selected.value!.confirmedRevision).toBe(confirmed);
  });
});

describe("split before creating annotation", () => {
  it("persists cuts without clips, creates only the chosen segment and supports undo/redo", () => {
    const { editor, id, value } = setup();
    id.value = "episode-b";
    editor.selectedId.value = "";
    editor.splitCandidate(10);
    editor.splitCandidate(25);
    expect(editor.clips.value).toHaveLength(0);
    expect(value.value.episodes[1]!.splitFrames).toEqual([10, 25]);
    editor.create(10, 24);
    expect(editor.selected.value).toMatchObject({
      startFrame: 10,
      endFrameExclusive: 25,
      confirmedRevision: null,
    });
    editor.restore();
    expect(editor.clips.value).toHaveLength(0);
    expect(value.value.episodes[1]!.splitFrames).toEqual([10, 25]);
    editor.restore();
    expect(value.value.episodes[1]!.splitFrames).toEqual([10]);
    editor.restore(true);
    editor.restore(true);
    expect(editor.clips.value).toHaveLength(1);
    expect(value.value.episodes[0]!.splitFrames).toBeUndefined();
  });
  it("does not record invalid cuts or split inside existing annotations", () => {
    const { editor, writes } = setup();
    for (const frame of [0, 10, 20, 30, 40, -1, 2.5])
      editor.splitCandidate(frame);
    expect(writes()).toBe(0);
    editor.splitCandidate(5);
    expect(writes()).toBe(1);
    editor.splitCandidate(5);
    expect(writes()).toBe(1);
  });
});
