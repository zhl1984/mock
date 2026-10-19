<script setup lang="ts">
import { computed, inject, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { onBeforeRouteLeave, useRoute } from "vue-router";
import { message, Modal, theme as antTheme } from "ant-design-vue";
import { useI18n } from "vue-i18n";
import {
  LeftOutlined,
  RightOutlined,
  SaveOutlined,
  SettingOutlined,
  ExportOutlined,
  SendOutlined,
  ImportOutlined,
  UndoOutlined,
  RedoOutlined,
  LinkOutlined,
  FileAddOutlined,
} from "@ant-design/icons-vue";
import { useThemeStore } from "@/stores/theme";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
import TaskPanel from "./components/TaskPanel.vue";
import VideoWorkspace from "./components/VideoWorkspace.vue";
import ActionTimeline from "./components/ActionTimeline.vue";
import AnnotationPanel from "./components/AnnotationPanel.vue";
import { useTaskWorkspace } from "./composables/useTaskWorkspace";
import { useMediaLibrary } from "./composables/useMediaLibrary";
import { useScrubSeek } from "./composables/useScrubSeek";
import { useEpisodeEditor } from "./composables/useEpisodeEditor";
import { submitLocalEpisode } from "./domain/localSubmission";
import { visibleVideoEpisodes } from "./domain/videoIdentity";
import {
  candidateSegments,
  canSplitCandidate,
  type CandidateSegment,
} from "./domain/candidateSegments";
import { clipErrors } from "./domain/clips";
import { useWorkspaceFiles } from "./composables/useWorkspaceFiles";
import type { ClipAnnotation } from "./domain/model";
defineOptions({ inheritAttrs: false });
const { t } = useI18n();
const route = useRoute();
const setBreadcrumb = inject(MAIN_LAYOUT_BREADCRUMB, undefined);
watch(
  () => route.fullPath,
  () =>
    setBreadcrumb?.(() => [
      { path: "/scene-dashboard", title: t("navigation.menus.sceneDashboard") },
      { path: route.fullPath, title: t("embodiedWorkspace.breadcrumb") },
    ]),
  { immediate: true, flush: "post" },
);
const store = useTaskWorkspace();
const { taskId, task, ready, dirty, saveState, storageFailed } = store;
const library = useMediaLibrary();
const episodeId = ref("");
const selectedCandidate = ref<CandidateSegment>();
const frame = ref(0);
const mediaBusy = ref(false);
const collapsed = ref(false);
const editing = ref(false);
const invalid = ref(false);
const inPoint = ref<number | null>(null),
  outPoint = ref<number | null>(null);
const episode = computed(() =>
  task.value?.episodes.find((item) => item.id === episodeId.value),
);
const visibleEpisodes = computed(() =>
  visibleVideoEpisodes(task.value?.episodes ?? []),
);
const episodeIndex = computed(() =>
  visibleEpisodes.value.findIndex((item) => item.id === episodeId.value),
);
const session = computed(() => library.sessions.value.get(episodeId.value));
const mediaReady = computed(() => !!session.value && !mediaBusy.value);
const editor = useEpisodeEditor(task, episode, store.replace);
const {
  clips,
  selected,
  selectedId,
  selectedIndex,
  targetId,
  canUndo,
  canRedo,
} = editor;
const player = ref<InstanceType<typeof VideoWorkspace>>();
const { previewFrame, request: requestScrub } = useScrubSeek(
  session,
  async (index) => player.value?.seek(index),
);
/** 拖动定位合并请求，错误沿用工作台提示。 */
function scrub(index: number): void {
  run(() => requestScrub(index));
}
const saveLabel = computed(() =>
  t(`embodiedWorkspace.saveStates.${saveState.value}`),
);
const episodeOptions = computed(() => {
  const counts = new Map<string, number>();
  const positions = new Map<string, number>();
  for (const item of visibleEpisodes.value)
    counts.set(item.name, (counts.get(item.name) ?? 0) + 1);
  return visibleEpisodes.value.map((item) => {
    const index = (positions.get(item.name) ?? 0) + 1;
    positions.set(item.name, index);
    return {
      value: item.id,
      label:
        counts.get(item.name)! > 1
          ? t("embodiedWorkspace.episodeRecord", { name: item.name, index })
          : item.name,
    };
  });
});
const themeStore = useThemeStore();
const theme = computed(() => ({
  algorithm: themeStore.isDark
    ? antTheme.darkAlgorithm
    : antTheme.defaultAlgorithm,
  token: {
    colorPrimary: "#1677ff",
    fontSize: 12,
    fontSizeSM: 12,
    fontSizeLG: 14,
    controlHeight: 32,
    controlHeightSM: 24,
    borderRadius: 6,
  },
  components: {
    Form: { itemMarginBottom: 20 },
    Slider: { railSize: 2, handleLineWidth: 2, handleLineWidthHover: 2 },
  },
}));
const leaveOpen = ref(false);
const leaveSaving = ref(false);
let resolveLeave: ((value: boolean) => void) | undefined;
/** 异步操作统一显示失败，取消的媒体请求不弹错误消息。 */
function run(command: () => unknown | Promise<unknown>): void {
  Promise.resolve()
    .then(command)
    .catch((error: unknown) => {
      if (!(error instanceof DOMException && error.name === "AbortError"))
        message.error(error instanceof Error ? error.message : String(error));
    });
}
/** 明确的数据清理/替换需要可取消确认；不以确认框改变其他Episode。 */
function confirmAction(content: string): Promise<boolean> {
  return new Promise((resolve) =>
    Modal.confirm({
      title: t("embodiedWorkspace.confirm"),
      content,
      centered: true,
      okText: t("embodiedWorkspace.confirm"),
      cancelText: t("embodiedWorkspace.cancel"),
      onOk: () => resolve(true),
      onCancel: () => resolve(false),
    }),
  );
}
/** 选择新任务后加载其首Episode；不循环，不混入演示数据。 */
watch(taskId, () => {
  episodeId.value = visibleEpisodes.value[0]?.id ?? "";
});
// 恢复旧重复数据时选中可见副本；不删除任何持久化记录。
watch(visibleEpisodes, (episodes) => {
  if (!episodes.some((item) => item.id === episodeId.value))
    episodeId.value = episodes[0]?.id ?? "";
});
watch(episodeId, () => {
  editor.endEdit();
  selectedCandidate.value = undefined;
  frame.value = 0;
  inPoint.value = null;
  outPoint.value = null;
  editing.value = false;
  invalid.value = false;
  selectedId.value = clips.value[0]?.id ?? "";
  targetId.value = selected.value?.targets[0]?.id ?? "";
});
watch(
  () => selected.value?.id,
  () => {
    targetId.value = selected.value?.targets[0]?.id ?? "";
    editing.value = false;
  },
);
/** 导航前处理所有待保存快照；失败可明确继续并保留会话数据。 */
async function beforeSwitch(): Promise<boolean> {
  editor.endEdit();
  if (invalid.value) {
    message.warning(t("embodiedWorkspace.fixInvalid"));
    return false;
  }
  if (await store.flush()) return true;
  return await confirmAction(t("embodiedWorkspace.switchSaveFailed"));
}
async function changeEpisode(id: string): Promise<void> {
  if (id === episodeId.value) return;
  if (await beforeSwitch()) episodeId.value = id;
}
function previousEpisode(): void {
  const id = visibleEpisodes.value[episodeIndex.value - 1]?.id;
  if (id) run(() => changeEpisode(id));
}
function nextEpisode(): void {
  const id = visibleEpisodes.value[episodeIndex.value + 1]?.id;
  if (id) run(() => changeEpisode(id));
}
function chooseEpisode(id: string): void {
  run(() => changeEpisode(id));
}
/** 片段切换以ID保持选择，媒体缺失时仍可查看草稿。 */
function selectClip(clip: ClipAnnotation): void {
  if (invalid.value) {
    message.warning(t("embodiedWorkspace.fixInvalid"));
    return;
  }
  editor.endEdit();
  selectedCandidate.value = undefined;
  selectedId.value = clip.id;
  if (session.value)
    run(() => player.value?.seek(clip.keyframe?.index ?? clip.startFrame));
}
function previousAction(): void {
  const clip = clips.value[selectedIndex.value - 1];
  if (clip) selectClip(clip);
}
function nextAction(): void {
  const clip = clips.value[selectedIndex.value + 1];
  if (clip) selectClip(clip);
}
/** 真实播放帧冻结后标记I/O，不使用尚在解码中的请求值。 */
async function mark(which: "in" | "out"): Promise<void> {
  if (!mediaReady.value) return;
  const index = await player.value!.freeze();
  if (which === "in") inPoint.value = index;
  else outPoint.value = index;
}
function markIn(): void {
  run(() => mark("in"));
}
function markOut(): void {
  run(() => mark("out"));
}
/** 选择候选不会生成标注；创建按钮才将它转为可编辑的真实片段。 */
function selectCandidate(segment: CandidateSegment): void {
  if (invalid.value) {
    message.warning(t("embodiedWorkspace.fixInvalid"));
    return;
  }
  editor.endEdit();
  selectedId.value = "";
  inPoint.value = null;
  outPoint.value = null;
  selectedCandidate.value = segment;
}
function createClip(): void {
  run(() => {
    if (!mediaReady.value || invalid.value) return;
    const candidate = selectedCandidate.value;
    if (
      candidate &&
      candidateSegments(episode.value).some(
        (item) =>
          item.startFrame === candidate.startFrame &&
          item.endFrameExclusive === candidate.endFrameExclusive,
      )
    ) {
      editor.create(candidate.startFrame, candidate.endFrameExclusive - 1);
      selectedCandidate.value = undefined;
      seek(candidate.startFrame);
      return;
    }
    if (inPoint.value !== null && outPoint.value !== null) {
      editor.create(inPoint.value, outPoint.value);
      inPoint.value = null;
      outPoint.value = null;
    }
  });
}
function split(): void {
  run(async () => {
    if (!mediaReady.value || invalid.value) return;
    const index = await player.value!.freeze();
    if (canSplitCandidate(episode.value, index)) {
      editor.splitCandidate(index);
      selectedCandidate.value = undefined;
    } else if (
      selected.value &&
      index > selected.value.startFrame &&
      index < selected.value.endFrameExclusive
    ) {
      editor.split(index);
    }
  });
}
function seek(index: number): void {
  if (session.value) run(() => player.value!.seek(index));
}
/** 设置关键帧前确认清除已有框，取消时原标注保持完整。 */
function keyframe(): void {
  run(async () => {
    if (!selected.value || !mediaReady.value) return;
    const index = await player.value!.freeze();
    if (
      selected.value.keyframe?.index !== index &&
      selected.value.targets.some((target) => target.bbox) &&
      !(await confirmAction(t("embodiedWorkspace.replaceKeyframe")))
    )
      return;
    editor.keyframe(index);
  });
}
function locate(): void {
  if (selected.value?.keyframe) seek(selected.value.keyframe.index);
}
function editBox(): void {
  run(async () => {
    if (!selected.value?.keyframe) return;
    await player.value?.seek(selected.value.keyframe.index);
    editing.value = !editing.value;
  });
}
/** 显式none会清空活动目标，整次变更可通过Episode历史恢复。 */
function none(): void {
  run(async () => {
    if (!selected.value) return;
    if (
      selected.value.targets.length &&
      !(await confirmAction(t("embodiedWorkspace.noTargetConfirm")))
    )
      return;
    editor.endEdit();
    editor.patch({ targetMode: "none", targets: [] });
  });
}
function saveClip(): void {
  run(async () => {
    if (
      !mediaReady.value ||
      invalid.value ||
      !selected.value ||
      !episode.value ||
      !task.value
    )
      return;
    if (
      clipErrors(
        selected.value,
        episode.value.media.frameTable,
        task.value.task.config,
      ).length
    ) {
      message.warning(t("embodiedWorkspace.required"));
      return;
    }
    editor.confirm();
    if (await store.flush()) message.success(t("embodiedWorkspace.clipSaved"));
  });
}
function save(): void {
  run(async () => {
    editor.endEdit();
    if (invalid.value) {
      message.warning(t("embodiedWorkspace.fixInvalid"));
      return;
    }
    if (await store.flush()) message.success(t("embodiedWorkspace.saved"));
  });
}
const submitting = ref(false);
/** 提交仅校验当前Episode并等待本地落盘，不生成云端提交状态。 */
function submit(): void {
  if (submitting.value || !task.value || !episode.value) return;
  submitting.value = true;
  run(async () => {
    try {
      editor.endEdit();
      if (invalid.value) {
        message.warning(t("embodiedWorkspace.fixInvalid"));
        return;
      }
      const result = await submitLocalEpisode(
        task.value!,
        episodeId.value,
        store.flush,
      );
      if (result === "saved")
        message.success(t("embodiedWorkspace.localSubmitSaved"));
      else if (result !== "saveFailed")
        message.warning(
          t(
            `embodiedWorkspace.localSubmit${result === "task" ? "Task" : "Clips"}`,
          ),
        );
    } finally {
      submitting.value = false;
    }
  });
}
/** 任务字段共享到全部Episode，但不无条件撤销动作确认。 */
function updateTask(value: { name: string; description: string }): void {
  if (!task.value) return;
  store.replace({ ...task.value, task: { ...task.value.task, ...value } });
}
function updateClip(value: Partial<ClipAnnotation>): void {
  editor.patch(value);
}
const {
  importing,
  videoInput,
  configInput,
  jsonInput,
  associateInput,
  legacyInput,
  legacyPending,
  handleVideos,
  handleConfig,
  handleJson,
  handleAssociate,
  handleLegacyMedia,
  openVideos,
  openConfig,
  openJson,
  openAssociate,
  openLegacyMedia,
  exportEpisode,
} = useWorkspaceFiles(
  store,
  library,
  editor,
  episode,
  episodeId,
  invalid,
  beforeSwitch,
  run,
  confirmAction,
);

/** 离开保护三分支；无效输入不允许以保存成功掩盖。 */
onBeforeRouteLeave(() => {
  editor.endEdit();
  if (!dirty.value && !invalid.value) return true;
  leaveOpen.value = true;
  return new Promise<boolean>((resolve) => {
    resolveLeave = resolve;
  });
});
function stay(): void {
  leaveOpen.value = false;
  resolveLeave?.(false);
  resolveLeave = undefined;
}
function discard(): void {
  store.dispose();
  leaveOpen.value = false;
  resolveLeave?.(true);
  resolveLeave = undefined;
}
async function saveAndLeave(): Promise<void> {
  if (invalid.value) {
    message.warning(t("embodiedWorkspace.fixInvalid"));
    return;
  }
  leaveSaving.value = true;
  try {
    if (await store.flush()) {
      leaveOpen.value = false;
      resolveLeave?.(true);
      resolveLeave = undefined;
    }
  } finally {
    leaveSaving.value = false;
  }
}
/** 原生退出只能提示风险，不能保证浏览器强制关闭前异步写入。 */
function beforeUnload(event: BeforeUnloadEvent): void {
  if (dirty.value || invalid.value) {
    event.preventDefault();
    event.returnValue = "";
  }
}
/** 输入、中文组合输入、弹窗保持原生快捷键，其他上下文才控制工作台。 */
function shortcut(event: KeyboardEvent): void {
  const target = event.target as HTMLElement | null;
  if (
    event.isComposing ||
    importing.value ||
    leaveOpen.value ||
    document.querySelector('.ant-modal-wrap:not([style*="display: none"])') ||
    target?.closest(
      'input,textarea,[contenteditable="true"],[role="combobox"],[role="dialog"]',
    )
  )
    return;
  const key = event.key.toLowerCase();
  if ((event.ctrlKey || event.metaKey) && key === "z") {
    event.preventDefault();
    editor.restore(event.shiftKey);
    return;
  }
  if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
    event.preventDefault();
    saveClip();
    return;
  }
  if (event.ctrlKey || event.metaKey || event.altKey || !mediaReady.value)
    return;
  if (event.code === "Space") {
    event.preventDefault();
    run(() => player.value?.togglePlay());
  }
  if (key === "arrowleft" || key === "arrowright") {
    event.preventDefault();
    run(() => player.value?.step(key === "arrowleft" ? -1 : 1));
  }
  if (key === "i") markIn();
  if (key === "o") markOut();
  if (key === "n") createClip();
  if (key === "b") editBox();
}
onMounted(() => {
  window.addEventListener("keydown", shortcut);
  window.addEventListener("beforeunload", beforeUnload);
});
onBeforeUnmount(() => {
  window.removeEventListener("keydown", shortcut);
  window.removeEventListener("beforeunload", beforeUnload);
});
</script>
<template>
  <a-config-provider :theme="theme"
    ><main v-bind="$attrs" class="embodied-workspace font-base">
      <input
        ref="legacyInput"
        type="file"
        accept="video/mp4,.mp4"
        hidden
        @change="handleLegacyMedia"
      />
      <a-modal
        :open="!!legacyPending"
        :title="t('embodiedWorkspace.legacyTitle')"
        :footer="null"
        :closable="!importing"
        @cancel="legacyPending = undefined"
      >
        <p>{{ t("embodiedWorkspace.legacyReview") }}</p>
        <a-button
          type="primary"
          :loading="importing"
          @click="openLegacyMedia"
          >{{ t("embodiedWorkspace.legacyChoose") }}</a-button
        >
      </a-modal>
      <input
        ref="videoInput"
        type="file"
        accept="video/mp4,.mp4"
        multiple
        hidden
        @change="handleVideos"
      /><input
        ref="configInput"
        type="file"
        accept=".json,application/json"
        hidden
        @change="handleConfig"
      /><input
        ref="jsonInput"
        type="file"
        accept=".json,application/json"
        hidden
        @change="handleJson"
      /><input
        ref="associateInput"
        type="file"
        accept="video/mp4,.mp4"
        hidden
        @change="handleAssociate"
      />
      <a-spin v-if="!ready" /><a-alert
        v-else-if="storageFailed && !task"
        type="error"
        :message="t('embodiedWorkspace.restoreBlocked')"
      />
      <template v-if="task"
        ><header class="ew-header">
          <div class="ew-identity">
            <a-select
              class="ew-episode-select"
              popup-class-name="ew-episode-dropdown"
              :bordered="false"
              :value="episodeId || undefined"
              :options="episodeOptions"
              :disabled="importing || !episodeOptions.length"
              :placeholder="t('embodiedWorkspace.noEpisodes')"
              :aria-label="t('embodiedWorkspace.episode')"
              @update:value="chooseEpisode"
            />
            <a-tag v-if="episode" class="ew-media-tag">{{
              t("embodiedWorkspace.rgb")
            }}</a-tag>
          </div>
          <div class="ew-actions">
            <a-tooltip :title="t('embodiedWorkspace.previousEpisode')"
              ><a-button
                size="large"
                :disabled="episodeIndex <= 0 || importing"
                :aria-label="t('embodiedWorkspace.previousEpisode')"
                @click="previousEpisode"
                ><template #icon><LeftOutlined /></template></a-button
            ></a-tooltip>
            <a-tooltip :title="t('embodiedWorkspace.nextEpisode')"
              ><a-button
                size="large"
                :disabled="
                  episodeIndex < 0 ||
                  episodeIndex >= visibleEpisodes.length - 1 ||
                  importing
                "
                :aria-label="t('embodiedWorkspace.nextEpisode')"
                @click="nextEpisode"
                ><template #icon><RightOutlined /></template></a-button
            ></a-tooltip>
            <a-tooltip :title="t('embodiedWorkspace.undo')"
              ><a-button
                size="large"
                :disabled="!canUndo"
                :aria-label="t('embodiedWorkspace.undo')"
                @click="editor.restore()"
                ><template #icon><UndoOutlined /></template></a-button
            ></a-tooltip>
            <a-tooltip :title="t('embodiedWorkspace.redo')"
              ><a-button
                size="large"
                :disabled="!canRedo"
                :aria-label="t('embodiedWorkspace.redo')"
                @click="editor.restore(true)"
                ><template #icon><RedoOutlined /></template></a-button
            ></a-tooltip>
            <a-tooltip :title="saveLabel"
              ><a-button
                size="large"
                :loading="saveState === 'saving'"
                :aria-label="t('embodiedWorkspace.save')"
                @click="save"
                ><template #icon><SaveOutlined /></template></a-button
            ></a-tooltip>
            <a-tooltip :title="t('embodiedWorkspace.settings')"
              ><a-button
                size="large"
                :disabled="importing"
                :aria-label="t('embodiedWorkspace.settings')"
                @click="openConfig"
                ><template #icon><SettingOutlined /></template></a-button
            ></a-tooltip>
            <a-tooltip :title="t('embodiedWorkspace.import')"
              ><a-button
                size="large"
                :loading="importing"
                :aria-label="t('embodiedWorkspace.import')"
                @click="openVideos"
                ><template #icon><ImportOutlined /></template></a-button
            ></a-tooltip>
            <a-tooltip :title="t('embodiedWorkspace.importAnnotation')"
              ><a-button
                size="large"
                :disabled="importing"
                :aria-label="t('embodiedWorkspace.importAnnotation')"
                @click="openJson"
                ><template #icon><FileAddOutlined /></template></a-button
            ></a-tooltip>
            <a-tooltip :title="t('embodiedWorkspace.associate')"
              ><a-button
                size="large"
                :disabled="!episode || importing"
                :aria-label="t('embodiedWorkspace.associate')"
                @click="openAssociate"
                ><template #icon><LinkOutlined /></template></a-button
            ></a-tooltip>
            <a-tooltip :title="t('embodiedWorkspace.export')"
              ><a-button
                size="large"
                :disabled="!episode"
                :aria-label="t('embodiedWorkspace.export')"
                @click="exportEpisode"
                ><template #icon><ExportOutlined /></template></a-button
            ></a-tooltip>
            <a-button
              class="ew-submit"
              type="primary"
              size="large"
              :loading="submitting"
              :disabled="!episode || importing || mediaBusy"
              @click="submit"
              ><template #icon><SendOutlined /></template
              >{{ t("embodiedWorkspace.submit") }}</a-button
            >
          </div>
        </header>
        <div
          class="ew-grid"
          :inert="importing || undefined"
          :class="{ 'ew-grid--collapsed': collapsed }"
        >
          <TaskPanel
            :snapshot="task"
            :episode="episode"
            :collapsed="collapsed"
            @toggle="collapsed = !collapsed"
            @change="updateTask"
          />
          <section class="ew-center">
            <VideoWorkspace
              ref="player"
              :session="session"
              :clip="selected"
              :target-id="targetId"
              :editing="editing"
              @frame="frame = $event"
              @busy="mediaBusy = $event"
              @box="editor.box"
              @select-target="targetId = $event"
              @locate="locate"
              @edit="editBox"
            />
          </section>
          <AnnotationPanel
            :clip="selected"
            :index="selectedIndex"
            :total="clips.length"
            :frame-count="episode?.media.frameTable.frames.length ?? 0"
            :config="task.task.config"
            :target-id="targetId"
            :media-ready="mediaReady"
            @change="updateClip"
            @range="editor.range"
            @previous="previousAction"
            @next="nextAction"
            @save="saveClip"
            @delete="editor.remove"
            @begin="editor.beginEdit"
            @end="editor.endEdit"
            @invalid="invalid = $event"
            @keyframe="keyframe"
            @none="none"
            @add-target="editor.addTarget"
            @select-target="targetId = $event"
            @delete-target="editor.deleteTarget"
          />
          <ActionTimeline
            class="ew-timeline"
            :episode="episode"
            :session="session"
            :config="task.task.config"
            :selected-id="selectedId"
            :selected-candidate="selectedCandidate"
            :current-frame="frame"
            :preview-frame="previewFrame"
            :seek-ready="!!session"
            :in-point="inPoint"
            :out-point="outPoint"
            :ready="mediaReady"
            @seek="seek"
            @scrub="scrub"
            @select="selectClip"
            @select-candidate="selectCandidate"
            @range="editor.range"
            @set-in="markIn"
            @set-out="markOut"
            @create="createClip"
            @split="split"
          /></div
      ></template>
      <a-modal
        :open="leaveOpen"
        centered
        :title="t('embodiedWorkspace.unsavedTitle')"
        :closable="false"
        :mask-closable="false"
        ><p>{{ t("embodiedWorkspace.unsavedMessage") }}</p>
        <template #footer
          ><a-button @click="stay">{{ t("embodiedWorkspace.stay") }}</a-button
          ><a-button danger @click="discard">{{
            t("embodiedWorkspace.discardLeave")
          }}</a-button
          ><a-button
            type="primary"
            :loading="leaveSaving"
            @click="saveAndLeave"
            >{{ t("embodiedWorkspace.saveLeave") }}</a-button
          ></template
        ></a-modal
      >
    </main></a-config-provider
  >
