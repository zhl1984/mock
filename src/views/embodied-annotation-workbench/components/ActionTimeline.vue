<script setup lang="ts">
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import {
  CopyOutlined,
  DeleteOutlined,
  StepBackwardOutlined,
  StepForwardOutlined,
  MinusOutlined,
  PlusOutlined,
} from "@ant-design/icons-vue";
import type { ActionSegment } from "@/api/embodied-annotation-workbench/types";
import { formatTime } from "@/api/embodied-annotation-workbench/validation";
const props = defineProps<{
  actions: ActionSegment[];
  actionId?: string;
  currentMs: number;
  durationMs: number;
  fps: number;
  locked: boolean;
}>();
const emit = defineEmits<{
  select: [id: string];
  seek: [ms: number];
  update: [id: string, patch: Partial<ActionSegment>];
  copy: [];
  remove: [];
}>();
const { t } = useI18n();
const frameMode = ref(false);
const zoom = ref(100);
const track = ref<HTMLElement | null>(null);
const drag = ref<{
  id: string;
  edge: "startMs" | "endMs";
  value: number;
} | null>(null);
const current = computed(() =>
  props.actions.find((action) => action.id === props.actionId),
);
const ticks = computed(() =>
  Array.from({ length: 6 }, (_, index) => {
    const ms = index === 5 ? props.durationMs : index * 2000;
    return {
      key: index,
      label: frameMode.value
        ? t("embodiedWorkbench.frameTick", {
            value: Math.round((ms * props.fps) / 1000),
          })
        : index === 5
          ? formatTime(ms)
          : t("embodiedWorkbench.secondTick", { value: index * 2 }),
    };
  }),
);
const rows = computed(() =>
  props.actions.map((action) => {
    const segment =
      drag.value?.id === action.id
        ? { ...action, [drag.value.edge]: drag.value.value }
        : action;
    return {
      ...segment,
      className: [
        "at-segment",
        action.id === props.actionId ? "at-segment--selected" : "",
        action.status === "待完善" ? "at-segment--warning" : "",
      ],
      style: {
        left: `${(segment.startMs / props.durationMs) * 100}%`,
        width: `${((segment.endMs - segment.startMs) / props.durationMs) * 100}%`,
      },
    };
  }),
);
const playheadStyle = computed(() => ({
  left: `${(props.currentMs / props.durationMs) * 100}%`,
}));
const zoomStyle = computed(() => ({ width: `${zoom.value}%` }));

