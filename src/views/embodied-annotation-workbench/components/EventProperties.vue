<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { PlusOutlined, DeleteOutlined } from "@ant-design/icons-vue";
import { eventTypeOptions } from "@/api/embodied-annotation-workbench/options";
import type {
  InteractionEvent,
  TargetObject,
} from "@/api/embodied-annotation-workbench/types";
const props = defineProps<{
  events: InteractionEvent[];
  targets: TargetObject[];
  locked: boolean;
}>();
const emit = defineEmits<{
  add: [];
  update: [id: string, patch: Partial<InteractionEvent>];
  remove: [id: string];
  seek: [ms: number];
}>();
const { t } = useI18n();
const options = eventTypeOptions.map((value) => ({ label: value, value }));
const eventRows = computed(() =>
  props.events.map((event) => ({
    ...event,
    targetName:
      props.targets.find((target) => target.id === event.targetId)?.trackId ??
      t("embodiedWorkbench.unlinked"),
  })),
);
/** 新事件由父级取当前播放器帧与当前动作上下文。 */
function handleAdd() {
  emit("add");
}
/** 枚举值收窄后提交事件补丁。 */
function handleType(id: string, value: unknown) {
  const type = eventTypeOptions.find((option) => option === value);
  if (type) emit("update", id, { type });
}
/** 删除只作用于当前动作内指定事件。 */
function handleRemove(id: string) {
  emit("remove", id);
}
/** 点击事件帧定位到对应画面。 */
function handleSeek(ms: number) {
  emit("seek", ms);
}
</script>
<template>
  <div class="event-properties flex flex-column gap-16">
    <div class="flex-between">
      <strong class="ep-title items-center gap-4 font-md"
        >{{ t("embodiedWorkbench.eventsTab") }}
        <a-badge :count="events.length" size="small" show-zero /></strong
      ><a-button type="primary" :disabled="locked" @click="handleAdd"
        ><template #icon><PlusOutlined /></template
        >{{ t("embodiedWorkbench.addEvent") }}</a-button
      >
    </div>
    <a-empty
      v-if="!events.length"
      :description="t('embodiedWorkbench.noEvents')"
    />
    <div
      v-for="event in eventRows"
      :key="event.id"
      class="ep-event pd-12 flex flex-column gap-8"
    >
      <div class="flex items-center gap-8">
        <a-select
          class="flex-1"
          :value="event.type"
          :options="options"
          :aria-label="t('embodiedWorkbench.eventType')"
          :disabled="locked"
          @change="handleType(event.id, $event)"
        /><a-button
          type="text"
          danger
          :disabled="locked"
          :aria-label="t('embodiedWorkbench.deleteEvent')"
          @click="handleRemove(event.id)"
          ><template #icon><DeleteOutlined /></template
        ></a-button>
      </div>
      <div class="flex-between">
        <span>{{ event.actor }} · {{ event.targetName }}</span
        ><a-button type="link" @click="handleSeek(event.timeMs)">{{
          t("embodiedWorkbench.frame", { frame: event.frame })
        }}</a-button>
      </div>
    </div>
  </div>
</template>
<style scoped>
.ep-title {
  font-weight: 600;
}
.ep-event {
  border: 1px solid var(--dm-border-2);
  border-radius: 6px;
  background: var(--dm-fill-4);
  color: var(--dm-text-2);
}
</style>
