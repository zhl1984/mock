<script setup lang="ts">
import { computed, onBeforeUnmount, shallowRef, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { useI18n } from "vue-i18n";
import { message } from "ant-design-vue";
import { CheckOutlined } from "@ant-design/icons-vue";
import utils from "@/utils";
import {
  scenarioIframeApi,
  type ScenarioIframeLabel,
} from "@/views/scenario-iframe/api";
import type { ScenarioLayoutMessageProps } from "@/views/scenario-iframe/type";
import { readAction, validRange, type ActionForm } from "./actionProperty";
import type { ActionSegment } from "./actionSegments";
import { SegmentData } from "./actionSegmentData";
import {
  readVideoMetadata,
  timeToFrame,
  validVideoRange,
  type VideoMetadata,
} from "./videoPosition";

const props = defineProps<ScenarioLayoutMessageProps>();
const emit = defineEmits<{
  ready: [];
  state: [
    value: {
      segmentId?: number | string | null;
      segmentList?: Omit<ActionSegment, "values" | "name">[];
    },
  ];
  sync: [value: ActionForm | null];
}>();
const route = useRoute();
const { t } = useI18n();
const items = shallowRef<ActionSegment[]>([]);
// items 为渲染快照；持久基准和属性由独立数据模块维护。
const segmentData = new SegmentData();
// 真实查询成功后解除等待，不依赖场景下发业务数据。
const awaitingInitialData = ref(true);
const activeId = ref<number | string | null>(null);
const labels = shallowRef<ScenarioIframeLabel[]>([]);
const video = shallowRef<VideoMetadata | null>(null);
const frameMode = ref(false);
const rows = computed(() =>
  items.value.map((item, index) => ({
    // 渲染身份与业务身份分开；空 ID 草稿使用位置，数字与字符串保持区分。
    key: item.id === null ? `draft:${index}` : `${typeof item.id}:${item.id}`,
    id: item.id,
    // 需求变更，固定展示 A两位数序号
    idTitle: `A${String(index + 1).padStart(2, "0")}`,
    name:
      item.labelId === null
        ? t("actionSegments.unselected")
        : labels.value.find((label) => label.labelId === item.labelId)
            ?.labelName ||
          item.labelName ||
          item.name ||
          t("actionSegments.unselected"),
    time: frameMode.value
      ? `${timeToFrame(item.start, video.value) ?? "—"}-${timeToFrame(item.end, video.value) ?? "—"} f`
      : `${formatTime(item.start)} – ${formatTime(item.end)} s`,
    confirmed: item.status === "confirmed",
    className: { "asp-row--active": item.id === activeId.value },
    active: item.id === activeId.value,
  })),
);

/** 展示补足毫秒位，不改变通信中的原始秒数；未填不伪装为零。 */
function formatTime(value: number | null) {
  return value === null ? "—" : value.toFixed(3);
}

/** READY、切换及初始化共用当前表单快照，不把列表身份透传给 property。 */
function syncProperty() {
  const item = items.value.find((value) => value.id === activeId.value);
  const form = item ? readAction(item) : null;
  emit("sync", form);
}

/** 切换只改变激活上下文，四种模式均允许查看；场景来源不回发激活消息。 */
function handleActivate(id: number | string | null) {
  if (activeId.value !== id) emit("state", { segmentId: id });
}
/** 固定同步标签名称，动态属性仍仅由平台缓存和收集。 */
function segmentSummaries() {
  return items.value.map(({ id, labelId, labelName, start, end, status }) => ({
    id,
    labelId,
    labelName,
    start,
    end,
    status,
  }));
}
// Scene snapshots never echo; only local property edits publish state.
const stopMessages = props.registerMessageHandler?.((event) => {
  if (event.source === "scenario" && event.type === "SCENARIO_VIDEO_METADATA") {
    video.value = readVideoMetadata(event.payload);
    return;
  }
  if (event.source === "scenario" && event.type === "SCENARIO_CURRENT_TIME") {
    frameMode.value =
      (event.payload as { type?: string } | undefined)?.type === "fps";
    return;
  }
  // 属性面板仅表达删除当前片段，由 object 维护列表并同步场景。
  if (
    event.source === "actionProperties" &&
    event.type === "PLATFORM_PROPERTY_DELETE"
  ) {
    if (activeId.value === null) return;
    segmentData.remove(activeId.value);
    items.value = segmentData.items();
    activeId.value = null;
    emit("state", { segmentId: null, segmentList: segmentSummaries() });
    syncProperty();
    return;
  }
  if (event.source === "actionProperties" && event.type === "PLATFORM_READY") {
    syncProperty();
    // 属性 READY 原本只中继给片段；同时通知场景补发视频上下文。
    emit("ready");
  } else if (
    event.source === "scenario" &&
    event.type === "SCENARIO_STATE_CHANGE"
  ) {
    const before = items.value.find((item) => item.id === activeId.value);
    if (!segmentData.state(event.payload)) return;
    const changed = activeId.value !== segmentData.activeId;
    items.value = segmentData.items();
    activeId.value = segmentData.activeId;
    const after = items.value.find((item) => item.id === activeId.value);
    if (changed || !utils.isEqual(before, after)) syncProperty();
  } else if (
    event.source === "actionProperties" &&
    event.type === "PLATFORM_PROPERTY_FORM_SYNC"
  ) {
    const value = readAction(event.payload);
    if (!value || activeId.value === null) return;
    const before = segmentSummaries();
    segmentData.edit(activeId.value, value, {
      video: video.value,
      frameMode: frameMode.value,
    });
    items.value = segmentData.items();
    const segmentList = segmentSummaries();
    if (!utils.isEqual(before, segmentList))
      emit("state", { segmentId: activeId.value, segmentList });
  }
});
// Object alone collects segment forms, avoiding duplicate property results.
const stops = ["annotation-draft", "annotation-submit"].map((purpose) =>
  props.registerCollector?.(purpose, () => {
    if (
      !segmentData.dataReady ||
      !segmentData.stateReady ||
      (frameMode.value && !video.value)
    )
      return {
        valid: false,
        errors: [{ message: t("actionSegments.notReady") }],
      };
    if (
      purpose === "annotation-submit" &&
      items.value.some(
        (item) =>
          item.status !== "confirmed" ||
          item.labelId === null ||
          !(video.value
            ? validVideoRange(item.start, item.end, video.value, true)
            : validRange(item.start, item.end, true)),
      )
    )
      return {
        valid: false,
        // 不将标签和时间错误混为“待确认”，并保留片段字段路径。
        errors: items.value.flatMap((item, index) => {
          const field = `segmentList.${index}`;
          const errors: { field: string; message: string }[] = [];
          if (item.status !== "confirmed")
            errors.push({
              field: `${field}.status`,
              message: t("actionSegments.pending"),
            });
          if (item.labelId === null)
            errors.push({
              field: `${field}.labelId`,
              message: t("actionSegments.requiredLabel"),
            });
          if (
            !(video.value
              ? validVideoRange(item.start, item.end, video.value, true)
              : validRange(item.start, item.end, true))
          )
            errors.push({
              field: `${field}.range`,
              message: t("actionSegments.invalidRange"),
            });
          return errors;
        }),
      };
    return { data: segmentData.collect() };
  }),
);
watch(
  () => [route.params.taskId, route.params.itemId],
  async ([taskId, itemId], _previous, onCleanup) => {
    let current = true;
    onCleanup(() => {
      current = false;
    });
    segmentData.reset();
    video.value = null;
    frameMode.value = false;
    awaitingInitialData.value = true;
    items.value = [];
    activeId.value = null;
    labels.value = [];
    syncProperty();
    emit("ready");
    if (typeof taskId !== "string" || !taskId) return;
    try {
      const [config, initial] = await Promise.all([
        scenarioIframeApi.getLabelConfig(taskId, "ACTION_SEGMENT"),
        scenarioIframeApi.queryAnnotations(taskId, String(itemId), {
          scope: { targetTypes: ["SEGMENT"] },
        }),
      ]);
      if (!current) return;
      labels.value = utils.uniqBy(config.labels, "labelId");
      const objects = initial.SEGMENT ?? [];
      if (!segmentData.initialize({ SEGMENT: objects }))
        throw new Error(t("scenarioIframeLayout.loadFailed"));
      const segmentList = objects.map((object) => {
        const front = object.classAttributes?.frontObject;
        const value =
          front && typeof front === "object" && !Array.isArray(front)
            ? front
            : {};
        return {
          id: object.id,
          labelId: object.labelId,
          start:
            typeof value.startSeconds === "number" ? value.startSeconds : null,
          end: typeof value.endSeconds === "number" ? value.endSeconds : null,
          status:
            value.confirmationStatus === "CONFIRMED"
              ? "confirmed"
              : value.confirmationStatus === "PENDING"
                ? "pending"
                : null,
        };
      });
      if (!segmentData.state({ segmentId: null, segmentList }))
        throw new Error(t("scenarioIframeLayout.loadFailed"));
      items.value = segmentData.items();
      awaitingInitialData.value = false;
      emit("state", { segmentId: null, segmentList: segmentSummaries() });
      syncProperty();
    } catch (cause) {
      // 配置失败保留场景片段，沿用统一消息提示。
      if (current)
        message.error(
          cause instanceof Error
            ? cause.message
            : t("scenarioIframeLayout.loadFailed"),
        );
    }
  },
  { immediate: true },
);

onBeforeUnmount(() => {
  stopMessages?.();
  stops.forEach((stop) => stop?.());
});
</script>

<template>
  <section class="action-segments-panel font-base">
    <header class="asp-heading">{{ t("actionSegments.title") }}</header>
    <div v-if="awaitingInitialData" class="asp-empty"><a-spin /></div>
    <template v-else>
      <div class="asp-list" :aria-label="t('actionSegments.title')">
        <button
          v-for="row in rows"
          :key="row.key"
          type="button"
          class="asp-row"
          :class="row.className"
          :aria-pressed="row.active"
          @click="handleActivate(row.id)"
        >
          <span class="asp-id" :title="row.idTitle">{{ row.idTitle }}</span>
          <span class="asp-detail"
            ><span class="asp-name">{{ row.name }}</span
            ><span class="asp-time font-xs">{{ row.time }}</span></span
          >
          <CheckOutlined
            v-if="row.confirmed"
            class="asp-confirmed"
            :aria-label="t('actionProperty.confirmed')"
          />
        </button>
      </div>
      <div v-if="!rows.length" class="asp-empty">
        <a-empty :description="t('actionSegments.empty')" />
      </div>
    </template>
  </section>
</template>

<style scoped>
.action-segments-panel {
  height: 100%;
  min-height: 0;
  padding: var(--sip-padding);
  display: flex;
  flex-direction: column;
  background: var(--dm-bg-container);
  color: var(--dm-text);
}
.asp-heading {
  padding: 4px 10px;
  color: var(--dm-text-3);
}
.asp-list {
  overflow: auto;
  min-height: 0;
  padding: 0 2px;
}
.asp-row {
  display: flex;
  gap: 10px;
  width: 100%;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: inherit;
  text-align: left;
  padding: 10px;
  cursor: pointer;
  align-items: flex-start;
}
.asp-row--active {
  background: var(--dm-item-active-bg);
  color: var(--dm-primary);
}
.asp-row:focus-visible {
  outline: 2px solid var(--dm-primary);
  outline-offset: -2px;
}
.asp-id {
  flex-shrink: 0;
  max-width: 64px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--dm-text-3);
}
.asp-detail {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.asp-name {
  overflow-wrap: anywhere;
}
.asp-time {
  color: var(--dm-text-3);
}
.asp-confirmed {
  align-self: center;
  color: var(--dm-success);
}
.asp-empty {
  flex: 1;
  min-height: 160px;
  display: grid;
  place-items: center;
  padding: 16px 16px 15vh;
}
</style>
