import { computed, ref, shallowRef } from "vue";
import { i18n } from "@/locales";
import utils from "@/utils";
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
import { normalizeEpisodeTemplate } from "@/api/embodied-annotation-workbench/template";
import type { WorkbenchTemplate } from "@/api/embodied-annotation-workbench/types";
import { validateEpisode } from "@/api/embodied-annotation-workbench/validation";

/** 管理一个样本的不可变草稿、历史记录及保存边界，面板只通过操作方法修改。 */
export function useEpisodeDraft(readOnly: () => boolean = () => false) {
  const snapshot = shallowRef<EpisodeSnapshot | null>(null);
  const context = shallowRef<WorkbenchContext | null>(null);
  const baseline = ref("");
  const error = ref("");
  const saveState = ref<"idle" | "saving" | "saved" | "error">("idle");
  const saving = ref(false);
  const submitting = ref(false);
  const past = shallowRef<EmbodiedEpisode[]>([]);
  const future = shallowRef<EmbodiedEpisode[]>([]);
  const savedEpisode = shallowRef<EmbodiedEpisode | null>(null);
  let editGroup: string | undefined;
  const locked = computed(
    () =>
      readOnly() ||
      submitting.value ||
      snapshot.value?.episode.qualityState === "质检中",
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
      savedEpisode.value = structuredClone(loaded.episode);
      editGroup = undefined;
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
  function change(
    mutate: (episode: EmbodiedEpisode) => void,
    group?: string,
  ): void {
    if (!snapshot.value || locked.value) return;
    const episode = structuredClone(snapshot.value.episode);
    mutate(episode);
    if (JSON.stringify(episode) === JSON.stringify(snapshot.value.episode))
      return;
    if (!group || group !== editGroup)
      past.value = [...past.value.slice(-99), snapshot.value.episode];
    editGroup = group;
    future.value = [];
    snapshot.value = { ...snapshot.value, episode };
    if (!saving.value) saveState.value = "idle";
  }

  /** 模板刷新按ID同步名称及默认值，保留未保存答案、播放上下文及撤销历史。 */
  function syncTemplate(template: WorkbenchTemplate): void {
    if (!snapshot.value) return;
    const normalize = (episode: EmbodiedEpisode) =>
      normalizeEpisodeTemplate({ episode, savedAt: null }, template).episode;
    snapshot.value = normalizeEpisodeTemplate(snapshot.value, template);
    if (savedEpisode.value) {
      savedEpisode.value = normalize(savedEpisode.value);
      baseline.value = JSON.stringify(savedEpisode.value);
    }
    past.value = past.value.map(normalize);
    future.value = future.value.map(normalize);
  }

  /** 起止时间限定素材范围，冲突草稿保留并交由校验反馈。 */
  function updateAction(
    id: string,
    patch: Partial<ActionSegment>,
    group?: string,
  ): void {
    change((episode) => {
      const action = episode.actions.find((item) => item.id === id);
      if (!action) return;
      const next = { ...action, ...patch };
      // 仅约束素材范围；起终点冲突保留给用户修正，不静默改写另一个边界。
      for (const field of ["startMs", "endMs"] as const) {
        if (Number.isFinite(next[field]))
          next[field] = Math.max(0, Math.min(episode.durationMs, next[field]));
      }
      episode.actions = episode.actions.map((item) =>
        item.id === id ? next : item,
      );
    }, group);
  }

  /** 生成不重复的动作编号，删除旧动作后新增也不会出现重复编号。 */
  function nextCode(episode: EmbodiedEpisode): string {
    const max = Math.max(
      0,
      ...episode.actions.map((action) => Number(action.code.slice(1)) || 0),
    );
    return `A${String(max + 1).padStart(2, "0")}`;
  }

  /** 使用兼容普通 HTTP 的标识新增片段，支持显式指定终点以直接填补空白间隙。 */
  function addAction(atMs: number, customEndMs?: number): string {
    const id = `action-${utils.createUUID()}`;
    change((episode) => {
      const startMs = Math.max(
        0,
        Math.min(episode.durationMs - 1, Math.round(atMs)),
      );
      const endMs =
        customEndMs !== undefined && Number.isFinite(customEndMs)
          ? Math.max(
              startMs + 1,
              Math.min(episode.durationMs, Math.round(customEndMs)),
            )
          : Math.min(episode.durationMs, startMs + 800);
      const isOpen = episode.embodiedMode === "open-vocabulary";
      episode.actions.push({
        id,
        code: nextCode(episode),
        label: "",
        ...(isOpen
          ? {
              verb: "",
              narration: "",
              qualityStatus: "valid" as const,
              source: "manual" as const,
            }
          : {}),
        actor: "未知",
        phase: "接近",
        startMs,
        endMs,
        result: isOpen ? "成功" : "无法判断",
        description: "",
        observableFact: "",
        targetIds: [],
        events: [],
        status: "编辑中",
        issues: [],
      });
    });
    return id;
  }

  /** 结束字段连续输入分组，下一次编辑建立独立历史步骤。 */
  function endGroup(): void {
    editGroup = undefined;
  }

  /** 从所选片段之后一毫秒开始；后方冲突留给用户，末尾无范围则不创建。 */
  function addAfterAction(afterId?: string): string | undefined {
    const episode = snapshot.value?.episode;
    if (!episode || locked.value) return;
    const after = episode.actions.find((action) => action.id === afterId);
    const startMs = after
      ? Math.round(after.endMs) + 1
      : episode.actions.length
        ? Math.max(
            ...episode.actions.map((action) => Math.round(action.endMs)),
          ) + 1
        : 0;
    if (!Number.isFinite(startMs) || startMs >= episode.durationMs) return;
    const id = addAction(startMs);
    // addAction 同一事务构造，不追加历史；默认新片段不擅自继承目标关联。
    return id;
  }

  /** 拆分在一次历史事务内完成，两个片段都需要重新确认。 */
  function splitAction(id: string, atMs: number): string | undefined {
    const action = snapshot.value?.episode.actions.find(
      (item) => item.id === id,
    );
    if (
      !action ||
      locked.value ||
      atMs <= action.startMs ||
      atMs >= action.endMs
    )
      return;
    const copyId = `action-${utils.createUUID()}`;
    change((episode) => {
      const original = episode.actions.find((item) => item.id === id)!;
      const copy = {
        ...structuredClone(original),
        id: copyId,
        code: nextCode(episode),
        startMs: atMs,
        status: "编辑中" as const,
        issues: [],
      };
      original.endMs = atMs;
      original.status = "编辑中";
      original.issues = [];
      episode.actions.splice(episode.actions.indexOf(original) + 1, 0, copy);
    });
    return copyId;
  }

  /** 恢复最近真正保存的内容，但作为可撤销编辑保留当前草稿。 */
  function restoreSaved(): void {
    if (!savedEpisode.value || locked.value) return;
    const saved = structuredClone(savedEpisode.value);
    change((episode) => Object.assign(episode, saved));
  }

  /** 深复制片段及嵌套事件，复制品与原片段独立编辑。 */
  function duplicateAction(id: string): string | undefined {
    const copyId = `action-${utils.createUUID()}`;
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
        id: `event-${utils.createUUID()}`,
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
    editGroup = undefined;
    const previous = past.value[past.value.length - 1]!;
    future.value = [...future.value, snapshot.value.episode];
    past.value = past.value.slice(0, -1);
    snapshot.value = { ...snapshot.value, episode: previous };
  }

  /** 重做恢复真实草稿；新编辑会清空重做路径。 */
  function redo(): void {
    if (!snapshot.value || !canRedo.value) return;
    editGroup = undefined;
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
      savedEpisode.value = structuredClone(saved.episode);
      editGroup = undefined;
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
    syncTemplate,
    endGroup,
    addAfterAction,
    splitAction,
    restoreSaved,
    addAction,
    duplicateAction,
    removeAction,
    undo,
    redo,
    save,
    submit,
  };
}
