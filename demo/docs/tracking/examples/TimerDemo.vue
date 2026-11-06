<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import type { TrackingSDK } from "./sdk";
import { text } from "./content";
import { validateInterval } from "./validation";
import { useFeedback } from "./useFeedback";
import SourceCode from "./SourceCode.vue";

const props = defineProps<{ sdk: TrackingSDK }>();
const interval = ref<number | null>(1000);
const state = ref<"idle" | "running" | "paused" | "destroyed">("idle");
const formatted = ref("00:00:00");
const reference = ref("00:00:00.0");
const active = computed(
  () => state.value === "running" || state.value === "paused",
);
const status = computed(() => text[state.value]);
const { result, failed, run } = useFeedback();
let timer: InstanceType<TrackingSDK["ActivityTimer"]> | undefined;
let referenceStarted = 0;
let referenceTimeout: ReturnType<typeof setInterval> | undefined;
const code = computed(
  () =>
    `import { ActivityTimer } from "/sdk/tracking.es.js";\n\nconst timer = new ActivityTimer({\n  intervalMs: ${interval.value},\n  onTick: ({ formatted }) => { output.textContent = formatted; },\n});\ntimer.resume();\n// 按业务需要暂停、恢复，结束时释放\ntimer.pause();\ntimer.resume();\ntimer.destroy();`,
);

/** 对照时间按实际经过时长计算，不跟随业务计时器暂停。 */
function updateReference() {
  const tenths = Math.floor((performance.now() - referenceStarted) / 100);
  const seconds = Math.floor(tenths / 10);
  const clock = [
    Math.floor(seconds / 3600),
    Math.floor(seconds / 60) % 60,
    seconds % 60,
  ]
    .map((value) => String(value).padStart(2, "0"))
    .join(":");
  reference.value = `${clock}.${tenths % 10}`;
}

/** 校验完成才开始，两条独立时间线同时归零。 */
function handleCreate() {
  run(() => {
    const intervalMs = validateInterval(interval.value);
    timer = new props.sdk.ActivityTimer({
      intervalMs,
      onTick: (snapshot) => {
        formatted.value = snapshot.formatted;
      },
    });
    formatted.value = timer.formatted;
    timer.resume();
    referenceStarted = performance.now();
    updateReference();
    referenceTimeout = setInterval(updateReference, 500);
    state.value = "running";
    return text.created;
  });
}

/** 暂停立即同步最终读数，对照时间继续运行。 */
function handlePause() {
  timer?.pause();
  if (timer) formatted.value = timer.formatted;
  state.value = "paused";
}

/** 恢复同一计时器，保留之前有效时长。 */
function handleResume() {
  timer?.resume();
  state.value = "running";
}

/** 离页和销毁按钮共用清理，保留两项最终展示且允许再次开始。 */
function handleDestroy() {
  timer?.destroy();
  timer = undefined;
  if (referenceTimeout !== undefined) {
    clearInterval(referenceTimeout);
    updateReference();
    referenceTimeout = undefined;
  }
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
  <section class="tracking-timer">
    <p class="td-description">{{ text.timerDescription }}</p>
    <a-form layout="vertical" size="middle">
      <a-form-item :label="text.interval"
        ><a-input-number
          v-model:value="interval"
          :min="1"
          :max="2147483647"
          :disabled="active"
      /></a-form-item>
    </a-form>
    <div class="td-readings">
      <a-statistic :title="text.sdkTime" :value="formatted" />
      <a-statistic :title="text.reference" :value="reference" />
    </div>
    <p class="td-description">{{ text.referenceHint }}</p>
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
