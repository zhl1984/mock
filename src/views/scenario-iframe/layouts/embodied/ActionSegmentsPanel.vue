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
import { emptyAction, readAction } from "./actionProperty";
import {
  readSegments,
  updateSegment,
  type ActionSegment,
} from "./actionSegments";

const props = defineProps<ScenarioLayoutMessageProps>();
const emit = defineEmits<{
  activate: [value: { id: number | null }];
  sync: [value: ReturnType<typeof emptyAction>];
}>();
const route = useRoute();
const { t } = useI18n();
const items = shallowRef<ActionSegment[]>([]);
const activeId = ref<number | null>(null);
const labels = shallowRef<ScenarioIframeLabel[]>([]);
const rows = computed(() =>
  items.value.map((item) => ({
    id: item.id,
    name:
      item.labelId === null
        ? t("actionSegments.unselected")
        : labels.value.find((label) => label.labelId === item.labelId)
            ?.labelName ||
          item.name ||
          t("actionSegments.unselected"),
    time: `${formatTime(item.start)} – ${formatTime(item.end)} s`,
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
  emit("sync", form ?? emptyAction());
}

/** 切换只改变激活上下文，四种模式均允许查看；场景来源不回发激活消息。 */
function activate(id: number | null, notify: boolean) {
  if (id !== null && !items.value.some((item) => item.id === id)) return;
  activeId.value = id;
  if (notify) emit("activate", { id });
  syncProperty();
}

/** 用户重复点击当前项不重复初始化，避免打断属性面板尚未失焦的输入。 */
function handleActivate(id: number) {
  if (activeId.value !== id) activate(id, true);
}

// 监听先于外部列表初始化；完整属性只在 object/property 间流动。
const stopMessages = props.registerMessageHandler?.((event) => {
  if (
    event.source === "property" &&
    event.type === "ACTION_PROPERTY_FORM_READY"
  ) {
    syncProperty();
  } else if (
    event.source === "scenario" &&
    event.type === "ACTION_SEGMENTS_SYNC"
  ) {
    const value = readSegments(event.payload);
    if (!value) return;
    items.value = value.items;
    activeId.value = value.activeId;
    syncProperty();
  } else if (
    event.source === "scenario" &&
    event.type === "ACTION_SEGMENT_ID_CHANGE"
  ) {
    const payload = event.payload;
    if (
      payload &&
      typeof payload === "object" &&
      "id" in payload &&
      (payload.id === null || typeof payload.id === "number")
    )
      activate(payload.id, false);
  } else if (
    event.source === "property" &&
    event.type === "ACTION_PROPERTY_FORM_SYNC"
  ) {
    const value = readAction(event.payload);
    if (value) items.value = updateSegment(items.value, activeId.value, value);
  } else if (
    event.source === "scenario" &&
    event.type === "ACTION_SEGMENT_CHANGE"
  ) {
    const item = items.value.find((value) => value.id === activeId.value);
    if (!item || !event.payload || typeof event.payload !== "object") return;
    const value = readAction({ ...event.payload, values: item.values });
    if (!value) return;
    if (item.labelId !== value.labelId) value.values = {};
    items.value = updateSegment(items.value, activeId.value, value);
    syncProperty();
  }
});

// 切样本立即隔离旧表单；过期配置不得覆盖新任务标签。
watch(
  () => [route.params.taskId, route.params.itemId],
  async ([taskId], _previous, onCleanup) => {
    let current = true;
    onCleanup(() => {
      current = false;
    });
    items.value = [];
    activeId.value = null;
    labels.value = [];
    syncProperty();
    if (typeof taskId !== "string" || !taskId) return;
    try {
      const config = await scenarioIframeApi.getLabelConfig(taskId);
      if (current)
        labels.value = utils.uniqBy(
          [...config.labels, ...config.globalLabels],
          "labelId",
        );
    } catch (cause) {
      // ?????????????????????????????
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
});
</script>

<template>
  <section class="action-segments-panel font-base">
    <header class="asp-heading">{{ t("actionSegments.title") }}</header>
    <div class="asp-list" :aria-label="t('actionSegments.title')">
      <button
        v-for="row in rows"
        :key="row.id"
        type="button"
        class="asp-row"
        :class="row.className"
        :aria-pressed="row.active"
        @click="handleActivate(row.id)"
      >
        <span class="asp-id">{{ row.id }}</span>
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
      <p v-if="!rows.length" class="asp-empty">
        {{ t("actionSegments.empty") }}
      </p>
    </div>
  </section>
</template>

<style scoped>
.action-segments-panel {
  height: 100%;
  min-height: 0;
  display: flex;
  flex-direction: column;
  background: var(--dm-bg-container);
  color: var(--dm-text);
}
.asp-heading {
  padding: 12px 8px;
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
  text-align: center;
  color: var(--dm-text-3);
  padding: 16px;
}
</style>
