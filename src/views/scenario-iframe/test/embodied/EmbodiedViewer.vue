<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef } from "vue";
import { useI18n } from "vue-i18n";
import type { ScenarioMessageClient } from "@/views/scenario-iframe/messages/scenario";
import type { SceneController, WorkbenchContext, ViewerObject } from "../types";
import CommonViewer from "../components/CommonViewer.vue";
import {
  startScenarioTracking,
  onAddAnnotation,
  onUpdateAnnotation,
  onRemoveAnnotation,
  onStateChange,
} from "./scenario.js";

const props = defineProps<{
  client: ScenarioMessageClient;
  context: WorkbenchContext;
}>();
const emit = defineEmits<{ connect: [scene: SceneController] }>();
const { t } = useI18n();
// 这里只演示消息回显；场景可替换为任意状态管理，不影响通信 utils。
const lastMessage = shallowRef<{ type: string; payload?: unknown }>();
const items = shallowRef<ViewerObject[]>([]);
const activeId = ref<string | null>(null);
// 缓存当前片段，补发给稍后完成初始化的标注面板。
let segmentState: unknown;
const editable = computed(() =>
  ["annotation", "re"].includes(props.context.mode),
);
/** 通用列表的增改由 Viewer 管理；SDK 通信仍在 scenario.js 中。 */
function handleUpsert(item: ViewerObject) {
  if (!editable.value) return;
  const existing = items.value.some((entry) => entry.id === item.id);
  if (existing) onUpdateAnnotation(item);
  else onAddAnnotation(item);
  items.value = existing
    ? items.value.map((entry) => (entry.id === item.id ? item : entry))
    : [...items.value, item];
  activeId.value = item.id;
}
/** 本地删除先通知平台，再整体替换列表。 */
function handleRemove(ids: string[]) {
  if (!editable.value) return;
  for (const item of items.value.filter((entry) => ids.includes(entry.id)))
    onRemoveAnnotation(item);
  removeLocalItems(ids);
}
/** 平台删除回调仅更新回显，不重复向平台发送相同删除消息。 */
function removeLocalItems(ids: string[]) {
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
    segmentState = payload;
    onStateChange(payload);
  }
  if (
    !payload ||
    typeof payload !== "object" ||
    !("annotations" in payload) ||
    !Array.isArray(payload.annotations)
  )
    return;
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
  if (segmentState) onStateChange(segmentState);
}
const scene: SceneController = {
  onMessage: (event) => {
    lastMessage.value = event;
    if (event.type === "PLATFORM_STATE_CHANGE")
      applyPlatformState(event.payload);
  },
  onAnnotationsRemove: (ids) => {
    removeLocalItems(ids);
    lastMessage.value = { type: "ANNOTATION_REMOVE", payload: ids };
  },
  onAnnotationActive: (id) => {
    handleSelect(id);
    lastMessage.value = { type: "ANNOTATION_ACTIVE", payload: id };
  },

  setTracking: handleTracking,
  destroy: handleDestroy,
};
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