</template>
<style scoped>
/* 三卡片宽度随桌面视口伸缩，时间轴始终独占下行。 */
.embodied-workspace {
  height: 100%;
  min-height: 680px;
  min-width: 1180px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 12px;
  color: var(--dm-text);
  --dm-primary: #3975f6;
  --ew-font-title: 16px;
  --ew-font-section: 14px;
  --ew-font-body: 12px;
  --ew-font-helper: 10px;
  font-size: var(--ew-font-body);
}
/* 统一业务页层级，不改变宿主导航和其他页面的排版。 */
.embodied-workspace :deep(.font-md) {
  font-size: var(--ew-font-title);
}
.embodied-workspace :deep(.eap-section-title > strong),
.embodied-workspace :deep(.etp-progress-heading > strong) {
  font-size: var(--ew-font-section);
}
.embodied-workspace :deep(.ant-form-item-label > label),
.embodied-workspace :deep(.ant-input),
.embodied-workspace :deep(.ant-input-number-input),
.embodied-workspace :deep(.ant-select),
.embodied-workspace :deep(.eap-counter) {
  font-size: var(--ew-font-body);
}
.embodied-workspace :deep(.eap-section-title > .ant-btn-link),
.embodied-workspace :deep(.eap-target-status),
.embodied-workspace :deep(.eap-keyframe-tool > span:not(.anticon)),
.embodied-workspace :deep(.etp-progress p),
.embodied-workspace :deep(.eat-summary),
.embodied-workspace :deep(.eat-empty-hint) {
  font-size: var(--ew-font-helper);
}
.ew-header {
  position: relative;
  display: flex;
  align-items: center;
  gap: 16px;
  min-height: 64px;
  padding: 0 16px;
  border-radius: 8px;
  background: var(--dm-bg-container);
}
.ew-identity,
.ew-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.ew-identity {
  flex: 1;
}
.ew-actions {
  flex: none;
}
.ew-submit:not(:disabled) {
  background: #1677ff;
  border-color: #1677ff;
  color: #fff;
}
.ew-submit:not(:disabled):hover {
  background: #4096ff;
  border-color: #4096ff;
}
.ew-submit:not(:disabled):active {
  background: #0958d9;
  border-color: #0958d9;
}
.ew-episode-select {
  width: max-content;
  max-width: 100%;
  min-width: 0;
  flex: 0 1 auto;
  order: 1;
}
.embodied-workspace .ew-episode-select {
  font-size: 14px;
}
.ew-episode-select :deep(.ant-select-selection-item),
.ew-episode-select :deep(.ant-select-selection-placeholder) {
  padding-inline-end: 23px;
  font-size: 16px;
}
.ew-episode-select :deep(.ant-select-selection-item),
.ew-episode-select :deep(.ant-select-arrow) {
  color: var(--dm-primary);
  font-weight: 600;
}
.ew-media-tag {
  order: 3;
  margin: 0;
  border-radius: 12px;
  font-size: 0.12rem;
}

.ew-grid {
  min-height: 0;
  flex: 1;
  display: grid;
  gap: 12px;
  grid-template-columns: clamp(240px, 17vw, 320px) minmax(0, 1fr) clamp(
      380px,
      26vw,
      500px
    );
  grid-template-rows: minmax(0, 1fr) 176px;
}
.ew-grid--collapsed {
  grid-template-columns: 56px minmax(0, 1fr) clamp(380px, 26vw, 500px);
}
.ew-center {
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  background: #111827;
  border-radius: 8px;
}
.ew-center > * {
  width: 100%;
  height: 100%;
}
.ew-timeline {
  grid-column: 1 / -1;
  grid-row: 2;
  width: 100%;
}
@media (max-width: 1500px) {
  .ew-media-tag {
    display: none;
  }
  .ew-actions {
    gap: 6px;
  }
}
@media (max-height: 850px) {
  .ew-grid {
    grid-template-rows: minmax(0, 1fr) 166px;
  }
}
</style>

<style>
/* 弹层挂在body，使用页面专属类限定作用域。 */
.ew-episode-dropdown .ant-select-item {
  font-size: 14px;
}
</style>
