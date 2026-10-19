<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { MenuFoldOutlined, MenuUnfoldOutlined } from "@ant-design/icons-vue";
import type { AnnotationEpisode, TaskSnapshot } from "../domain/model";
import { orderedClips } from "../domain/timeline";
import { isClipComplete } from "../domain/clips";
const props = defineProps<{
  snapshot: TaskSnapshot;
  episode?: AnnotationEpisode;
  collapsed: boolean;
}>();
const emit = defineEmits<{
  toggle: [];
  change: [value: { name: string; description: string }];
}>();
const { t } = useI18n();
const segments = computed(() =>
  orderedClips(props.episode?.clips ?? []).map((clip) => ({
    id: clip.id,
    done: isClipComplete(
      clip,
      props.episode!.media.frameTable,
      props.snapshot.task.config,
    ),
    label:
      props.snapshot.task.config.actionNames.find(
        (option) => option.value === clip.actionValue,
      )?.label ?? clip.actionValue,
  })),
);
const done = computed(() => segments.value.filter((item) => item.done).length);
/** 任务字段共享更新，不绑定到当前Episode副本。 */
function handleName(value: string): void {
  emit("change", { name: value, description: props.snapshot.task.description });
}
/** 描述允许保存草稿，不擅自截断尚未确认的字数范围。 */
function handleDescription(value: string): void {
  emit("change", { name: props.snapshot.task.name, description: value });
}
</script>
<template>
  <aside class="embodied-task-panel">
    <header class="etp-header">
      <strong v-if="!collapsed" class="font-md">{{
        t("embodiedWorkspace.task")
      }}</strong
      ><a-button
        type="text"
        :aria-label="
          t(
            collapsed
              ? 'embodiedWorkspace.expand'
              : 'embodiedWorkspace.collapse',
          )
        "
        @click="emit('toggle')"
        ><MenuUnfoldOutlined v-if="collapsed" /><MenuFoldOutlined v-else
      /></a-button>
    </header>
    <div v-if="!collapsed" class="etp-body">
      <a-form layout="vertical"
        ><a-form-item :label="t('embodiedWorkspace.taskName')" required
          ><a-input
            :value="snapshot.task.name"
            :aria-label="t('embodiedWorkspace.taskName')"
            @update:value="handleName" /></a-form-item
        ><a-form-item :label="t('embodiedWorkspace.taskDescription')" required
          ><a-textarea
            :value="snapshot.task.description"
            :rows="5"
            :aria-label="t('embodiedWorkspace.taskDescription')"
            @update:value="handleDescription" /></a-form-item
      ></a-form>
      <section class="etp-progress">
        <div class="etp-progress-heading">
          <strong>{{ t("embodiedWorkspace.progress") }}</strong
          ><span>{{ done }}/{{ segments.length }}</span>
        </div>
        <div class="etp-segmented-progress">
          <div class="etp-segments">
            <a-progress
              v-if="!segments.length"
              class="etp-segment"
              :percent="0"
              :show-info="false"
              :stroke-width="8"
              trail-color="var(--dm-border-2)"
              :aria-label="t('embodiedWorkspace.progress')"
            />
            <a-tooltip
              v-for="segment in segments"
              :key="segment.id"
              :title="`${segment.label} · ${t(segment.done ? 'embodiedWorkspace.completed' : 'embodiedWorkspace.incomplete')}`"
              ><a-progress
                class="etp-segment"
                :percent="segment.done ? 100 : 0"
                :show-info="false"
                :stroke-width="8"
                stroke-color="var(--dm-primary)"
                trail-color="var(--dm-border-2)"
            /></a-tooltip>
          </div>
          <span
            >{{
              segments.length ? Math.round((done / segments.length) * 100) : 0
            }}%</span
          >
        </div>
        <p>{{ t("embodiedWorkspace.progressHintV2") }}</p>
      </section>
    </div>
  </aside>
</template>
<style scoped>
.embodied-task-panel {
  background: var(--dm-bg-container);
  border-radius: 8px;
  min-height: 0;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}
.etp-header {
  min-height: 48px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 8px;
  border-bottom: 1px solid var(--dm-border-2);
}
.etp-header strong {
  padding-left: 8px;
}
.etp-body {
  padding: 24px 16px;
  overflow: auto;
}
.etp-progress {
  border-top: 1px solid var(--dm-border-2);
  padding: 16px 0;
}
.etp-progress p {
  margin-bottom: 0;
}
.etp-progress p {
  color: var(--dm-text-3);
}
.etp-segmented-progress {
  display: flex;
  align-items: center;
  gap: 8px;
}
.etp-segments {
  display: flex;
  flex: 1;
  min-width: 0;
  gap: 4px;
}
.etp-segment {
  flex: 1;
  min-width: 0;
  margin: 0;
}
.etp-progress-heading {
  margin-bottom: 8px;
  display: flex;
  justify-content: space-between;
  gap: 4px;
  align-items: center;
}
.etp-progress-heading span {
  color: var(--dm-primary);
}
.etp-header-actions {
  display: flex;
  align-items: center;
  gap: 6px;
}

.etp-body :deep(.ant-form-item) {
  margin-bottom: 24px;
}
.etp-progress p {
  font-size: 0.12rem;
  margin-top: 6px;
}
</style>
