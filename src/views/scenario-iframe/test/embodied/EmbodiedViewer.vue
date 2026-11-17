<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef } from "vue";
import { useI18n } from "vue-i18n";
import { message } from "ant-design-vue";
import {
  mergeSegmentState,
  type ActionSegment,
} from "@/views/scenario-iframe/layouts/embodied/actionSegments";
import {
  emptyAction,
  validRange,
} from "@/views/scenario-iframe/layouts/embodied/actionProperty";
import type { SceneController, WorkbenchContext, ViewerObject } from "../types";
import CommonViewer from "../components/CommonViewer.vue";
import {
  startScenarioTracking,
  onAddAnnotation,
  onUpdateAnnotation,
  onRemoveAnnotation,
  onSegmentAction,
  onCreateActionSegment,
  onUpdateActionSegment,
  onTimeChange,
  onVideoMetadata,
} from "./scenario.js";
import {
  frameToTime,
  readVideoMetadata,
  timeToFrame,
  type VideoMetadata,
} from "@/views/scenario-iframe/layouts/embodied/videoPosition";

const props = defineProps<{
  context: WorkbenchContext;
}>();
const emit = defineEmits<{ connect: [scene: SceneController] }>();
const { t } = useI18n();
// 这里只演示消息回显；场景可替换为任意状态管理，不影响通信 utils。
const lastMessage = shallowRef<{ type: string; payload?: unknown }>();
const items = shallowRef<ViewerObject[]>([]);
// 保留初始化的绘图字段，测试列表编辑时不丢失已有几何数据。
const drawings = new Map<string, Record<string, unknown>>();
/** 生成单条标注消息，保留绘图数据并补充帧时间。 */
function annotationSnapshot(item: ViewerObject) {
  const drawing = drawings.get(item.id) ?? {};
  const attributes = drawing.labelAttributes as
    | Record<string, unknown>
    | undefined;
  return {
    annotationId: item.id,
    annotation: {
      ...drawing,
      name: item.name,
      labelId: item.labelId,
      labelAttributes: {
        ...attributes,
        _meta: {
          ...(attributes?._meta as Record<string, unknown> | undefined),
          frameId: item.frameId,
          time: item.time,
        },
      },
    },
  };
}
const activeId = ref<string | null>(null);
// 缓存当前片段，补发给稍后完成初始化的标注面板。
let segmentState: unknown;
const segments = shallowRef<ActionSegment[]>([]);
const segmentId = ref<string | number | null>(null);
const draft = ref(emptyAction());
const currentTime = ref<number | null>(0);
// 测试参数由开发者输入；真实场景从媒体元数据取得，不虚构业务数据。
const video = ref<VideoMetadata>({
  duration: 0,
  totalFrameCount: 0,
  avgFps: 0,
});
const positionType = ref<"time" | "fps">("time");
// 控件按当前模式展示，通信同时携带秒数和帧号。
const positionValue = computed({
  get: () =>
    positionType.value === "fps"
      ? (timeToFrame(currentTime.value, readVideoMetadata(video.value)) ??
        undefined)
      : (currentTime.value ?? undefined),
  set: (value: number | undefined) => {
    currentTime.value =
      value == null
        ? null
        : positionType.value === "fps"
          ? frameToTime(value, readVideoMetadata(video.value))
          : value;
  },
});
/** 初次同步或面板重开时补发视频信息与当前展示模式。 */
function handleSyncVideo() {
  const metadata = readVideoMetadata(video.value);
  if (!metadata) return;
  onVideoMetadata(metadata);
  handleSyncTime();
}
/** 激活片段并将完整概要同步给平台；四种模式均可查看。 */
function handleActivateSegment(item: ActionSegment) {
  segmentId.value = item.id;
  draft.value = { ...item, values: {} };
  publishSegments();
}
/** 统一发送概要，不把平台维护的动态属性回写给平台。 */
function publishSegments(
  action: "create" | "update" | "activate" = "activate",
) {
  segmentState = {
    segmentId: segmentId.value,
    segmentList: segments.value.map(({ id, labelId, start, end, status }) => ({
      id,
      labelId,
      start,
      end,
      status,
    })),
  };
  if (action === "create") onCreateActionSegment(segmentState);
  else if (action === "update") onUpdateActionSegment(segmentState);
  else onSegmentAction(segmentState);
}
/** 新增与修改共享时段校验；修改后需重新确认。 */
function handleSaveSegment(add: boolean) {
  if (!editable.value) return;
  const value = draft.value;
  if (
    !validRange(value.start, value.end) ||
    (value.labelId !== null &&
      (!Number.isSafeInteger(value.labelId) || value.labelId <= 0))
  ) {
    message.warning(t("scenarioWorkbench.invalidSegment"));
    return;
  }
  if (!add && segmentId.value === null) return;
  const id = add ? crypto.randomUUID() : segmentId.value;
  const item: ActionSegment = {
    ...value,
    id,
    name: "",
    status: "pending",
    values: {},
  };
  segments.value = add
    ? [...segments.value, item]
    : segments.value.map((entry) => (entry.id === id ? item : entry));
  segmentId.value = id;
  publishSegments(add ? "create" : "update");
}
/** 播放时间只同步业务面板，不启动或修改活动统计。 */
function handleSyncTime() {
  if (
    currentTime.value !== null &&
    Number.isFinite(currentTime.value) &&
    currentTime.value >= 0
  )
    onTimeChange({
      type: positionType.value,
      time: currentTime.value,
      fps: timeToFrame(currentTime.value, readVideoMetadata(video.value)) ?? 0,
    });
}
const editable = computed(() =>
  ["annotation", "re"].includes(props.context.mode),
);
/** 通用列表的增改由 Viewer 管理；SDK 通信仍在 scenario.js 中。 */
function handleUpsert(item: ViewerObject) {
  if (!editable.value) return;
  const existing = items.value.some((entry) => entry.id === item.id);
  items.value = existing
    ? items.value.map((entry) => (entry.id === item.id ? item : entry))
    : [...items.value, item];
  if (existing) onUpdateAnnotation(annotationSnapshot(item));
  else onAddAnnotation(annotationSnapshot(item));
  activeId.value = item.id;
}
/** 本地删除先通知平台，再整体替换列表。 */
function handleRemove(ids: string[]) {
  if (!editable.value) return;
  for (const id of ids) onRemoveAnnotation({ annotationId: id });
  removeLocalItems(ids);
}
/** 平台删除回调仅更新回显，不重复向平台发送相同删除消息。 */
function removeLocalItems(ids: string[]) {
  for (const id of ids) drawings.delete(id);
  items.value = items.value.filter((entry) => !ids.includes(entry.id));
  if (activeId.value && ids.includes(activeId.value)) activeId.value = null;
}
/** 标准列表选择只改变当前查看器的选中状态。 */
function handleSelect(id: string | null) {
  activeId.value = id;
}
let stopTracking: (() => void) | undefined;
/** 测试页的开关和参数策略留在 Viewer，不混入场景接入示例。 */
function handleTracking(enabled: boolean, onTick: (formatted: string) => void) {
  if (!enabled) {
    handleStopTracking();
    return;
  }
  if (stopTracking) return;
  const taskId = Number(props.context.taskId),
    itemId = Number(props.context.itemId);
  if (
    ![taskId, itemId].every((value) => Number.isSafeInteger(value) && value > 0)
  ) {
    throw new Error("scenarioWorkbench.trackingInvalid");
  }
  stopTracking = startScenarioTracking(taskId, itemId, onTick);
}
/** 该页面自行决定退出时结束活动，utils 只返回原始销毁函数。 */
function handleStopTracking() {
  stopTracking?.();
  stopTracking = undefined;
}
/** 标注状态更新查看器，片段状态回传给其他面板，互不清空对方分区。 */
function applyPlatformState(payload: unknown) {
  if (payload && typeof payload === "object" && "segmentList" in payload) {
    const state = mergeSegmentState(payload, segments.value);
    if (state) {
      segments.value = state.items;
      segmentId.value = state.activeId;
      draft.value = {
        ...(state.items.find((item) => item.id === state.activeId) ??
          emptyAction()),
        values: {},
      };
      publishSegments();
    }
  } else if (payload && typeof payload === "object" && "segmentId" in payload) {
    const item = segments.value.find((entry) => entry.id === payload.segmentId);
    if (item) handleActivateSegment(item);
  }
  if (
    !payload ||
    typeof payload !== "object" ||
    !("annotations" in payload) ||
    !Array.isArray(payload.annotations)
  )
    return;
  drawings.clear();
  for (const entry of payload.annotations)
    drawings.set(entry.annotationId, entry.annotation);
  items.value = payload.annotations.flatMap(
    (entry: {
      annotationId: string;
      annotation: {
        name?: string;
        labelId?: number;
        labelAttributes?: { _meta?: { frameId?: number; time?: number } };
      };
    }) => [
      {
        id: entry.annotationId,
        name: entry.annotation.name ?? "",
        labelId: entry.annotation.labelId ?? null,
        frameId: entry.annotation.labelAttributes?._meta?.frameId ?? 1,
        time: entry.annotation.labelAttributes?._meta?.time ?? 0,
      },
    ],
  );
  if (segmentState) onSegmentAction(segmentState);
}
const scene: SceneController = {
  onMessage: (event) => {
    lastMessage.value = event;
    if (event.type === "PLATFORM_FRAME_LOCATE")
      handleFrameLocate(event.payload);
    if (event.type === "PLATFORM_READY") handleSyncVideo();
    if (event.type === "PLATFORM_STATE_CHANGE")
      applyPlatformState(event.payload);
  },
  onAnnotationsRemove: (ids) => {
    removeLocalItems(ids);
    // 平台发起删除后由场景确认单条删除，使平台清理对应记录。
    for (const id of ids) onRemoveAnnotation({ annotationId: id });
    lastMessage.value = { type: "ANNOTATION_REMOVE", payload: ids };
  },
  onAnnotationActive: (id) => {
    handleSelect(id);
    lastMessage.value = { type: "ANNOTATION_ACTIVE", payload: id };
  },

  setTracking: handleTracking,
  destroy: handleDestroy,
};
/** 测试查看器回显跳帧；真实场景在对应 handler 中执行播放器 seek。 */
function handleFrameLocate(payload: unknown) {
  if (
    !payload ||
    typeof payload !== "object" ||
    !("frameId" in payload) ||
    typeof payload.frameId !== "number"
  )
    return;
  const seconds = frameToTime(payload.frameId, readVideoMetadata(video.value));
  if (seconds === null) return;
  currentTime.value = seconds;
  handleSyncTime();
}
/** 切换样本或销毁界面时结束计时，SDK 客户端由基座统一销毁。 */
function handleDestroy() {
  handleStopTracking();
}
// 基座转交事件，Viewer 决定收到消息后的业务行为。
emit("connect", scene);
onBeforeUnmount(handleDestroy);
</script>

