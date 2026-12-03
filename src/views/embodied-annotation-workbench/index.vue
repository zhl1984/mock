<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import {
  CheckCircleFilled,
  SyncOutlined,
  LeftOutlined,
  RightOutlined,
  RollbackOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  CommentOutlined,
  DownloadOutlined,
} from "@ant-design/icons-vue";
import { message } from "ant-design-vue";
import { formatWorkbenchElapsedTime } from "@/views/image-annotation-workbench/time";
import { useThemeStore } from "@/stores/theme";
import WorkbenchSidebar from "./components/WorkbenchSidebar.vue";
import EpisodePlayer from "./components/EpisodePlayer.vue";
import ActionTimeline from "./components/ActionTimeline.vue";
import WorkbenchInspector from "./components/WorkbenchInspector.vue";
import EpisodeSemantics from "./components/EpisodeSemantics.vue";
import { useWorkbench } from "./useWorkbench";

const {
  t,
  prefix,
  draft,
  context,
  isReviewMode,
  snapshot,
  dirty,
  locked,
  canUndo,
  canRedo,
  saveState,
  episode,
  template,
  currentAction,
  currentTarget,
  currentTargets,
  targetColors,
  currentMs,
  actionId,
  targetId,
  activeCameraId,
  tab,
  view,
  unit,
  checked,
  visibleIssues,
  showValidation,
  warningCount,
  linkedObjects,
  frameCount,
  saveCaption,
  atStart,
  atEnd,
  loading,
  loadError,
  templateError,
  showGuide,
  showShortcuts,
  preview,
  aiAnalyzing,
  aiProgressText,
  drawing,
  handleLoad,
  handleTemplateLoad,
  handleCameraChange,
  handleSeek,
  handleSelect,
  handleTab,
  handleUpdate,
  handleActionCategory,
  handleResolveIssue,
  handleEpisodeUpdate,
  handleAdd,
  handleTimelineUpdate,
  handleFillGap,
  handleAiPreCut,
  handleSnapGaps,
  handleBoundary,
  handleSplit,
  handleDelete,
  handleLocate,
  handleConfirm,
  handleSave,
  handleExport,
  handleCheck,
  handleSubmit,
  handleSample,
  handleTheme,
  handleBack,
  handleUnit,
  handleTargetSelect,
  handleObjectAdd,
  handleInspectorView,
  handleNewObject,
  handleAssociate,
  handleRemoveRecord,
  handleCancelDraw,
  handleDraw,
  handleTargetUpdate,
  handleCategory,
  handleAttribute,
  handleInvalidDraft,
} = useWorkbench();
const elapsedSeconds = ref(0);
const elapsedText = computed(() =>
  formatWorkbenchElapsedTime(elapsedSeconds.value),
);
const modeText = computed(() =>
  t(prefix + (isReviewMode.value ? "review.mode" : "review.annotationMode")),
);
const reviewDialog = ref<"comment" | "reject" | null>(null);
const theme = useThemeStore();
const rejectModalClass = computed(() =>
  theme.isDark ? "designer-modal" : "designer-modal designer-modal--light",
);
const reviewReason = ref("");
const reviewType = ref<"must-fix" | "suggestion">("must-fix");
const reviewComment = ref<{
  reason: string;
  type: "must-fix" | "suggestion";
}>();
let elapsedTimer: number | undefined;

