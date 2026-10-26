<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import {
  PlusOutlined,
  CheckOutlined,
  ExclamationOutlined,
  RightOutlined,
  BorderOutlined,
  DeleteOutlined,
} from "@ant-design/icons-vue";
import type {
  EmbodiedEpisode,
  QualityIssue,
  TargetObject,
} from "@/api/embodied-annotation-workbench/types";

const props = defineProps<{
  episode: EmbodiedEpisode;
  actionId?: string;
  targetId?: string;
  tab: "annotations" | "sample" | "issues";
  checked: boolean;
  locked: boolean;
  issues: QualityIssue[];
  colors: Record<string, string>;
}>();
const emit = defineEmits<{
  tab: [value: "annotations" | "sample" | "issues"];
  select: [id: string];
  target: [id: string];
  unlinkTarget: [id: string];
  add: [];
  addAfter: [id: string];
  addObject: [];
  guide: [];
  locate: [issue: QualityIssue];
  recheck: [];
  preview: [];
}>();
const { t } = useI18n();
const prefix = "embodiedWorkbench.nextUi.";
const progress = computed(() => ({
  total: props.episode.actions.length,
  completed: props.episode.actions.filter(
    (action) => action.status === "已完成" || action.status === "已保存",
  ).length,
}));
const errorCount = computed(
  () => props.issues.filter((issue) => issue.level === "error").length,
);
const warningCount = computed(
  () => props.issues.filter((issue) => issue.level === "warning").length,
);
const rows = computed(() =>
  [...props.episode.actions]
    .sort((a, b) => a.startMs - b.startMs)
    .map((action) => ({
      ...action,
      selected: action.id === props.actionId,
      completed: action.status === "已完成" || action.status === "已保存",
      warning: props.issues.some(
        (issue) => issue.actionId === action.id && issue.level === "error",
      ),
      objects: props.episode.targets
        .filter((target) => action.targetIds.includes(target.id))
        .map((target) => objectRow(target, action.startMs, action.endMs)),
    })),
);
/** 只生成界面展示字段，原始对象和时间仍用于保存与计算。 */
function objectRow(target: TargetObject, start: number, end: number) {
  return {
    ...target,
    color: props.colors[target.id] || "var(--dm-primary)",
    keyframeCount: target.keyframes.filter(
      (frame) => frame.timeMs >= start && frame.timeMs <= end,
    ).length,
    selected: props.targetId === target.id,
  };
}
/** 页签切换只改变上下文，不写入样本草稿。 */
function handleTab(value: "annotations" | "sample" | "issues") {
  emit("tab", value);
}
/** 对象按钮始终嵌套当前动作，沿用其父片段上下文。 */
function handleTarget(id: string) {
  emit("target", id);
}
/** 只移除当前片段的引用，锁定时禁止触发，其他片段与对象记录交由父级保留。 */
function handleUnlink(id: string) {
  if (!props.locked) emit("unlinkTarget", id);
}
</script>