<template>
  <section class="embodied-viewer">
    <a-tabs default-active-key="segments">
      <a-tab-pane key="segments" :tab="t('scenarioWorkbench.segments')">
        <div class="ev-controls flex-column gap-8 pd-8">
          <label
            >{{ t("scenarioWorkbench.labelId")
            }}<a-input-number
              v-model:value="draft.labelId"
              :min="1"
              :precision="0"
              :disabled="!editable"
          /></label>
          <label
            >{{ t("scenarioWorkbench.startTime")
            }}<a-input-number
              v-model:value="draft.start"
              :min="0"
              :precision="3"
              :disabled="!editable"
          /></label>
          <label
            >{{ t("scenarioWorkbench.endTime")
            }}<a-input-number
              v-model:value="draft.end"
              :min="0"
              :precision="3"
              :disabled="!editable"
          /></label>
          <a-space wrap>
            <a-button :disabled="!editable" @click="handleSaveSegment(true)">{{
              t("scenarioWorkbench.addSegment")
            }}</a-button>
            <a-button
              :disabled="!editable || segmentId === null"
              @click="handleSaveSegment(false)"
              >{{ t("scenarioWorkbench.updateSegment") }}</a-button
            >
          </a-space>
          <a-empty
            v-if="!segments.length"
            :description="t('scenarioWorkbench.noSegments')"
          />
          <div
            v-for="item in segments"
            :key="String(item.id)"
            class="flex-center-between gap-8"
          >
            <span
              >{{ item.id }} · {{ item.start ?? "—" }} –
              {{ item.end ?? "—" }}</span
            >
            <a-button
              :type="item.id === segmentId ? 'primary' : 'default'"
              @click="handleActivateSegment(item)"
              >{{ t("scenarioWorkbench.activateSegment") }}</a-button
            >
          </div>
        </div>
      </a-tab-pane>
      <a-tab-pane key="time" :tab="t('scenarioWorkbench.timeTab')">
        <a-space class="pd-8" wrap>
          <a-input-number
            v-model:value="video.duration"
            :min="0"
            :placeholder="t('scenarioWorkbench.duration')"
            :aria-label="t('scenarioWorkbench.duration')"
          />
          <a-input-number
            v-model:value="video.totalFrameCount"
            :min="1"
            :precision="0"
            :placeholder="t('scenarioWorkbench.totalFrames')"
            :aria-label="t('scenarioWorkbench.totalFrames')"
          />
          <a-input-number
            v-model:value="video.avgFps"
            :min="0"
            :placeholder="t('scenarioWorkbench.frameRate')"
            :aria-label="t('scenarioWorkbench.frameRate')"
          />
          <a-button @click="handleSyncVideo">{{
            t("scenarioWorkbench.syncVideo")
          }}</a-button>
          <a-select
            v-model:value="positionType"
            :options="[
              { value: 'time', label: t('scenarioWorkbench.timeTab') },
              { value: 'fps', label: t('scenarioWorkbench.frameMode') },
            ]"
          />
        </a-space>
        <a-space class="pd-8">
          <a-input-number
            v-model:value="positionValue"
            :min="positionType === 'fps' ? 1 : 0"
            :max="
              positionType === 'fps'
                ? video.totalFrameCount
                : video.duration || undefined
            "
            :disabled="positionType === 'fps' && !readVideoMetadata(video)"
            :precision="positionType === 'fps' ? 0 : 3"
            :aria-label="t('scenarioWorkbench.time')"
          />
          <a-button @click="handleSyncTime">{{
            t("scenarioWorkbench.syncTime")
          }}</a-button>
        </a-space>
      </a-tab-pane>
      <a-tab-pane
        key="annotations"
        :tab="t('scenarioWorkbench.annotationsTab')"
      >
        <CommonViewer
          :items="items"
          :active-id="activeId"
          :editable="editable"
          @upsert="handleUpsert"
          @remove="handleRemove"
          @select="handleSelect"
        >
          <template #toolbar>
            <span
              >{{ t("scenarioWorkbench.lastMessage") }}：{{
                lastMessage?.type ?? "—"
              }}</span
            >
            <slot :message="lastMessage" />
          </template>
        </CommonViewer>
      </a-tab-pane>
    </a-tabs>
  </section>
</template>

<style scoped>
.embodied-viewer {
  height: 100%;
  box-sizing: border-box;
  overflow: auto;
  background: var(--dm-bg-container);
  color: var(--dm-text);
}
</style>