/** 本轮仅演示审核弹窗，样本切换后清理界面意见，不改原始标注。 */
function handleReviewOpen(kind: "comment" | "reject"): void {
  reviewDialog.value = kind;
  // 仅批注表单需要恢复当前样本已填的内容。
  if (kind === "comment") {
    reviewReason.value = reviewComment.value?.reason ?? "";
    reviewType.value = reviewComment.value?.type ?? "must-fix";
  }
}
/** 保持2D的弹窗确认反馈；批注在当前样本展示，结论不提交业务接口。 */
function handleReviewConfirm(): void {
  if (reviewDialog.value === "comment") {
    if (!reviewReason.value.trim()) {
      message.warning(t(prefix + "review.commentRequired"));
      return;
    }
    reviewComment.value = {
      reason: reviewReason.value.trim(),
      type: reviewType.value,
    };
  } else if (reviewDialog.value === "reject") {
    // 驳回确认沿用现有反馈，与独立批注分开。
    message.warning(t(prefix + "review.rejected"));
  }
  reviewDialog.value = null;
}
/** 通过沿用2D直接反馈的交互，本轮不扩展审核保存流程。 */
function handleReviewPass(): void {
  message.success(t(prefix + "review.passed"));
}
watch(
  () => context.value.itemId,
  () => {
    reviewDialog.value = null;
    reviewComment.value = undefined;
  },
);
// 与VLA顶部同功能按钮使用相同线框路径；业务处理保持原有入口。
const toolbarPaths = {
  undo: "M9 5 4 10l5 5M4 10h9a6 6 0 0 1 0 12",
  redo: "m15 5 5 5-5 5m5-5h-9a6 6 0 0 0 0 12",
  save: "M5 3h12l4 4v14H3V3h2m2 0v6h10V3M7 21v-8h10v8",
  submit: "M7 17 17 7M7 7h10v10",
  help: "M9.2 8.5a3 3 0 1 1 5 2.2c-1.5 1-2.2 1.3-2.2 3M12 17h.01",
  theme:
    "M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5",
};
const workspace = ref<HTMLElement | null>(null);
const center = ref<HTMLElement | null>(null);
const centerWidth = ref<number>();
const workspaceStyle = computed(() => ({
  "--ew-center-width": centerWidth.value ? `${centerWidth.value}px` : undefined,
}));
let layoutObserver: ResizeObserver | undefined;

/** 固定紧凑时间轴高度后尽量放大16:9画面，同时保留两侧面板的编辑宽度。 */
function handleLayoutResize(): void {
  const element = workspace.value;
  const media = center.value;
  if (!element || !media) return;
  const isOpenOrMultiview =
    episode.value?.embodiedMode === "open-vocabulary" ||
    (episode.value?.cameras?.length ?? 0) > 1;
  // 外围20px、两个10px列间隔及一个行间隔计入可用空间。
  const availableWidth = Math.max(470, element.clientWidth - 300 - 380 - 40);
  // 开放与多视角模式不强制 16:9 缩放上限，居中画布与腕部视角直接铺满全部可用宽度与高度。
  if (isOpenOrMultiview) {
    if (
      centerWidth.value === undefined ||
      Math.abs(centerWidth.value - availableWidth) > 1
    ) {
      centerWidth.value = availableWidth;
    }
    return;
  }
  const availableHeight =
    element.clientHeight -
    Math.max(180, Math.min(240, window.innerHeight * 0.21)) -
    30;
  const fittedWidth = Math.max(
    470,
    Math.min(availableWidth, (Math.max(0, availableHeight) * 16) / 9),
  );
  // 小于一像素的差异不触发二次布局，避免观察器反馈循环。
  if (
    centerWidth.value === undefined ||
    Math.abs(centerWidth.value - fittedWidth) > 1
  )
    centerWidth.value = fittedWidth;
}
onMounted(() => {
  const startedAt = Date.now();
  // 取真实经过时间，后台标签页的定时器降频不会丢失计时。
  elapsedTimer = window.setInterval(() => {
    elapsedSeconds.value = Math.floor((Date.now() - startedAt) / 1000);
  }, 1000);
  window.addEventListener("resize", handleLayoutResize);
  // 旧浏览器使用窗口尺寸事件，测试环境同样不依赖不存在的观察器。
  if (typeof ResizeObserver === "undefined") return;
  layoutObserver = new ResizeObserver(handleLayoutResize);
  if (workspace.value) layoutObserver.observe(workspace.value);
  if (center.value) layoutObserver.observe(center.value);
});
watch(
  [
    workspace,
    center,
    () => episode.value?.cameras?.length ?? 0,
    () => episode.value?.gripperSeries?.length ?? 0,
  ],
  ([element, media], [previousElement, previousMedia]) => {
    if (previousElement) layoutObserver?.unobserve(previousElement);
    if (previousMedia) layoutObserver?.unobserve(previousMedia);
    if (element) layoutObserver?.observe(element);
    if (media) layoutObserver?.observe(media);
    handleLayoutResize();
  },
  { flush: "post" },
);
onBeforeUnmount(() => {
  window.clearInterval(elapsedTimer);
  layoutObserver?.disconnect();
  window.removeEventListener("resize", handleLayoutResize);
});
</script>

