<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import {
  LeftOutlined,
  RightOutlined,
  PlusOutlined,
  InfoCircleOutlined,
} from "@ant-design/icons-vue";
import type { EmbodiedEpisode } from "@/api/embodied-annotation-workbench/types";
const props = defineProps<{
  episode: EmbodiedEpisode;
  actionId?: string;
  collapsed: boolean;
  locked: boolean;
}>();
const emit = defineEmits<{
  toggle: [];
  select: [id: string];
  add: [];
  guide: [];
}>();
const { t } = useI18n();
const progress = computed(() => {
  const total = props.episode.actions.filter(
    (action) => action.status !== "已跳过",
  ).length;
  const completed = props.episode.actions.filter(
    (action) => action.status === "已完成" || action.status === "已保存",
  ).length;
  return {
    total,
    completed,
    percent: total ? Math.round((completed / total) * 100) : 0,
  };
});
const rows = computed(() =>
  props.episode.actions.map((action) => ({
    ...action,
    className: [
      "tp-action",
      action.id === props.actionId ? "tp-action--active" : "",
    ],
    statusClass: [
      "tp-status",
      action.status === "已完成" || action.status === "已保存"
        ? "tp-status--success"
        : action.status === "待复核" || action.status === "已退回"
          ? "tp-status--error"
          : "tp-status--warning",
    ],
  })),
);
/** 折叠由父级调整整张工作台网格宽度。 */
function handleToggle() {
  emit("toggle");
}
/** 选择动作会同步播放器时间和右侧表单。 */
function handleSelect(id: string) {
  emit("select", id);
}
/** 增加动作使用当前时间生成新片段。 */
function handleAdd() {
  emit("add");
}
/** 打开当前具身业务的标注规范。 */
function handleGuide() {
  emit("guide");
}
</script>
<template>
  <aside class="task-panel flex flex-column">
    <div v-if="collapsed" class="flex-center pd-y-8">
      <a-button
        type="text"
        :aria-label="t('embodiedWorkbench.expand')"
        @click="handleToggle"
      >
        <template #icon><RightOutlined /></template>
      </a-button>
    </div>
    <template v-else>
      <div class="tp-heading flex-between pd-x-20 gap-8">
        <strong class="font-md">{{ t("embodiedWorkbench.taskInfo") }}</strong>
        <div class="items-center gap-6">
          <a-button type="link" @click="handleGuide">
            <template #icon><InfoCircleOutlined /></template>
            {{ t("embodiedWorkbench.guide") }}</a-button
          ><a-button
            type="text"
            :aria-label="t('embodiedWorkbench.collapse')"
            @click="handleToggle"
            ><template #icon><LeftOutlined /></template
          ></a-button>
        </div>
      </div>
      <div class="tp-scroll pd-20 flex flex-column gap-16">
        <section class="flex flex-column gap-16">
          <label class="flex flex-column gap-6"
            ><span>{{ t("embodiedWorkbench.taskName") }}</span
            ><a-input :value="episode.taskName" disabled /></label
          ><label class="flex flex-column gap-6"
            ><span>{{ t("embodiedWorkbench.taskDescription") }}</span
            ><a-textarea
              :value="episode.taskDescription"
              :auto-size="true"
              class="app-description-textarea"
              disabled
          /></label>
        </section>
        <section class="tp-progress pd-y-16">
          <div class="flex-between m-b-8">
            <strong>{{ t("embodiedWorkbench.progress") }}</strong
            ><b class="tp-count"
              >{{ progress.completed }} / {{ progress.total }}</b
            >
          </div>
          <a-progress
            :percent="progress.percent"
            :show-info="false"
            size="small"
          />
        </section>
        <section>
          <div class="flex-between m-b-12">
            <strong>{{ t("embodiedWorkbench.currentActions") }}</strong>
            <div class="items-center gap-8">
              <a-badge
                :count="episode.actions.length"
                show-zero
                color="var(--dm-text-3)"
              /><a-button
                type="text"
                :aria-label="t('embodiedWorkbench.addAction')"
                :disabled="locked"
                @click="handleAdd"
                ><template #icon><PlusOutlined /></template
              ></a-button>
            </div>
          </div>
          <div class="flex flex-column">
            <button
              v-for="action in rows"
              :key="action.id"
              type="button"
              :class="action.className"
              :aria-pressed="action.id === actionId"
              @click="handleSelect(action.id)"
            >
              <span class="tp-code font-xs">{{ action.code }}</span
              ><span class="tp-label">{{ action.label }}</span
              ><span class="font-xs" :class="action.statusClass"
                ><i />{{ action.status }}</span
              ></button
            ><a-empty
              v-if="!rows.length"
              :description="t('embodiedWorkbench.noAction')"
            />
          </div>
        </section>
      </div>
    </template>
  </aside>
</template>
<style scoped>
.task-panel {
  height: 100%;
  overflow: hidden;
  background: var(--dm-bg-container);
  border: 1px solid var(--dm-border-2);
  border-radius: 8px;
}
.tp-heading {
  min-height: 50px;
  flex: 0 0 auto;
  border-bottom: 1px solid var(--dm-border-2);
}
.tp-scroll {
  overflow-y: auto;
  min-height: 0;
}
.tp-heading > strong,
.task-panel label > span {
  color: var(--dm-text);
  font-weight: 600;
}
.tp-code {
  color: var(--dm-text-3);
}
.tp-progress {
  border-block: 1px solid var(--dm-border-2);
}
.tp-count {
  color: var(--dm-primary);
}
.tp-action {
  display: grid;
  grid-template-columns: 34px minmax(0, 1fr) auto;
  gap: 8px;
  align-items: center;
  min-height: 42px;
  padding: 8px 6px;
  text-align: left;
  color: var(--dm-text-2);
  border: 0;
  border-bottom: 1px solid var(--dm-border-2);
  border-left: 3px solid transparent;
  background: transparent;
  cursor: pointer;
}
.tp-action--active {
  color: var(--dm-primary);
  background: var(--dm-primary-bg);
  border-left-color: var(--dm-primary);
}
.tp-label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.tp-status {
  display: flex;
  align-items: center;
  gap: 4px;
  white-space: nowrap;
}
.tp-status i {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: currentColor;
}
.tp-status--success {
  color: var(--dm-success);
}
.tp-status--warning {
  color: var(--dm-warning);
}
.tp-status--error {
  color: var(--dm-error);
}
</style>
