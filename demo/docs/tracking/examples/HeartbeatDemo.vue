<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from "vue";
import type { TrackingSDK } from "./sdk";
import { text } from "./content";
import { parseProperties, validateInterval } from "./validation";
import { useFeedback } from "./useFeedback";
import SourceCode from "./SourceCode.vue";

const props = defineProps<{ sdk: TrackingSDK }>();
const form = reactive({
  key: "demo.working",
  interval: 3000 as number | null,
  properties: '{"taskId":1,"itemId":1}',
});
const state = ref<"idle" | "running" | "paused" | "destroyed">("idle");
const active = computed(
  () => state.value === "running" || state.value === "paused",
);
const status = computed(() => text[state.value]);
const { result, failed, run } = useFeedback();
let heartbeat: InstanceType<TrackingSDK["Heartbeat"]> | undefined;
let activity:
  | ReturnType<InstanceType<TrackingSDK["Heartbeat"]>["start"]>
  | undefined;
const code = computed(
  () =>
    `import { Heartbeat } from "/sdk/tracking.es.js";\n\nconst heartbeat = new Heartbeat({ intervalMs: ${form.interval} });\nconst activity = heartbeat.start(${JSON.stringify(form.key)}, ${form.properties});\n\nheartbeat.pause();  // 发送 LEAVE\nheartbeat.resume(); // 新段发送 ENTER\nactivity.end();\nheartbeat.destroy();`,
);

/** 先完整校验再创建，防止无效配置留下运行中的调度器。 */
function handleCreate() {
  run(() => {
    const intervalMs = validateInterval(form.interval);
    const properties = parseProperties(form.properties);
    if (!form.key.trim()) throw new Error(text.requiredKey);
    // 心跳目标是后端要求的正安全整数，SDK 仍会执行其自身契约校验。
    if (
      ![properties.taskId, properties.itemId].every(
        (id) => typeof id === "number" && Number.isSafeInteger(id) && id > 0,
      )
    )
      throw new Error(text.invalidIds);
    const next = new props.sdk.Heartbeat({ intervalMs });
    try {
      activity = next.start(form.key, properties);
    } catch (error) {
      next.destroy();
      throw error;
    }
    heartbeat = next;
    state.value = "running";
    return text.heartResult;
  });
}

/** 暂停结束当前段，不销毁实例。 */
function handlePause() {
  heartbeat?.pause();
  state.value = "paused";
}

/** 恢复时由 SDK 生成新段标识并重新安排周期。 */
function handleResume() {
  heartbeat?.resume();
  state.value = "running";
}

/** 先结束活动再释放实例，SDK 防止重复发送结束记录。 */
function handleDestroy() {
  activity?.end();
  heartbeat?.destroy();
  heartbeat = undefined;
  activity = undefined;
  state.value = "destroyed";
  run(() => text.stopped);
}
onMounted(() => window.addEventListener("pagehide", handleDestroy));
onBeforeUnmount(() => {
  handleDestroy();
  window.removeEventListener("pagehide", handleDestroy);
});
</script>

<template>
  <section class="tracking-heartbeat">
    <p class="td-description">{{ text.heartDescription }}</p>
    <a-form layout="vertical" size="middle" :disabled="active">
      <div class="td-fields">
        <a-form-item :label="text.eventKey"
          ><a-input v-model:value="form.key"
        /></a-form-item>
        <a-form-item :label="text.heartInterval"
          ><a-input-number
            v-model:value="form.interval"
            :min="1"
            :max="2147483647"
        /></a-form-item>
      </div>
      <a-form-item :label="text.properties"
        ><a-textarea
          v-model:value="form.properties"
          :auto-size="{ minRows: 1, maxRows: 3 }"
      /></a-form-item>
    </a-form>
    <a-space wrap>
      <a-button type="primary" :disabled="active" @click="handleCreate">{{
        text.create
      }}</a-button>
      <a-button :disabled="state !== 'running'" @click="handlePause">{{
        text.pause
      }}</a-button>
      <a-button :disabled="state !== 'paused'" @click="handleResume">{{
        text.resume
      }}</a-button>
      <a-button :disabled="!active" @click="handleDestroy">{{
        text.destroy
      }}</a-button>
      <a-tag>{{ status }}</a-tag>
    </a-space>
    <div
      class="td-result"
      :class="{ 'td-result--error': failed }"
      role="status"
    >
      {{ result }}
    </div>
    <SourceCode :code="code" />
  </section>
</template>