<template>
  <main class="embodied-annotation-workbench font-base flex-column">
    <template v-if="episode && !loadError">
      <header class="ew-toolbar items-center gap-8 pd-x-16">
        <div class="ew-episode flex-1 items-center gap-12">
          <strong>{{ episode.id }}</strong>
          <span
            class="ew-mode items-center gap-6 font-sm"
            :class="{ 'ew-mode--review': isReviewMode }"
            ><i />{{ modeText }}</span
          >
          <time
            class="ew-elapsed font-base"
            :aria-label="t(prefix + 'review.elapsed')"
            >{{ elapsedText }}</time
          >
        </div>
        <span
          :class="[
            'ew-save font-xs items-center gap-4',
            { 'ew-save--saved': !dirty && snapshot?.savedAt },
          ]"
          aria-live="polite"
          ><CheckCircleFilled v-if="!dirty && snapshot?.savedAt" /><SyncOutlined
            v-else-if="saveState === 'saving'"
            spin
          />{{ saveCaption }}</span
        >
        <a-tooltip :title="t('embodiedWorkbench.previous')"
          ><a-button
            :disabled="atStart || loading"
            :aria-label="t('embodiedWorkbench.previous')"
            @click="handleSample(-1)"
            ><template #icon><LeftOutlined /></template></a-button
        ></a-tooltip>
        <a-tooltip :title="t('embodiedWorkbench.next')"
          ><a-button
            :disabled="atEnd || loading"
            :aria-label="t('embodiedWorkbench.next')"
            @click="handleSample(1)"
            ><template #icon><RightOutlined /></template></a-button
        ></a-tooltip>
        <a-tooltip v-if="!isReviewMode" :title="t('embodiedWorkbench.undo')"
          ><a-button
            :disabled="!canUndo"
            :aria-label="t('embodiedWorkbench.undo')"
            @click="draft.undo"
            ><template #icon
              ><svg
                class="ew-toolbar-icon"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path :d="toolbarPaths.undo" /></svg></template></a-button
        ></a-tooltip>
        <a-tooltip v-if="!isReviewMode" :title="t('embodiedWorkbench.redo')"
          ><a-button
            :disabled="!canRedo"
            :aria-label="t('embodiedWorkbench.redo')"
            @click="draft.redo"
            ><template #icon
              ><svg
                class="ew-toolbar-icon"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path :d="toolbarPaths.redo" /></svg></template></a-button
        ></a-tooltip>
        <a-tooltip v-if="!isReviewMode" :title="t('embodiedWorkbench.draft')"
          ><a-button
            :disabled="locked || saveState === 'saving'"
            :loading="saveState === 'saving'"
            :aria-label="t('embodiedWorkbench.draft')"
            @click="handleSave"
            ><template #icon
              ><svg
                class="ew-toolbar-icon"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path :d="toolbarPaths.save" /></svg></template></a-button
        ></a-tooltip>
        <a-tooltip
          v-if="!isReviewMode"
          :title="
            t(
              locked
                ? 'embodiedWorkbench.submitted'
                : 'embodiedWorkbench.submit',
            )
          "
          ><a-button
            type="primary"
            :disabled="locked || !template"
            :aria-label="
              t(
                locked
                  ? 'embodiedWorkbench.submitted'
                  : 'embodiedWorkbench.submit',
              )
            "
            @click="handleCheck"
            ><template #icon
              ><svg
                class="ew-toolbar-icon"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path :d="toolbarPaths.submit" /></svg></template></a-button
        ></a-tooltip>
        <template v-else>
          <a-tooltip :title="t(prefix + 'review.reject')"
            ><a-button
              class="ew-review-button"
              :aria-label="t(prefix + 'review.reject')"
              @click="handleReviewOpen('reject')"
              ><template #icon><RollbackOutlined /></template></a-button
          ></a-tooltip>
          <a-tooltip :title="t(prefix + 'review.pass')"
            ><a-button
              class="ew-review-button"
              :aria-label="t(prefix + 'review.pass')"
              @click="handleReviewPass"
              ><template #icon><CheckCircleOutlined /></template></a-button
          ></a-tooltip>
        </template>
        <a-tooltip :title="t(prefix + 'exportStandard')">
          <a-button
            :aria-label="t(prefix + 'exportStandard')"
            @click="handleExport"
          >
            <template #icon><DownloadOutlined /></template>
          </a-button>
        </a-tooltip>
        <div class="ew-settings items-center gap-8 pd-l-12 m-l-4">
          <a-tooltip :title="t(prefix + 'shortcuts')">
            <a-button
              :aria-label="t(prefix + 'shortcuts')"
              @click="showShortcuts = true"
            >
              <template #icon
                ><svg
                  class="ew-toolbar-icon"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path :d="toolbarPaths.help" />
                  <circle cx="12" cy="12" r="10" /></svg
              ></template>
            </a-button>
          </a-tooltip>
          <a-tooltip :title="t(prefix + 'theme')">
            <a-button :aria-label="t(prefix + 'theme')" @click="handleTheme">
              <template #icon
                ><svg
                  class="ew-toolbar-icon"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path :d="toolbarPaths.theme" />
                  <circle cx="12" cy="12" r="4" /></svg
              ></template>
            </a-button>
          </a-tooltip>
        </div>
      </header>
      <div
        ref="workspace"
        :class="[
          'ew-workspace gap-10 pd-10',
          {
            'ew-workspace--open':
              episode.embodiedMode === 'open-vocabulary' ||
              (episode.cameras?.length ?? 0) > 1,
          },
        ]"
        :style="workspaceStyle"
      >
        <WorkbenchSidebar
          :episode="episode"
          :action-id="actionId"
          :tab="tab"
          :checked="checked"
          :issues="visibleIssues"
          @tab="handleTab"
          @select="handleSelect"
          @guide="showGuide = true"
          @locate="handleLocate"
          @recheck="handleCheck"
          @preview="handleCheck"
        >
          <template #sample>
            <EpisodeSemantics
              :episode="episode"
              :template="template"
              :locked="locked"
              :issues="visibleIssues"
              :show-validation="checked"
              @episode="handleEpisodeUpdate"
              @attribute="handleAttribute"
              @invalid-draft="handleInvalidDraft"
              @focusout="draft.endGroup"
            />
          </template>
        </WorkbenchSidebar>
        <section
          ref="center"
          :class="[
            'ew-center flex-column',
            {
              'ew-center--fill':
                episode.embodiedMode === 'open-vocabulary' ||
                (episode.cameras?.length ?? 0) > 1,
            },
          ]"
        >
          <EpisodePlayer
            :episode-id="episode.id"
            :video-url="episode.video?.url"
            :cameras="episode.cameras"
            :active-camera-id="activeCameraId"
            :open-vocabulary="episode.embodiedMode === 'open-vocabulary'"
            :duration-ms="episode.durationMs"
            :fps="episode.fps"
            :current-ms="currentMs"
            :action="currentAction"
            :targets="currentTargets"
            :target-colors="targetColors"
            :active-target-id="targetId"
            :drawing="drawing"
            :locked="locked"
            @seek="handleSeek"
            @target="handleTargetSelect"
            @add-object="handleObjectAdd"
            @draw="handleDraw"
            @cancel-draw="handleCancelDraw"
            @boundary="handleUpdate"
            @camera-change="handleCameraChange"
          />
        </section>
        <aside v-if="templateError" class="ew-template-error pd-20">
          <h2 class="font-md">{{ t(prefix + "templateFailed") }}</h2>
          <a-alert
            class="m-y-16"
            type="error"
            :message="templateError"
            show-icon
          /><a-button @click="handleTemplateLoad">{{
            t(prefix + "retry")
          }}</a-button>
        </aside>
        <WorkbenchInspector
          v-else
          :episode="episode"
          :action="currentAction"
          :target="currentTarget"
          :template="template"
          :cameras="episode.cameras"
          :active-camera-id="activeCameraId"
          :view="view"
          :unit="unit"
          :current-ms="currentMs"
          :locked="locked"
          :review-mode="isReviewMode"
          :issues="visibleIssues"
          :show-validation="showValidation"
          @action="handleUpdate"
          @episode="handleEpisodeUpdate"
          @target="handleTargetUpdate"
          @attribute="handleAttribute"
          @invalid-draft="handleInvalidDraft"
          @action-category="handleActionCategory"
          @resolve-issue="handleResolveIssue"
          @category="handleCategory"
          @new-object="handleNewObject"
          @associate="handleAssociate"
          @inspector-view="handleInspectorView"
          @select-target="handleTargetSelect"
          @select-camera="handleCameraChange"
          @remove-record="handleRemoveRecord"
          @back="handleBack"
          @confirm="handleConfirm"
          @remove="handleDelete"
          @boundary="handleBoundary"
          @seek="handleSeek"
          @focusout="draft.endGroup"
          ><template #review>
            <div class="items-center gap-8 m-b-16">
              <strong>{{ t(prefix + "review.tab") }}</strong
              ><a-tooltip :title="t('imageAnnotationWorkbench.sampleComment')"
                ><a-button
                  class="ew-review-button"
                  :aria-label="t('imageAnnotationWorkbench.sampleComment')"
                  @click="handleReviewOpen('comment')"
                  ><template #icon><CommentOutlined /></template></a-button
              ></a-tooltip>
            </div>
            <article v-if="reviewComment" class="ew-review-comment pd-16">
              <div class="flex-between gap-8 m-b-12">
                <strong>{{ t("imageAnnotationWorkbench.sampleName") }}</strong
                ><a-tag
                  :color="
                    reviewComment.type === 'must-fix' ? 'error' : 'warning'
                  "
                  >{{
                    t(
                      reviewComment.type === "must-fix"
                        ? "imageAnnotationWorkbench.mustFix"
                        : "imageAnnotationWorkbench.suggestion",
                    )
                  }}</a-tag
                >
              </div>
              <p class="m-0">{{ reviewComment.reason }}</p>
            </article>
            <a-empty
              v-else
              :description="t(prefix + 'review.empty')"
            /> </template
        ></WorkbenchInspector>
        <ActionTimeline
          class="ew-timeline"
          :actions="episode.actions"
          :targets="currentTargets"
          :gripper-series="episode.gripperSeries"
          :open-vocabulary="episode.embodiedMode === 'open-vocabulary'"
          :ai-loading="aiAnalyzing"
          :ai-progress-text="aiProgressText"
          :thumbnail-atlas="episode.video?.thumbnailAtlas ?? null"
          :action-id="actionId"
          :current-ms="currentMs"
          :duration-ms="episode.durationMs"
          :fps="episode.fps"
          :locked="locked"
          :unit="unit"
          @select="handleSelect"
          @seek="handleSeek"
          @unit="handleUnit"
          @add="handleAdd()"
          @split="handleSplit"
          @boundary="handleBoundary"
          @target="handleTargetSelect"
          @update="handleTimelineUpdate"
          @fill-gap="handleFillGap"
          @ai-pre-cut="handleAiPreCut"
          @snap-gaps="handleSnapGaps"
          @remove="handleDelete"
        />
      </div>
    </template>
    <a-result
      v-else-if="loadError"
      status="error"
      :title="t('embodiedWorkbench.loadFailed')"
      :sub-title="loadError"
      ><template #extra
        ><a-button type="primary" @click="handleLoad">{{
          t(prefix + "retry")
        }}</a-button></template
      ></a-result
    >
    <a-spin v-else class="ew-loading" size="large" />

    <a-modal
      :open="reviewDialog === 'reject'"
      :title="t('imageAnnotationWorkbench.rejectTitle')"
      :ok-text="t('imageAnnotationWorkbench.confirmReject')"
      :cancel-text="t('common.cancel')"
      :wrap-class-name="rejectModalClass"
      :width="480"
      centered
      @ok="handleReviewConfirm"
      @cancel="reviewDialog = null"
    >
      <template #closeIcon><CloseCircleOutlined /></template>
      {{ t("imageAnnotationWorkbench.rejectMessage") }}
    </a-modal>

    <a-modal
      :open="reviewDialog === 'comment'"
      :title="t('imageAnnotationWorkbench.sampleComment')"
      :ok-text="t('imageAnnotationWorkbench.saveComment')"
      :cancel-text="t('common.cancel')"
      centered
      @ok="handleReviewConfirm"
      @cancel="reviewDialog = null"
    >
      <a-form layout="vertical">
        <a-form-item :label="t('imageAnnotationWorkbench.commentContent')">
          <a-textarea
            v-model:value="reviewReason"
            :rows="1"
            :placeholder="t('imageAnnotationWorkbench.commentPlaceholder')"
          />
        </a-form-item>
        <a-form-item :label="t('imageAnnotationWorkbench.commentType')">
          <a-radio-group v-model:value="reviewType">
            <a-radio value="must-fix">{{
              t("imageAnnotationWorkbench.mustFix")
            }}</a-radio>
            <a-radio value="suggestion">{{
              t("imageAnnotationWorkbench.suggestion")
            }}</a-radio>
          </a-radio-group>
        </a-form-item>
      </a-form>
    </a-modal>

    <a-modal
      v-model:open="preview"
      :title="t(prefix + 'previewTitle')"
      :width="640"
      :confirm-loading="saveState === 'saving'"
      :ok-text="t(prefix + 'confirmSubmit')"
      :cancel-text="t('embodiedWorkbench.cancel')"
      centered
      @ok="handleSubmit"
    >
      <p>{{ t(prefix + "previewHint") }}</p>
      <a-alert
        v-if="warningCount"
        class="m-y-16"
        type="warning"
        :message="t(prefix + 'previewWarnings', { count: warningCount })"
        show-icon
      />
      <p class="m-t-16">{{ episode?.taskDescription }}</p>
      <div class="ew-preview-counts m-y-16">
        <span>{{
          t(prefix + "segmentCount", { count: episode?.actions.length })
        }}</span
        ><span>{{
          t(prefix + "targetCount", { count: linkedObjects.length })
        }}</span
        ><span>{{ t(prefix + "frameCount", { count: frameCount }) }}</span
        ><span>{{ t(prefix + "taskSemantics") }}</span>
      </div>
    </a-modal>
    <a-modal
      v-model:open="showGuide"
      :title="t(prefix + 'guideTitle')"
      :footer="null"
      centered
      ><p class="m-b-16">{{ episode?.taskDescription }}</p>
      <p class="ew-guide-copy">{{ t(prefix + "guideContent") }}</p></a-modal
    >
    <a-modal
      v-model:open="showShortcuts"
      :title="t(prefix + 'shortcutTitle')"
      :footer="null"
      centered
      ><ul class="ew-shortcut-list">
        <li>{{ t(prefix + "shortcutPlayback") }}</li>
        <li>{{ t(prefix + "shortcutBoundary") }}</li>
        <li>{{ t(prefix + "shortcutDrawing") }}</li>
        <li>{{ t(prefix + "shortcutHistory") }}</li>
      </ul>
      <p class="ew-muted font-xs m-t-16">
        {{ t(prefix + "shortcutHint") }}
      </p></a-modal
    >
  </main>