<template>
  <aside class="workbench-sidebar flex-column">
    <section class="ws-task pd-16">
      <div class="flex-between">
        <span class="font-xs ws-muted">{{ t(prefix + "currentTask") }}</span
        ><a-button type="link" size="small" @click="emit('guide')">{{
          t(prefix + "taskGuide")
        }}</a-button>
      </div>
      <h2 class="font-md m-t-8">{{ episode.taskName }}</h2>
      <p class="font-xs ws-muted m-t-8">{{ t(prefix + "taskHint") }}</p>
    </section>
    <div class="ws-tabs items-center gap-16 pd-x-16" role="tablist">
      <button
        role="tab"
        :aria-selected="tab === 'annotations'"
        @click="handleTab('annotations')"
      >
        {{ t(prefix + "segmentTab") }} <span>{{ episode.actions.length }}</span>
      </button>
      <button
        role="tab"
        :aria-selected="tab === 'sample'"
        @click="handleTab('sample')"
      >
        {{ t(prefix + "sampleTab") }}
      </button>
      <button
        v-if="checked"
        role="tab"
        :aria-selected="tab === 'issues'"
        @click="handleTab('issues')"
      >
        {{ t(prefix + "issuesTab") }} <span>{{ errorCount }}</span>
      </button>
    </div>
    <div class="ws-results flex-1 pd-8">
      <div v-if="tab === 'sample'" class="pd-12">
        <strong>{{ t(prefix + "sampleTab") }}</strong>
        <p class="ws-muted font-xs m-t-8">{{ t(prefix + "globalHint") }}</p>
      </div>
      <template v-else-if="tab === 'issues'">
        <div class="pd-8">
          <strong class="font-lg">{{
            t(prefix + "pendingCount", { count: errorCount })
          }}</strong>
          <p class="font-xs ws-muted m-t-6">
            {{ t(prefix + "warningCount", { count: warningCount }) }}
          </p>
        </div>
        <button
          v-for="issue in issues"
          :key="issue.id"
          class="ws-issue pd-12 m-b-8"
          @click="emit('locate', issue)"
        >
          <span
            :class="[
              'font-xs',
              issue.level === 'error' ? 'ws-error' : 'ws-warning',
            ]"
            >{{
              t(prefix + (issue.level === "error" ? "blocking" : "warning"))
            }}</span
          ><strong class="m-t-6 font-base">{{ issue.message }}</strong>
        </button>
        <p v-if="!issues.length" class="pd-12 ws-completed">
          {{ t(prefix + "passed") }}
        </p>
        <a-button block @click="emit('recheck')">{{
          t(prefix + "recheck")
        }}</a-button>
        <a-button
          v-if="!errorCount"
          type="primary"
          block
          class="m-t-8"
          @click="emit('preview')"
          >{{ t(prefix + "preview") }}</a-button
        >
        <a-button
          type="link"
          block
          class="m-t-8"
          @click="handleTab('annotations')"
          >{{ t(prefix + "returnSegments") }}</a-button
        >
      </template>
      <template v-else>
        <div class="flex-between pd-x-8 pd-y-6 ws-muted font-xs">
          <span>{{ t(prefix + "segmentTab") }}</span
          ><a-button
            type="text"
            size="small"
            :disabled="locked"
            :aria-label="t(prefix + 'newSegment')"
            @click="emit('add')"
            ><template #icon><PlusOutlined /></template
          ></a-button>
        </div>
        <p v-if="!rows.length" class="pd-12 font-xs ws-muted">
          {{ t(prefix + "noSegments") }}
        </p>
        <div
          v-for="row in rows"
          :key="row.id"
          :class="['ws-segment', { 'ws-segment--selected': row.selected }]"
        >
          <button
            class="ws-action items-center gap-8 pd-10"
            :aria-label="row.code + ' ' + row.label"
            @click="emit('select', row.id)"
          >
            <span class="ws-code font-xs">{{ row.code }}</span
            ><span class="ws-action-name flex-1"
              ><strong>{{ row.label || t(prefix + "unselected") }}</strong
              ><span class="font-xxs ws-muted"
                >{{ (row.startMs / 1000).toFixed(3) }} –
                {{ (row.endMs / 1000).toFixed(3) }} s</span
              ></span
            ><CheckOutlined
              v-if="row.completed"
              class="ws-completed"
            /><ExclamationOutlined v-else-if="row.warning" class="ws-warning" />
          </button>
          <div v-if="row.selected" class="ws-children">
            <div class="flex-between font-xs ws-muted m-b-8">
              <span>{{ t(prefix + "objects") }} {{ row.objects.length }}</span
              ><a-button
                type="link"
                size="small"
                :disabled="locked"
                @click="emit('addObject')"
                >+ {{ t(prefix + "addObject") }}</a-button
              >
            </div>
            <div
              v-for="object in row.objects"
              :key="object.id"
              :class="[
                'ws-object items-center gap-4 pd-r-4 m-t-6',
                { 'ws-object--selected': object.selected },
              ]"
            >
              <button
                type="button"
                class="ws-object-main items-center gap-8 flex-1 pd-8"
                @click="handleTarget(object.id)"
              >
                <BorderOutlined :style="{ color: object.color }" /><span
                  class="ws-object-copy flex-1"
                  ><strong>{{ object.name }}</strong
                  ><small class="ws-muted">{{
                    t(prefix + "keyframes", {
                      track: object.trackId,
                      count: object.keyframeCount,
                    })
                  }}</small></span
                ><RightOutlined class="font-xxs ws-muted" />
              </button>
              <a-tooltip
                :title="t(prefix + 'removeObject', { name: object.name })"
              >
                <a-button
                  class="ws-object-delete"
                  type="text"
                  danger
                  size="small"
                  :disabled="locked"
                  :aria-label="
                    t(prefix + 'removeObject', { name: object.name })
                  "
                  @click.stop="handleUnlink(object.id)"
                  ><template #icon><DeleteOutlined /></template
                ></a-button>
              </a-tooltip>
            </div>
            <p v-if="!row.objects.length" class="font-xs ws-muted">
              {{ t(prefix + "noObjects") }}
            </p>
            <a-button
              type="link"
              size="small"
              class="ws-next m-t-8"
              :disabled="locked"
              @click="emit('addAfter', row.id)"
              >+ {{ t(prefix + "addAfter") }}</a-button
            >
          </div>
          <div v-else class="ws-object-summary font-xxs ws-muted">
            {{
              row.objects
                .map((object) => object.trackId + " " + object.name)
                .join("、") || t(prefix + "noObjects")
            }}
          </div>
        </div>
      </template>
    </div>
    <footer class="ws-progress pd-16">
      <div class="flex-between font-xs">
        <span class="ws-muted">{{ t(prefix + "progress") }}</span
        ><strong>{{ progress.completed }} / {{ progress.total }}</strong>
      </div>
      <a-progress
        :percent="
          progress.total ? (progress.completed / progress.total) * 100 : 0
        "
        :show-info="false"
        :stroke-width="4"
      />
      <p class="ws-muted font-xxs m-t-4">{{ t(prefix + "progressHint") }}</p>
    </footer>
  </aside>
