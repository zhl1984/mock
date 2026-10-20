<script setup lang="ts">
import {
  CheckCircleFilled,
  CheckOutlined,
  SaveOutlined,
  SyncOutlined,
  UndoOutlined,
  RedoOutlined,
  LeftOutlined,
  RightOutlined,
} from "@ant-design/icons-vue";
import TaskPanel from "./components/TaskPanel.vue";
import EpisodePlayer from "./components/EpisodePlayer.vue";
import ActionTimeline from "./components/ActionTimeline.vue";
import AnnotationPanel from "./components/AnnotationPanel.vue";
import QualityPanel from "./components/QualityPanel.vue";
import { useWorkbench } from "./useWorkbench";

const {
  t,
  draft,
  snapshot,
  dirty,
  locked,
  canUndo,
  canRedo,
  issues,
  saveState,
  episode,
  currentAction,
  currentTargets,
  currentTarget,
  currentMs,
  leftCollapsed,
  rightCollapsed,
  activeTab,
  qualityDrawer,
  showGuide,
  loadError,
  guideKeys,
  atStart,
  atEnd,
  progress,
  gridStyle,
  saveCaption,
  saveClass,
  handleLoad,
  handleSeek,
  handleSelect,
  handleUpdate,
  handleTimelineUpdate,
  handleAdd,
  handleCopy,
  handleDelete,
  handleSave,
  handleSubmit,
  handleSample,
  handleTargetUpdate,
  handleTargetAdd,
  handleEventAdd,
  handleEventUpdate,
  handleEventRemove,
  handleLocate,
  handleResolve,
  handleTab,
  handleTargetTab,
  handleTargetSelect,
  handleLeftToggle,
  handleRightToggle,
  handleGuide,
  handleQuality,
} = useWorkbench();
</script>

<template>
  <main
    class="embodied-annotation-workbench font-base flex flex-column gap-12 pd-12"
    :style="gridStyle"
  >
    <template v-if="episode && !loadError">
      <header class="ew-toolbar items-center gap-12 pd-x-12">
        <div class="ew-meta items-center gap-8 flex-1">
          <strong>{{ episode.id }}</strong
          ><span class="ew-completion"
            >{{ t("embodiedWorkbench.completion") }}
            <b>{{ progress.completed }} / {{ progress.total }}</b></span
          >
        </div>
        <div class="ew-tools items-center gap-8">
          <span :class="saveClass" class="font-xs"
            ><CheckCircleFilled
              v-if="!dirty && snapshot?.savedAt"
            /><SyncOutlined v-else :spin="saveState === 'saving'" />
            {{ saveCaption }}</span
          ><a-tooltip :title="t('embodiedWorkbench.previous')">
            <a-button
              :disabled="atStart"
              :aria-label="t('embodiedWorkbench.previous')"
              @click="handleSample(-1)"
            >
              <template #icon><LeftOutlined /></template>
            </a-button>
          </a-tooltip>
          <a-tooltip :title="t('embodiedWorkbench.next')">
            <a-button
              :disabled="atEnd"
              :aria-label="t('embodiedWorkbench.next')"
              @click="handleSample(1)"
            >
              <template #icon><RightOutlined /></template>
            </a-button>
          </a-tooltip>
          <a-tooltip :title="t('embodiedWorkbench.undo')">
            <a-button
              :disabled="!canUndo"
              :aria-label="t('embodiedWorkbench.undo')"
              @click="draft.undo"
            >
              <template #icon><UndoOutlined /></template>
            </a-button>
          </a-tooltip>
          <a-tooltip :title="t('embodiedWorkbench.redo')">
            <a-button
              :disabled="!canRedo"
              :aria-label="t('embodiedWorkbench.redo')"
              @click="draft.redo"
            >
              <template #icon><RedoOutlined /></template>
            </a-button>
          </a-tooltip>
          <a-tooltip :title="t('embodiedWorkbench.draft')">
            <a-button
              :disabled="locked"
              :aria-label="t('embodiedWorkbench.draft')"
              @click="handleSave"
            >
              <template #icon><SaveOutlined /></template>
            </a-button>
          </a-tooltip>
          <a-tooltip
            :title="
              t(
                locked
                  ? 'embodiedWorkbench.submitted'
                  : 'embodiedWorkbench.submit',
              )
            "
          >
            <a-button
              type="primary"
              :disabled="locked"
              :aria-label="
                t(
                  locked
                    ? 'embodiedWorkbench.submitted'
                    : 'embodiedWorkbench.submit',
                )
              "
              @click="handleSubmit"
            >
              <template #icon><CheckOutlined /></template>
            </a-button>
          </a-tooltip>
        </div>
      </header>
      <div class="ew-workspace">
        <TaskPanel
          :episode="episode"
          :action-id="currentAction?.id"
          :collapsed="leftCollapsed"
          :locked="locked"
          @toggle="handleLeftToggle"
          @select="handleSelect"
          @add="handleAdd"
          @guide="handleGuide"
        />
        <section class="ew-center flex flex-column gap-12">
          <EpisodePlayer
            :episode-id="episode.id"
            :duration-ms="episode.durationMs"
            :fps="episode.fps"
            :current-ms="currentMs"
            :action="currentAction"
            :target="currentTarget"
            :locked="locked"
            @seek="handleSeek"
            @target="handleTargetTab"
            @boundary="handleUpdate"
          /><ActionTimeline
            :actions="episode.actions"
            :action-id="currentAction?.id"
            :current-ms="currentMs"
            :duration-ms="episode.durationMs"
            :fps="episode.fps"
            :locked="locked"
            @select="handleSelect"
            @seek="handleSeek"
            @update="handleTimelineUpdate"
            @copy="handleCopy"
            @remove="handleDelete"
          />
        </section>
        <AnnotationPanel
          :action="currentAction"
          :targets="currentTargets"
          :target-id="currentTarget?.id"
          :current-ms="currentMs"
          :fps="episode.fps"
          :duration-ms="episode.durationMs"
          :issues="issues"
          :active-tab="activeTab"
          :collapsed="rightCollapsed"
          :locked="locked"
          @toggle="handleRightToggle"
          @tab="handleTab"
          @update="handleUpdate"
          @target-select="handleTargetSelect"
          @target-update="handleTargetUpdate"
          @target-add="handleTargetAdd"
          @event-add="handleEventAdd"
          @event-update="handleEventUpdate"
          @event-remove="handleEventRemove"
          @seek="handleSeek"
          @locate="handleLocate"
          @resolve="handleResolve"
          @quality="handleQuality"
        />
      </div>
    </template>
    <a-result
      v-else
      status="error"
      :title="t('embodiedWorkbench.loadFailed')"
      :sub-title="draft.error.value || t('embodiedWorkbench.invalidContext')"
      ><template #extra
        ><a-button type="primary" @click="handleLoad">{{
          t("embodiedWorkbench.retry")
        }}</a-button></template
      ></a-result
    >
    <a-drawer
      v-model:open="qualityDrawer"
      :title="t('embodiedWorkbench.qualityTab')"
      :width="460"
      ><QualityPanel
        :issues="issues"
        :locked="locked"
        drawer
        @seek="handleLocate"
        @resolve="handleResolve"
    /></a-drawer>
    <a-modal
      v-model:open="showGuide"
      :title="t('embodiedWorkbench.guideTitle')"
      :cancel-text="t('embodiedWorkbench.cancel')"
      :ok-text="t('embodiedWorkbench.understood')"
      @ok="showGuide = false"
      ><p v-for="key in guideKeys" :key="key" class="m-y-12">
        {{ t(`embodiedWorkbench.${key}`) }}
      </p></a-modal
    >
  </main>