/** 鼠标位置基于缩放后的完整轨道计算，滚动后依然定位正确。 */
function pointerTime(event: PointerEvent): number {
  const rect = track.value?.getBoundingClientRect();
  return rect
    ? Math.max(
        0,
        Math.min(
          props.durationMs,
          Math.round(
            ((event.clientX - rect.left) / rect.width) * props.durationMs,
          ),
        ),
      )
    : props.currentMs;
}
/** 捕获指针后可在轨道外继续拖动，预览不产生密集的撤销历史。 */
function handlePointerDown(event: PointerEvent) {
  if (event.target instanceof Element && event.target.closest("button")) return;
  if (event.currentTarget instanceof HTMLElement)
    event.currentTarget.setPointerCapture(event.pointerId);
  emit("seek", pointerTime(event));
}
/** 点击动作只选择片段，拖动边界则在本地暂存预览。 */
function handleRangeStart(
  event: PointerEvent,
  id: string,
  edge: "startMs" | "endMs",
) {
  if (props.locked) return;
  event.stopPropagation();
  event.preventDefault();
  if (event.currentTarget instanceof HTMLElement)
    event.currentTarget.setPointerCapture(event.pointerId);
  const action = props.actions.find((item) => item.id === id);
  if (action) drag.value = { id, edge, value: action[edge] };
}
/** 单次拖动实时更新预览；放开时才提交一个可撤销的字段补丁。 */
function handlePointerMove(event: PointerEvent) {
  if (!(event.buttons & 1)) return;
  if (!drag.value) {
    if (!(event.target instanceof Element && event.target.closest("button")))
      emit("seek", pointerTime(event));
    return;
  }
  const action = props.actions.find((item) => item.id === drag.value?.id);
  if (!action) return;
  const value =
    drag.value.edge === "startMs"
      ? Math.min(action.endMs - 1, pointerTime(event))
      : Math.max(action.startMs + 1, pointerTime(event));
  drag.value = { ...drag.value, value };
}
/** 提交边界后清除预览，取消指针时只丢弃预览而不修改数据。 */
function handleRangeEnd() {
  if (drag.value)
    emit("update", drag.value.id, { [drag.value.edge]: drag.value.value });
  drag.value = null;
}
/** 系统取消拖动时不保留半次编辑。 */
function handleCancel() {
  drag.value = null;
}
/** 逐帧操作使用真实 fps 而非写死帧间隔。 */
function handleFrame(direction: number) {
  emit("seek", props.currentMs + (direction * 1000) / props.fps);
}
/** 起止点按钮采用当前播放器时间，最终范围由草稿模型约束。 */
function handleBoundary(edge: "startMs" | "endMs") {
  if (current.value)
    emit("update", current.value.id, { [edge]: props.currentMs });
}
/** 改变时间刻度不改变标注值。 */
function handleMode(value: boolean) {
  frameMode.value = value;
}
/** 放大轨道后允许横向滚动，不压缩动作控件。 */
function handleZoom(direction: number) {
  zoom.value = Math.min(200, Math.max(100, zoom.value + direction * 25));
}
/** 片段选择与动作列表保持同一选中 ID。 */
function handleSelect(id: string) {
  emit("select", id);
}
/** 复制由父级创建新 ID，并切换到复制结果。 */
function handleCopy() {
  emit("copy");
}
/** 删除由父级展示确认，避免误触立即丢失片段。 */
function handleRemove() {
  emit("remove");
}
</script>
<template>
  <section class="action-timeline pd-x-12">
    <div class="at-heading flex-between gap-8">
      <div class="items-center gap-8">
        <strong class="font-md">{{ t("embodiedWorkbench.timeline") }}</strong
        ><span class="at-hint font-xs">{{
          t("embodiedWorkbench.dragSeek")
        }}</span>
      </div>
      <div class="flex flex-wrap gap-6 items-center">
        <div class="items-center gap-4">
          <a-button
            :type="!frameMode ? 'primary' : 'default'"
            :ghost="!frameMode"
            :aria-pressed="!frameMode"
            @click="handleMode(false)"
          >
            {{ t("embodiedWorkbench.seconds") }}</a-button
          ><a-button
            :type="frameMode ? 'primary' : 'default'"
            :ghost="frameMode"
            :aria-pressed="frameMode"
            @click="handleMode(true)"
          >
            {{ t("embodiedWorkbench.frames") }}
          </a-button>
        </div>
        <a-button @click="handleFrame(-1)"
          ><template #icon><StepBackwardOutlined /></template
          >{{ t("embodiedWorkbench.previousFrame") }}</a-button
        ><a-button @click="handleFrame(1)"
          ><template #icon><StepForwardOutlined /></template
          >{{ t("embodiedWorkbench.nextFrame") }}</a-button
        ><a-button
          :disabled="locked || !current"
          @click="handleBoundary('startMs')"
          >{{ t("embodiedWorkbench.setStart") }}</a-button
        ><a-button
          :disabled="locked || !current"
          @click="handleBoundary('endMs')"
          >{{ t("embodiedWorkbench.setEnd") }}</a-button
        >
      </div>
    </div>
    <div class="at-scroll">
      <div :style="zoomStyle">
        <div class="at-ruler font-xs flex-between pd-y-10">
          <span v-for="tick in ticks" :key="tick.key">{{ tick.label }}</span>
        </div>
        <div
          ref="track"
          class="at-track"
          @pointerdown="handlePointerDown"
          @pointermove="handlePointerMove"
          @pointerup="handleRangeEnd"
          @pointercancel="handleCancel"
        >
          <div class="at-playhead font-xs" :style="playheadStyle">
            <b>{{ formatTime(currentMs) }}</b>
          </div>
          <button
            v-for="action in rows"
            :key="action.id"
            type="button"
            :class="action.className"
            :style="action.style"
            :aria-pressed="action.id === actionId"
            @click="handleSelect(action.id)"
          >
            <span>{{ action.label }}</span
            ><template v-if="action.id === actionId && !locked"
              ><i
                class="at-handle at-handle--start"
                role="separator"
                :aria-label="t('embodiedWorkbench.adjustStart')"
                @pointerdown="handleRangeStart($event, action.id, 'startMs')"
                @pointermove="handlePointerMove"
                @pointerup.stop="handleRangeEnd"
                @pointercancel="handleCancel" /><i
                class="at-handle at-handle--end"
                role="separator"
                :aria-label="t('embodiedWorkbench.adjustEnd')"
                @pointerdown="handleRangeStart($event, action.id, 'endMs')"
                @pointermove="handlePointerMove"
                @pointerup.stop="handleRangeEnd"
                @pointercancel="handleCancel"
            /></template>
          </button>
        </div>
      </div>
    </div>
    <div class="at-footer flex-between gap-8">
      <div class="flex gap-8">
        <a-tooltip :title="t('embodiedWorkbench.copyAction')">
          <a-button
            :disabled="locked || !current"
            :aria-label="t('embodiedWorkbench.copyAction')"
            @click="handleCopy"
          >
            <template #icon><CopyOutlined /></template>
          </a-button>
        </a-tooltip>
        <a-tooltip :title="t('embodiedWorkbench.deleteAction')">
          <a-button
            danger
            :disabled="locked || !current"
            :aria-label="t('embodiedWorkbench.deleteAction')"
            @click="handleRemove"
          >
            <template #icon><DeleteOutlined /></template>
          </a-button>
        </a-tooltip>
      </div>
      <div class="items-center gap-8">
        <span>{{ t("embodiedWorkbench.zoom") }}</span
        ><a-button
          :aria-label="t('embodiedWorkbench.zoomOut')"
          :disabled="zoom === 100"
          @click="handleZoom(-1)"
          ><template #icon><MinusOutlined /></template></a-button
        ><span>{{ zoom }}%</span
        ><a-button
          :aria-label="t('embodiedWorkbench.zoomIn')"
          :disabled="zoom === 200"
          @click="handleZoom(1)"
          ><template #icon><PlusOutlined /></template
        ></a-button>
      </div>
    </div>
  </section>
