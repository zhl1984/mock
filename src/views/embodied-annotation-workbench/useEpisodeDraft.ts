import { computed, ref, shallowRef } from "vue";
import { i18n } from "@/locales";
import {
  loadEmbodiedEpisode,
  saveEmbodiedEpisode,
  submitEmbodiedEpisode,
} from "@/api/embodied-annotation-workbench";
import type {
  ActionSegment,
  EmbodiedEpisode,
  EpisodeSnapshot,
  WorkbenchContext,
} from "@/api/embodied-annotation-workbench/types";
import { validateEpisode } from "@/api/embodied-annotation-workbench/validation";

/** 管理一个样本的不可变草稿、历史记录及保存边界，面板只通过操作方法修改。 */
export function useEpisodeDraft() {
  const snapshot = shallowRef<EpisodeSnapshot | null>(null);
  const context = shallowRef<WorkbenchContext | null>(null);
  const baseline = ref("");
  const error = ref("");
  const saveState = ref<"idle" | "saving" | "saved" | "error">("idle");
  const saving = ref(false);
  const submitting = ref(false);
  const past = shallowRef<EmbodiedEpisode[]>([]);
  const future = shallowRef<EmbodiedEpisode[]>([]);
  const locked = computed(
    () => submitting.value || snapshot.value?.episode.qualityState === "质检中",
  );
  const dirty = computed(
    () =>
      !!snapshot.value &&
      JSON.stringify(snapshot.value.episode) !== baseline.value,
  );
  const canUndo = computed(() => !locked.value && past.value.length > 0);
  const canRedo = computed(() => !locked.value && future.value.length > 0);
  const issues = computed(() =>
    snapshot.value ? validateEpisode(snapshot.value.episode) : [],
  );

  /** 切换样本不得覆盖脏草稿，调用方先确认保存再重新加载。 */
  async function load(next: WorkbenchContext): Promise<boolean> {
    if (dirty.value || saving.value) return false;
    try {
      const loaded = await loadEmbodiedEpisode(next);
      snapshot.value = loaded;
      context.value = next;
      baseline.value = JSON.stringify(loaded.episode);
      past.value = [];
      future.value = [];
      error.value = "";
      saveState.value = loaded.savedAt ? "saved" : "idle";
      return true;
    } catch (cause) {
      error.value =
        cause instanceof Error
          ? cause.message
          : i18n.global.t("embodiedWorkbench.loadFailed");
      return false;
    }
  }

  /** 单次业务修改记录为一个撤销步骤，提交锁定后拒绝任何变更。 */
  function change(mutate: (episode: EmbodiedEpisode) => void): void {
    if (!snapshot.value || locked.value) return;
    const episode = structuredClone(snapshot.value.episode);
    mutate(episode);
    if (JSON.stringify(episode) === JSON.stringify(snapshot.value.episode))
      return;
    past.value = [...past.value.slice(-99), snapshot.value.episode];
    future.value = [];
    snapshot.value = { ...snapshot.value, episode };
    if (!saving.value) saveState.value = "idle";
  }

  /** 起止时间始终落在视频内，且保留至少 1 毫秒动作范围。 */
  function updateAction(id: string, patch: Partial<ActionSegment>): void {
    change((episode) => {
      const action = episode.actions.find((item) => item.id === id);
      if (!action) return;
      const next = { ...action, ...patch };
      next.endMs = Math.max(
        1,
        Math.min(episode.durationMs, Math.round(next.endMs)),
      );
      next.startMs = Math.max(
        0,
        Math.min(next.endMs - 1, Math.round(next.startMs)),
      );
      episode.actions = episode.actions.map((item) =>
        item.id === id ? next : item,
      );
    });
  }

  /** 生成不重复的动作编号，删除旧动作后新增也不会出现重复编号。 */
  function nextCode(episode: EmbodiedEpisode): string {
    const max = Math.max(
      0,
      ...episode.actions.map((action) => Number(action.code.slice(1)) || 0),
    );
    return `A${String(max + 1).padStart(2, "0")}`;
  }

  /** 在当前时间新增可编辑片段，视频末尾自动留出一个有效范围。 */
  function addAction(atMs: number): string {
    const id = `action-${crypto.randomUUID()}`;
    change((episode) => {
      const startMs = Math.max(
        0,
        Math.min(episode.durationMs - 1, Math.round(atMs)),
      );
      episode.actions.push({
        id,
        code: nextCode(episode),
        label: i18n.global.t("embodiedWorkbench.newAction"),
        actor: "双手",
        phase: "接近",
        startMs,
        endMs: Math.min(episode.durationMs, startMs + 800),
        result: "进行中",
        visibility: "清晰",
        confidence: 80,
        description: "",
        observableFact: "",
        inference: "",
        targetIds: episode.targets[0] ? [episode.targets[0].id] : [],
        events: [],
        status: "编辑中",
        issues: [],
      });
    });
    return id;
  }

  /** 深复制片段及嵌套事件，复制品与原片段独立编辑。 */
  function duplicateAction(id: string): string | undefined {
    const copyId = `action-${crypto.randomUUID()}`;
    let created = false;
    change((episode) => {
      const action = episode.actions.find((item) => item.id === id);
      if (!action) return;
      const copy = structuredClone(action);
      copy.id = copyId;
      copy.code = nextCode(episode);
      copy.label += i18n.global.t("embodiedWorkbench.copySuffix");
      copy.status = "编辑中";
      copy.issues = [];
      copy.events = copy.events.map((event) => ({
        ...event,
        id: `event-${crypto.randomUUID()}`,
      }));
      episode.actions.push(copy);
      created = true;
    });
    return created ? copyId : undefined;
  }

  /** 删除指定片段，空列表是有效草稿，不自动恢复种子动作。 */
  function removeAction(id: string): void {
    change((episode) => {
      episode.actions = episode.actions.filter((action) => action.id !== id);
    });
  }

  /** 撤销只恢复业务内容，保存时间仍代表最近实际写入。 */
  function undo(): void {
    if (!snapshot.value || !canUndo.value) return;
    const previous = past.value[past.value.length - 1]!;
    future.value = [...future.value, snapshot.value.episode];
    past.value = past.value.slice(0, -1);
    snapshot.value = { ...snapshot.value, episode: previous };
  }

  /** 重做恢复真实草稿；新编辑会清空重做路径。 */
  function redo(): void {
    if (!snapshot.value || !canRedo.value) return;
    const next = future.value[future.value.length - 1]!;
    past.value = [...past.value, snapshot.value.episode];
    future.value = future.value.slice(0, -1);
    snapshot.value = { ...snapshot.value, episode: next };
  }

  /** 持久化成功才更新保存标记；失败保留草稿、历史和旧时间以便重试。 */
  async function save(submit = false): Promise<boolean> {
    if (!snapshot.value || !context.value || locked.value || saving.value)
      return false;
    const pending = snapshot.value;
    saving.value = true;
    submitting.value = submit;
    saveState.value = "saving";
    try {
      const saved = submit
        ? await submitEmbodiedEpisode(context.value, pending)
        : await saveEmbodiedEpisode(context.value, pending);
      // 文件请求期间允许继续编辑；保存基线只对应已落盘版本，不覆盖新草稿。
      snapshot.value =
        snapshot.value === pending
          ? saved
          : { ...snapshot.value, savedAt: saved.savedAt };
      baseline.value = JSON.stringify(saved.episode);
      saveState.value = "saved";
      error.value = "";
      if (submit) {
        past.value = [];
        future.value = [];
      }
      return true;
    } catch (cause) {
      saveState.value = "error";
      error.value =
        cause instanceof Error
          ? cause.message
          : i18n.global.t("embodiedWorkbench.saveFailed");
      return false;
    } finally {
      saving.value = false;
      submitting.value = false;
    }
  }

  /** 提交和暂存共用保存边界，提交额外执行质量校验并锁定。 */
  function submit(): Promise<boolean> {
    return save(true);
  }

  return {
    snapshot,
    context,
    error,
    saveState,
    dirty,
    locked,
    canUndo,
    canRedo,
    issues,
    load,
    change,
    updateAction,
    addAction,
    duplicateAction,
    removeAction,
    undo,
    redo,
    save,
    submit,
  };
}