</template>

<style scoped>
.workbench-sidebar {
  min-height: 0;
  border: 1px solid var(--dm-border-2);
  background: var(--dm-bg-container);
  border-radius: 8px;
  overflow: hidden;
}
.ws-task {
  flex-shrink: 0;
}
.ws-task h2 {
  font-weight: 600;
}
.ws-task p {
  line-height: 1.7;
}
.ws-muted {
  color: var(--dm-text-3);
}
.ws-completed {
  color: var(--dm-success);
}
.ws-warning {
  color: var(--dm-warning);
}
.ws-error {
  color: var(--dm-error);
}
.ws-tabs {
  min-height: 42px;
  border-bottom: 1px solid var(--dm-border-2);
  flex-wrap: wrap;
}
.ws-tabs button {
  border: 0;
  background: none;
  color: var(--dm-text-3);
  padding: 10px 0;
  cursor: pointer;
  position: relative;
  white-space: nowrap;
}
.ws-tabs button[aria-selected="true"] {
  color: var(--dm-primary);
}
.ws-tabs button[aria-selected="true"]::after {
  content: "";
  position: absolute;
  left: 0;
  right: 0;
  bottom: -1px;
  height: 2px;
  background: var(--dm-primary);
}
.ws-tabs span {
  font-size: 0.12rem;
}
.ws-results {
  overflow: auto;
}
.ws-segment {
  border-radius: 6px;
  margin-bottom: 5px;
}
.ws-segment--selected {
  background: var(--dm-primary-bg);
}
.ws-action {
  width: 100%;
  background: none;
  border: 0;
  text-align: left;
  color: var(--dm-text);
  cursor: pointer;
}
.ws-action-name strong,
.ws-action-name span {
  display: block;
}
.ws-action-name strong {
  font-weight: 500;
}
.ws-action-name span {
  margin-top: 5px;
  font-variant-numeric: tabular-nums;
}
.ws-segment--selected .ws-action-name strong {
  color: var(--dm-primary);
}
.ws-code {
  color: var(--dm-text-3);
  align-self: flex-start;
  margin-top: 2px;
  min-width: 25px;
}
.ws-children {
  margin: 0 10px 8px 30px;
  padding: 0 0 8px 10px;
  border-left: 1px solid var(--dm-primary-border);
}
.ws-object {
  width: 100%;
  border: 1px solid var(--dm-border-2);
  background: var(--dm-bg-container);
  border-radius: 5px;
  color: var(--dm-text);
  text-align: left;
  cursor: pointer;
}
.ws-object--selected,
.ws-object:hover {
  border-color: var(--dm-primary-border);
}
/* 编辑和移除为并列按钮，避免嵌套按钮造成误选；长名称不能挤掉删除入口。 */
.ws-object-main {
  min-width: 0;
  border: 0;
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
}
.ws-object-copy {
  min-width: 0;
}
.ws-object-delete {
  flex-shrink: 0;
  width: 24px;
  height: 24px;
}
.ws-object strong,
.ws-object small {
  display: block;
}
.ws-object strong {
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ws-object small {
  margin-top: 5px;
  font-size: 0.1rem;
}
.ws-object-summary {
  padding: 0 10px 7px 43px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ws-next {
  padding: 0;
  font-size: 0.1rem;
}
.ws-progress {
  border-top: 1px solid var(--dm-border-2);
  flex-shrink: 0;
}
.ws-progress strong {
  color: var(--dm-primary);
  font-weight: 500;
}
.ws-progress p {
  line-height: 1.6;
}
.ws-issue {
  display: block;
  width: 100%;
  background: var(--dm-bg-container);
  border: 1px solid var(--dm-border-2);
  border-radius: 6px;
  text-align: left;
  cursor: pointer;
}
.ws-issue strong {
  display: block;
  color: var(--dm-text);
  font-weight: 500;
  line-height: 1.7;
}
</style>