</template>
<style scoped>
.action-timeline {
  flex: 0 0 auto;
  border: 1px solid var(--dm-border-2);
  border-radius: 8px;
  background: var(--dm-bg-container);
}
.at-heading {
  min-height: 48px;
  flex-wrap: wrap;
  border-bottom: 1px solid var(--dm-border-2);
  padding-block: 6px;
}
.at-heading strong {
  font-weight: 600;
}
.at-hint,
.at-ruler,
.at-footer {
  color: var(--dm-text-3);
}
.at-scroll {
  overflow-x: auto;
  padding-bottom: 6px;
}
.at-track {
  position: relative;
  height: 84px;
  background: repeating-linear-gradient(
    90deg,
    var(--dm-fill-4) 0,
    var(--dm-fill-4) calc(20% - 1px),
    var(--dm-border-2) 20%
  );
  border-radius: 4px;
  touch-action: none;
  cursor: crosshair;
}
.at-segment {
  position: absolute;
  bottom: 6px;
  height: 38px;
  background: var(--dm-primary-bg);
  border: 1px solid var(--dm-primary-border);
  border-radius: 4px;
  color: var(--dm-primary);
  text-align: left;
  cursor: pointer;
  padding-inline: 8px;
}
.at-segment > span {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.at-segment--warning {
  background: var(--dm-warning-bg);
  border-color: var(--dm-warning-border);
  color: var(--dm-warning);
}
.at-segment--selected {
  border: 2px solid var(--dm-primary);
  z-index: 2;
}
.at-playhead {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 2px;
  background: var(--dm-primary);
  z-index: 4;
  pointer-events: none;
}
.at-playhead b {
  position: absolute;
  top: 0;
  left: 0;
  padding: 1px 4px;
  background: var(--dm-primary);
  color: var(--dm-text-bg);
  white-space: nowrap;
}
.at-handle {
  position: absolute;
  top: -5px;
  width: 10px;
  height: 46px;
  background: var(--dm-bg-container);
  border: 2px solid var(--dm-primary);
  border-radius: 5px;
  cursor: ew-resize;
  touch-action: none;
}
.at-handle--start {
  left: -6px;
}
.at-handle--end {
  right: -6px;
}
.at-footer {
  min-height: 48px;
  flex-wrap: wrap;
  padding-block: 8px;
}
@media (max-width: 1360px) {
  .at-heading {
    align-items: flex-start;
    flex-direction: column;
  }
  .at-hint {
    display: none;
  }
}
</style>
