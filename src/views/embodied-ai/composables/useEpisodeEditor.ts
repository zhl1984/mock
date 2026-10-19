import { computed, ref, type ComputedRef } from "vue";
import type {
  AnnotationEpisode,
  BoundingBox,
  ClipAnnotation,
  TaskSnapshot,
} from "../domain/model";
import {
  changeKeyframe,
  changeRange,
  confirmClip,
  createClip,
  editClip,
  splitClip,
} from "../domain/clips";
import { canSplitCandidate } from "../domain/candidateSegments";
import { orderedClips } from "../domain/timeline";
import { EpisodeHistory, type EpisodeEdit } from "../domain/history";

/**
 * 每个Episode维护独立会话历史，操作提交后整体替换标注集合。
 * 片段选择只存稳定ID，排序变化不会误选另一条；浏览状态不入历史。
 * 所有依赖源帧真实性的操作由页面在confirmed frame可用后调用。
 */
export function useEpisodeEditor(
  task: ComputedRef<TaskSnapshot | undefined>,
  episode: ComputedRef<AnnotationEpisode | undefined>,
  replace: (value: TaskSnapshot, immediate?: boolean) => void,
) {
  const selectedId = ref("");
  const targetId = ref("");
  const historyTick = ref(0);
  const histories = new Map<string, EpisodeHistory>();
  let editStart: EpisodeEdit | undefined;
  let editEpisode = "";
  const clips = computed(() => orderedClips(episode.value?.clips ?? []));
  const selected = computed(() =>
    clips.value.find((clip) => clip.id === selectedId.value),
  );
  const selectedIndex = computed(() =>
    clips.value.findIndex((clip) => clip.id === selectedId.value),
  );
  const canUndo = computed(() => {
    void historyTick.value;
    return histories.get(episode.value?.id ?? "")?.canUndo ?? false;
  });
  const canRedo = computed(() => {
    void historyTick.value;
    return histories.get(episode.value?.id ?? "")?.canRedo ?? false;
  });

  /** 一次表单聚焦至失焦合并为一步，保存仍可按1秒自动触发。 */
  function beginEdit(): void {
    if (!editStart && episode.value) {
      editStart = state();
      editEpisode = episode.value.id;
    }
  }
  /** 恢复选择时优先稳定ID；已删除实体选择相邻有效项。 */
  function state(): EpisodeEdit {
    return {
      clips: structuredClone(episode.value?.clips ?? []),
      selectedId: selectedId.value,
      splitFrames: [...(episode.value?.splitFrames ?? [])],
    };
  }
  /** 历史实例只在首次有效编辑时建立，不持久化媒体或全任务。 */
  function history(id: string): EpisodeHistory {
    if (!histories.has(id)) histories.set(id, new EpisodeHistory());
    return histories.get(id)!;
  }
  /** 结束文本事务；切Episode前也必须调用，防止跨Episode合并。 */
  function endEdit(): void {
    if (editStart && episode.value?.id === editEpisode)
      history(editEpisode).record(editStart, state());
    editStart = undefined;
    editEpisode = "";
    historyTick.value++;
  }
  /** 单次命令记录完整before/after；拖动只在释放时调用一次。 */
  function commit(
    nextClips: ClipAnnotation[],
    nextId = selectedId.value,
    immediate = false,
    splitFrames = episode.value?.splitFrames ?? [],
  ): void {
    if (!task.value || !episode.value) return;
    const before = state();
    const next = structuredClone(task.value);
    next.episodes.find((item) => item.id === episode.value!.id)!.clips =
      nextClips;
    next.episodes.find((item) => item.id === episode.value!.id)!.splitFrames = [
      ...splitFrames,
    ];
    selectedId.value = nextId;
    replace(next, immediate);
    if (!editStart) history(episode.value.id).record(before, state());
    historyTick.value++;
  }
  /** 属性更改与目标修改都必须撤销确认，不能由自动保存重新完成。 */
  function patch(
    patchValue: Parameters<typeof editClip>[1],
    immediate = false,
  ): void {
    if (!selected.value) return;
    const changed = editClip(selected.value, patchValue);
    commit(
      clips.value.map((clip) => (clip.id === changed.id ? changed : clip)),
      selectedId.value,
      immediate,
    );
  }
  /** I/O包含当前帧，同帧创建一帧片段，重叠仅作质量警告。 */
  function create(start: number, endInclusive: number): void {
    if (!episode.value) return;
    endEdit();
    const clip = createClip(
      start,
      endInclusive + 1,
      episode.value.media.frameTable,
    );
    commit([...clips.value, clip], clip.id);
  }
  /** 区间变化清理越界关键帧/框，释放时持久化。 */
  function range(id: string, start: number, end: number): void {
    if (!episode.value) return;
    endEdit();
    commit(
      clips.value.map((clip) =>
        clip.id === id
          ? changeRange(clip, start, end, episode.value!.media.frameTable)
          : clip,
      ),
      id,
      true,
    );
  }
  /** 拆分是一个历史事务，旧关键帧仅留在所属半段。 */
  function split(frame: number): void {
    if (!selected.value || !episode.value) return;
    endEdit();
    const children = splitClip(
      selected.value,
      frame,
      episode.value.media.frameTable,
    );
    commit(
      clips.value.flatMap((clip) =>
        clip.id === selectedId.value ? children : [clip],
      ),
      children[0].id,
      true,
    );
  }
  /** 未建动作也可切分，边界与标注一起进入本地保存和撤销历史。 */
  function splitCandidate(frame: number): void {
    if (!episode.value || !canSplitCandidate(episode.value, frame)) return;
    endEdit();
    const cuts = [...(episode.value.splitFrames ?? []), frame].sort(
      (a, b) => a - b,
    );
    commit(clips.value, "", true, cuts);
  }
  /** 删除后选择原位置的相邻项，零片段进入空态。 */
  function remove(): void {
    endEdit();
    const next = clips.value.filter((clip) => clip.id !== selectedId.value);
    commit(
      next,
      next[Math.min(selectedIndex.value, next.length - 1)]?.id ?? "",
      true,
    );
  }
  /** 只有显式保存才确认版本，媒体就绪由页面保证。 */
  function confirm(): void {
    if (!selected.value || !episode.value || !task.value) return;
    endEdit();
    const value = confirmClip(
      selected.value,
      episode.value.media.frameTable,
      task.value.task.config,
    );
    commit(
      clips.value.map((clip) => (clip.id === value.id ? value : clip)),
      value.id,
      true,
    );
  }
  /** 关键帧切换已在UI确认后执行；旧框清除且操作可撤销。 */
  function keyframe(index: number): void {
    if (!selected.value || !episode.value) return;
    endEdit();
    const value = changeKeyframe(
      selected.value,
      index,
      episode.value.media.frameTable,
    );
    commit(clips.value.map((clip) => (clip.id === value.id ? value : clip)));
  }
  /** 新目标没有虚构框，必须在当前关键帧实际绘制。 */
  function addTarget(): void {
    if (!selected.value) return;
    endEdit();
    targetId.value = crypto.randomUUID();
    patch({
      targetMode: "objects",
      targets: [
        ...selected.value.targets,
        { id: targetId.value, name: "", classValue: "", bbox: null },
      ],
    });
  }
  /** 删除框只改bbox；删除目标整条移除，但不会自动声明none。 */
  function deleteTarget(id: string, boxOnly = false): void {
    if (!selected.value) return;
    endEdit();
    patch({
      targets: boxOnly
        ? selected.value.targets.map((target) =>
            target.id === id ? { ...target, bbox: null } : target,
          )
        : selected.value.targets.filter((target) => target.id !== id),
    });
    if (!boxOnly && targetId.value === id)
      targetId.value = selected.value?.targets[0]?.id ?? "";
  }
  /** 完成一次拖动后仅更新选中目标，其他同类/重叠框保持不变。 */
  function box(id: string, bbox: BoundingBox): void {
    if (!selected.value) return;
    endEdit();
    patch(
      {
        targets: selected.value.targets.map((target) =>
          target.id === id ? { ...target, bbox: [...bbox] } : target,
        ),
      },
      true,
    );
  }
  /** 撤销恢复完整业务实体；replace会递增存储revision。 */
  function restore(redo = false): void {
    endEdit();
    if (!episode.value || !task.value) return;
    const entry = redo
      ? history(episode.value.id).redo()
      : history(episode.value.id).undo();
    if (!entry) return;
    const next = structuredClone(task.value);
    next.episodes.find((item) => item.id === episode.value!.id)!.clips =
      entry.clips;
    next.episodes.find((item) => item.id === episode.value!.id)!.splitFrames = [
      ...(entry.splitFrames ?? []),
    ];
    selectedId.value = entry.selectedId;
    replace(next);
    historyTick.value++;
  }
  /** 成功配置/数据替换形成历史边界，失败和取消不调用。 */
  function clear(ids: string[]): void {
    ids.forEach((id) => histories.delete(id));
    historyTick.value++;
  }
  return {
    selectedId,
    targetId,
    clips,
    selected,
    selectedIndex,
    canUndo,
    canRedo,
    beginEdit,
    endEdit,
    patch,
    create,
    range,
    split,
    splitCandidate,
    remove,
    confirm,
    keyframe,
    addTarget,
    deleteTarget,
    box,
    restore,
    clear,
  };
}