</template>

<style scoped>
.embodied-annotation-workbench {
  height: 100vh;
  min-height: 680px;
  width: 100%;
  overflow: auto;
  background: var(--dm-bg-layout);
  color: var(--dm-text);
}
.ew-toolbar {
  flex-shrink: 0;
  min-height: 60px;
  background: var(--dm-bg-container);
  border-bottom: 1px solid var(--dm-border-2);
  white-space: nowrap;
}
.ew-episode strong {
  display: block;
  font-weight: 500;
}
.ew-mode {
  color: var(--dm-text-2);
}
.ew-mode i {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--dm-primary);
}
.ew-mode--review i {
  background: #9254de;
}
.ew-elapsed {
  min-width: 52px;
  padding-left: 12px;
  border-left: 1px solid var(--dm-border-2);
  font-variant-numeric: tabular-nums;
  color: var(--dm-text-2);
}
.ew-review-button.ant-btn-icon-only {
  width: 30px;
  height: 30px;
  padding: 0;
  border-radius: 4px;
  box-shadow: none;
}
.ew-review-comment {
  border: 1px solid var(--dm-border-2);
  border-radius: 8px;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}
.ew-toolbar :deep(.ant-btn-icon-only) {
  width: 32px;
  height: 32px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  border-radius: 5px;
  border-color: var(--dm-border);
  box-shadow: none;
}
.ew-toolbar :deep(.ant-btn-primary) {
  border-color: var(--dm-primary);
}
.ew-toolbar :deep(.ant-btn:not(.ant-btn-primary):not(:disabled)) {
  background: var(--dm-bg-container);
  color: var(--dm-text);
}
.ew-toolbar :deep(.ant-btn:hover:not(:disabled)) {
  border-color: var(--dm-primary);
}
.ew-toolbar :deep(.ant-btn:not(.ant-btn-primary):hover:not(:disabled)) {
  color: var(--dm-primary);
}
.ew-toolbar-icon {
  width: 16px;
  height: 16px;
  display: block;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.7;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.ew-save {
  color: var(--dm-text-3);
}
.ew-save--saved {
  color: var(--dm-success);
}
.ew-settings {
  border-left: 1px solid var(--dm-border-2);
}
.ew-workspace {
  display: grid;
  grid-template-columns:
    minmax(300px, 0.7fr) minmax(0, var(--ew-center-width, 1fr))
    minmax(380px, 1fr);
  grid-template-rows: minmax(0, 1fr) clamp(180px, 21vh, 240px);
  flex: 1;
  min-height: 0;
  overflow: hidden;
  background: var(--dm-bg-layout);
}
.ew-workspace--open {
  grid-template-rows: minmax(0, 1fr) clamp(200px, 25vh, 270px);
}
/* 分区独立圆角卡片，间隔和外边距由工作区布局背景表达。 */
.ew-workspace :deep(.workbench-sidebar),
.ew-workspace :deep(.episode-player),
.ew-workspace :deep(.workbench-inspector),
.ew-workspace :deep(.action-timeline) {
  border: 0;
  border-radius: 8px;
  overflow: hidden;
}
.ew-center {
  min-height: 0;
  min-width: 0;
}
.ew-center > :first-child {
  flex: 0 0 auto;
  width: 100%;
  min-height: 0;
}
.ew-center--fill > :first-child {
  flex: 1 1 0;
  height: 100%;
}
.ew-timeline {
  grid-column: 1 / -1;
  grid-row: 2;
  min-height: 0;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}
.ew-timeline :deep(.at-scroll) {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
}
.ew-timeline :deep(.at-heading) {
  flex-shrink: 0;
}
.ew-template-error {
  background: var(--dm-bg-container);
  border: 1px solid var(--dm-border-2);
  border-radius: 8px;
}
.ew-loading {
  margin: auto;
}
.ew-muted {
  color: var(--dm-text-3);
}
.ew-preview-counts {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}
.ew-preview-counts span {
  padding: 14px;
  border: 1px solid var(--dm-border-2);
  border-radius: 6px;
}
.ew-shortcut-list {
  padding-left: 18px;
  line-height: 2.2;
}
.ew-guide-copy {
  line-height: 1.9;
}
@media (max-width: 1200px) {
  .ew-toolbar,
  .ew-workspace {
    min-width: 1200px;
  }
}
</style>