</template>

<style scoped>
.embodied-annotation-workbench {
  width: 100%;
  height: 100vh;
  height: 100dvh;
  min-width: 760px;
  overflow: hidden;
  color: var(--dm-text);
  background: var(--dm-bg-layout);
}
.ew-toolbar {
  flex: 0 0 auto;
  min-height: 50px;
  border: 1px solid var(--dm-border-2);
  border-radius: 8px;
  background: var(--dm-bg-container);
}
.ew-toolbar {
  flex-wrap: wrap;
  padding-block: 8px;
}
.ew-meta {
  flex-wrap: wrap;
  color: var(--dm-text-2);
}
.ew-meta > strong,
.ew-completion b {
  color: var(--dm-primary);
}
.ew-completion {
  padding-left: 12px;
  border-left: 1px solid var(--dm-border-2);
}
.ew-save {
  color: var(--dm-success);
  white-space: nowrap;
}
.ew-save--pending {
  color: var(--dm-warning);
}
.ew-workspace {
  display: grid;
  grid-template-columns: var(--ew-left) minmax(0, 1fr) var(--ew-right);
  gap: 12px;
  flex: 1;
  min-height: 0;
}
.ew-center {
  min-height: 0;
  min-width: 0;
}
@media (max-width: 1500px) {
  .ew-tools {
    margin-left: auto;
  }
  .ew-meta {
    font-size: inherit;
  }
  .ew-completion {
    display: none;
  }
}
@media (max-width: 1150px) {
  .ew-toolbar {
    gap: 8px;
  }
  .ew-workspace {
    grid-template-columns: var(--ew-left) minmax(0, 1fr);
    overflow-y: auto;
  }
  .ew-workspace > :last-child {
    grid-column: 1 / -1;
    min-height: 500px;
  }
  .ew-center {
    min-height: 600px;
  }
  .ew-workspace > :first-child {
    max-height: 600px;
  }
}
@media (max-width: 780px) {
  .embodied-annotation-workbench {
    min-width: 360px;
    overflow-y: auto;
    height: auto;
    min-height: 100dvh;
  }
  .ew-workspace {
    display: flex;
    flex-direction: column;
    overflow: visible;
  }
  .ew-center {
    min-height: 650px;
  }
  .ew-tools {
    flex-wrap: wrap;
  }
  .ew-meta {
    flex-basis: 100%;
  }
}
</style>
