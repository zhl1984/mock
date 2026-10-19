import type { AnnotationConfig } from "../annotationConfig";
import {
  computed,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
  type Ref,
} from "vue";
import { message } from "ant-design-vue";
import { useI18n } from "vue-i18n";
import {
  embodiedMvpClips,
  embodiedMvpEpisodes,
} from "@/mock/embodiedWorkspace";
import type { ActionClip, ActionTarget, EmbodiedEpisodeMvp } from "../types";
import {
  completeClip,
  timelineIssues,
  validRange,
  type BoxTuple,
} from "../utils";

interface EpisodeDraft {
  name: string;
  description: string;
  clips: ActionClip[];
  submitted: boolean;
}
const storageKey = "shunchang-embodied-workspace-v1";

/** 创建彼此隔离的 Episode 演示副本，防止不同任务之间串改。 */
function initialDrafts(): Record<string, EpisodeDraft> {
  return Object.fromEntries(
    embodiedMvpEpisodes.map((episode) => [
      episode.id,
      {
        name: episode.taskName,
        description: episode.taskDescription,
        submitted: false,
        clips: structuredClone(embodiedMvpClips).map((clip, index) => ({
          ...clip,
          status: index < episode.completedClips ? "completed" : "incomplete",
        })),
      },
    ]),
  );
}
/** 校验浏览器持久化内容，拒绝损坏的草稿而不影响页面渲染。 */
function isDraft(value: unknown): value is EpisodeDraft {
  if (!value || typeof value !== "object") return false;
  const draft = value as Partial<EpisodeDraft>;
  return (
    typeof draft.name === "string" &&
    typeof draft.description === "string" &&
    typeof draft.submitted === "boolean" &&
    Array.isArray(draft.clips) &&
    draft.clips.every(
      (clip) =>
        clip &&
        typeof clip.id === "string" &&
        typeof clip.label === "string" &&
        typeof clip.reasoning === "string" &&
        Number.isFinite(clip.start) &&
        Number.isFinite(clip.end) &&
        ["completed", "incomplete"].includes(clip.status) &&
        (!clip.target ||
          (typeof clip.target.name === "string" &&
            typeof clip.target.className === "string" &&
            Number.isFinite(clip.target.keyframe) &&
            Array.isArray(clip.target.bbox) &&
            clip.target.bbox.length === 4 &&
            clip.target.bbox.every(Number.isFinite))),
    ) &&
    new Set(draft.clips.map((clip) => clip.id)).size === draft.clips.length
  );
}
/** 工作台状态只保存本地演示草稿，不调用生产写接口。 */
export function useWorkspace(config?: Ref<AnnotationConfig>) {
  const { t } = useI18n();
  const drafts = ref(initialDrafts());
  const episodeList = ref<EmbodiedEpisodeMvp[]>([...embodiedMvpEpisodes]);
  const episodeIndex = ref(1);
  const selectedId = ref("clip-2");
  const currentTime = ref(1.86);
  const playing = ref(false);
  const editingBox = ref(false);
  const collapsed = ref(false);
  const validationOpen = ref(false);
  const inPoint = ref<number | null>(null);
  const outPoint = ref<number | null>(null);
  const saveFailed = ref(false);
  const episode = computed(() => episodeList.value[episodeIndex.value]!);
  const draft = computed(() => drafts.value[episode.value.id]!);
  const clips = computed(() => draft.value.clips);
  const selectedClip = computed(() =>
    clips.value.find((clip) => clip.id === selectedId.value),
  );
  const selectedIndex = computed(() =>
    clips.value.findIndex((clip) => clip.id === selectedId.value),
  );
  const completed = computed(
    () =>
      clips.value.filter(
        (clip) => clip.status === "completed" && completeClip(clip),
      ).length,
  );
  const issues = computed(() =>
    timelineIssues(clips.value, episode.value.duration, episode.value.fps),
  );
  const taskValid = computed(() =>
    Boolean(draft.value.name.trim() && draft.value.description.trim()),
  );
  const clipsValid = computed(
    () => clips.value.length > 0 && clips.value.every(completeClip),
  );
  const timesValid = computed(
    () =>
      issues.value.length === 0 &&
      clips.value.every((clip) =>
        validRange(clip.start, clip.end, episode.value.duration),
      ),
  );
  const canSubmit = computed(
    () => taskValid.value && clipsValid.value && timesValid.value,
  );
  const canCreate = computed(
    () =>
      inPoint.value !== null &&
      outPoint.value !== null &&
      outPoint.value > inPoint.value,
  );

  /** 同步写入保证离开路由前无需等待；失败时不会展示成功状态。 */
  function persist(notify = false): boolean {
    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify(
          Object.fromEntries(
            embodiedMvpEpisodes.map((item) => [item.id, drafts.value[item.id]]),
          ),
        ),
      );
      saveFailed.value = false;
      if (notify)
        message.success(
          t(
            episode.value.videoUrl
              ? "embodiedWorkspace.sessionSaved"
              : "embodiedWorkspace.saveSuccess",
          ),
        );
      return true;
    } catch {
      if (!saveFailed.value || notify)
        message.error(t("embodiedWorkspace.saveError"));
      saveFailed.value = true;
      return false;
    }
  }
  /** 恢复合法草稿，其余 Episode 使用独立默认副本。 */
  onMounted(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const saved: unknown = JSON.parse(raw);
        if (!saved || typeof saved !== "object")
          throw new Error("Invalid draft");
        for (const [id, value] of Object.entries(saved)) {
          if (id in drafts.value && isDraft(value)) drafts.value[id] = value;
          else throw new Error("Invalid episode draft");
        }
      }
      selectedId.value =
        clips.value.find((clip) => clip.id === "clip-2")?.id ??
        clips.value[0]?.id ??
        "";
    } catch {
      message.warning(t("embodiedWorkspace.restoreError"));
    }
    window.addEventListener("keydown", handleShortcut);
  });
  watch(drafts, () => persist(), { deep: true });
  onBeforeUnmount(() => window.removeEventListener("keydown", handleShortcut));

  /** 定位时暂停播放，避免播放器时钟覆盖用户选择的位置。 */
  function seek(time: number): void {
    playing.value = false;
    currentTime.value = Math.max(0, Math.min(episode.value.duration, time));
  }
  /** 选中动作并定位其目标关键帧。 */
  function selectClip(clip: ActionClip): void {
    selectedId.value = clip.id;
    editingBox.value = false;
    seek(clip.target?.keyframe ?? clip.start);
  }
  /** Episode 切换保留其他草稿，并清除上个任务的临时起止点。 */
  function switchEpisode(index: number): void {
    episodeIndex.value =
      (index + episodeList.value.length) % episodeList.value.length;
    inPoint.value = null;
    outPoint.value = null;
    editingBox.value = false;
    selectedId.value = clips.value[1]?.id ?? clips.value[0]?.id ?? "";
    seek(selectedClip.value?.target?.keyframe ?? 0);
  }
  /** 本地视频从空白标注开始，不复用演示片段或目标。 */
  function addLocalEpisode(item: EmbodiedEpisodeMvp): void {
    drafts.value[item.id] = {
      name: item.taskName,
      description: "",
      clips: [],
      submitted: false,
    };
    episodeList.value.push(item);
  }
  /** 修改任务内容后撤销此前的本地提交标记。 */
  function updateTask(value: { name: string; description: string }): void {
    Object.assign(draft.value, value, { submitted: false });
  }
  /** 更新动作时，缺失必填项必须同步撤销完成状态。 */
  function updateClip(patch: Partial<ActionClip>): void {
    const clip = selectedClip.value;
    if (!clip) return;
    Object.assign(clip, patch);
    if (!completeClip(clip)) clip.status = "incomplete";
    draft.value.submitted = false;
  }
  /** 统一时间编辑校验；关键帧随边界调整而限制在片段内。 */
  function updateRange(id: string, start: number, end: number): void {
    if (!validRange(start, end, episode.value.duration)) {
      message.warning(t("embodiedWorkspace.invalidTime"));
      return;
    }
    const clip = clips.value.find((item) => item.id === id);
    if (!clip) return;
    clip.start = start;
    clip.end = end;
    if (clip.target)
      clip.target.keyframe = Math.max(
        start,
        Math.min(end, clip.target.keyframe),
      );
    draft.value.submitted = false;
  }
  /** 新增片段不得覆盖已有时间范围。 */
  function createClip(): void {
    const start = inPoint.value,
      end = outPoint.value;
    if (
      start === null ||
      end === null ||
      !validRange(start, end, episode.value.duration)
    ) {
      message.warning(t("embodiedWorkspace.invalidPoints"));
      return;
    }
    if (clips.value.some((clip) => start < clip.end && end > clip.start)) {
      message.warning(t("embodiedWorkspace.createOverlap"));
      return;
    }
    const clip: ActionClip = {
      id: crypto.randomUUID(),
      label: config?.value.actionNames[0]?.value ?? "Other",
      start,
      end,
      status: "incomplete",
      reasoning: "",
    };
    draft.value.clips = [...clips.value, clip].sort(
      (a, b) => a.start - b.start,
    );
    draft.value.submitted = false;
    selectClip(clip);
    inPoint.value = null;
    outPoint.value = null;
    message.success(t("embodiedWorkspace.clipCreated"));
  }
  /** 删除最后一条时进入空态，避免访问不存在的选中对象。 */
  function deleteClip(): void {
    const index = selectedIndex.value;
    draft.value.clips = clips.value.filter(
      (clip) => clip.id !== selectedId.value,
    );
    draft.value.submitted = false;
    const next =
      clips.value[Math.max(0, Math.min(index, clips.value.length - 1))];
    if (next) selectClip(next);
    else {
      selectedId.value = "";
      editingBox.value = false;
    }
    message.success(t("embodiedWorkspace.clipDeleted"));
  }
  /** 保存标注只有通过必填校验时才计入完成进度。 */
  function saveClip(): void {
    if (!selectedClip.value || !completeClip(selectedClip.value)) {
      message.warning(t("embodiedWorkspace.required"));
      return;
    }
    updateClip({ status: "completed" });
    if (persist()) message.success(t("embodiedWorkspace.clipSaved"));
  }
  /** 创建目标默认采用原项目类别，关键帧严格位于当前片段内。 */
  function updateBox(bbox: BoxTuple): void {
    const clip = selectedClip.value;
    if (!clip) return;
    const target: ActionTarget = clip.target ?? {
      name: t("embodiedWorkspace.newTarget"),
      className: config?.value.targetClasses[0]?.value ?? "包装商品",
      keyframe: Math.max(clip.start, Math.min(clip.end, currentTime.value)),
      bbox,
    };
    updateClip({ target: { ...target, bbox } });
  }
  /** 本地演示提交不会暗示数据已发送到服务端。 */
  function submit(): void {
    if (!canSubmit.value) return;
    clips.value.forEach((clip) => {
      clip.status = "completed";
    });
    draft.value.submitted = true;
    if (persist()) {
      validationOpen.value = false;
      message.success(t("embodiedWorkspace.submitted"));
    }
  }
  /** 输入控件、弹窗和组合输入期间不抢占键盘事件。 */
  function handleShortcut(event: KeyboardEvent): void {
    const target = event.target as HTMLElement | null;
    if (
      event.isComposing ||
      validationOpen.value ||
      target?.closest(
        "input, textarea, button, [role='combobox'], [role='dialog'], [contenteditable='true']",
      )
    )
      return;
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
      event.preventDefault();
      saveClip();
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const key = event.key.toLowerCase();
    if (event.code === "Space") {
      event.preventDefault();
      playing.value = !playing.value;
    }
    if (key === "arrowleft" || key === "arrowright") {
      event.preventDefault();
      seek(
        currentTime.value + (key === "arrowleft" ? -1 : 1) / episode.value.fps,
      );
    }
    if (key === "i") inPoint.value = currentTime.value;
    if (key === "o") outPoint.value = currentTime.value;
    if (key === "n") createClip();
    if (key === "b" && selectedClip.value) editingBox.value = true;
  }
  return {
    episodeList,
    addLocalEpisode,
    episodeIndex,
    episode,
    draft,
    clips,
    selectedId,
    selectedClip,
    selectedIndex,
    currentTime,
    playing,
    editingBox,
    collapsed,
    validationOpen,
    inPoint,
    outPoint,
    saveFailed,
    completed,
    issues,
    taskValid,
    clipsValid,
    timesValid,
    canSubmit,
    canCreate,
    persist,
    seek,
    selectClip,
    switchEpisode,
    updateTask,
    updateClip,
    updateRange,
    createClip,
    deleteClip,
    saveClip,
    updateBox,
    submit,
  };
}
