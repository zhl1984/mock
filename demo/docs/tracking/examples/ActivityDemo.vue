<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from "vue";
import type { TrackingSDK } from "./sdk";
import { text } from "./content";
import { parseProperties, validateInterval } from "./validation";
import { useFeedback } from "./useFeedback";
import SourceCode from "./SourceCode.vue";

const props = defineProps<{ sdk: TrackingSDK }>();
const form = reactive({
  key: "demo.activity",
  properties: '{"taskId":1,"itemId":1}',
  page: location.href,
  heartInterval: 3000 as number | null,
  timerInterval: 1000 as number | null,
  pauseWhenHidden: true,
  reportOnStart: true,
  reportOnEnd: true,
});
const active = ref(false);
const hidden = ref(document.hidden);
const formatted = ref("00:00:00");
const { result, failed, run } = useFeedback();
const status = computed(() =>
  active.value
    ? hidden.value && form.pauseWhenHidden
      ? text.paused
      : text.running
    : text.idle,
);
let destroy: (() => void) | undefined;
const code = computed(
  () =>
    `import { startActivityTracking } from "/sdk/tracking.es.js";\n\nconst destroy = startActivityTracking({\n  eventKey: ${JSON.stringify(form.key)},\n  properties: ${form.properties},\n  pagePath: ${JSON.stringify(form.page)},\n  heartbeat: {\n    intervalMs: ${form.heartInterval},\n    reportOnStart: ${form.reportOnStart},\n    reportOnEnd: ${form.reportOnEnd},\n  },\n  timer: {\n    intervalMs: ${form.timerInterval},\n    onTick: ({ formatted }) => { output.textContent = formatted; },\n  },\n  pauseWhenHidden: ${form.pauseWhenHidden},\n});\n\n// 业务结束或组件卸载时释放\ndestroy();`,
);

/** 全部输入校验通过才调用组合器，两个间隔与隐藏策略互相独立。 */
function handleStart() {
  run(() => {
    const properties = parseProperties(form.properties);
    const intervalMs = validateInterval(form.heartInterval);
    const timerInterval = validateInterval(form.timerInterval);
    if (!form.key.trim()) throw new Error(text.requiredKey);
    // 在 SDK 启动心跳前提示无效目标，避免后台只输出传输诊断。
    if (
      ![properties.taskId, properties.itemId].every(
        (id) => typeof id === "number" && Number.isSafeInteger(id) && id > 0,
      )
    )
      throw new Error(text.invalidIds);
    destroy = props.sdk.startActivityTracking({
      eventKey: form.key,
      properties,
      pagePath: form.page || undefined,
      heartbeat: {
        intervalMs,
        reportOnStart: form.reportOnStart,
        reportOnEnd: form.reportOnEnd,
      },
      timer: {
        intervalMs: timerInterval,
        onTick: (snapshot) => {
          formatted.value = snapshot.formatted;
        },
      },
      pauseWhenHidden: form.pauseWhenHidden,
    });
    formatted.value = "00:00:00";
    active.value = true;
    return text.created;
  });
}

/** 展示跟随页面可见性；实际暂停与恢复全部由 SDK 处理。 */
function handleVisibilityChange() {
  hidden.value = document.hidden;
}

/** 幂等结束组合统计，SDK 最终回调保留计时值。 */
function handleDestroy() {
  destroy?.();
  destroy = undefined;
  active.value = false;
  run(() => text.stopped);
}
onMounted(() => {
  document.addEventListener("visibilitychange", handleVisibilityChange);
  window.addEventListener("pagehide", handleDestroy);
});
onBeforeUnmount(() => {
  handleDestroy();
  document.removeEventListener("visibilitychange", handleVisibilityChange);
  window.removeEventListener("pagehide", handleDestroy);
});
</script>

<template>
  <section class="tracking-activity">
    <p class="td-description">{{ text.activityDescription }}</p>
    <a-form layout="vertical" size="middle" :disabled="active">
      <a-form-item :label="text.eventKey"
        ><a-input v-model:value="form.key"
      /></a-form-item>
      <a-form-item :label="text.properties"
        ><a-textarea
          v-model:value="form.properties"
          :auto-size="{ minRows: 1, maxRows: 3 }"
      /></a-form-item>
      <a-form-item :label="text.pagePath"
        ><a-input v-model:value="form.page"
      /></a-form-item>
      <div class="td-fields">
        <a-form-item :label="text.heartInterval"
          ><a-input-number
            v-model:value="form.heartInterval"
            :min="1"
            :max="2147483647"
        /></a-form-item>
        <a-form-item :label="text.interval"
          ><a-input-number
            v-model:value="form.timerInterval"
            :min="1"
            :max="2147483647"
        /></a-form-item>
      </div>
      <div class="td-options">
        <a-checkbox v-model:checked="form.pauseWhenHidden">{{
          text.hidden
        }}</a-checkbox>
        <a-checkbox v-model:checked="form.reportOnStart">{{
          text.reportStart
        }}</a-checkbox>
        <a-checkbox v-model:checked="form.reportOnEnd">{{
          text.reportEnd
        }}</a-checkbox>
      </div>
    </a-form>
    <div class="td-readings">
      <a-statistic :title="text.sdkTime" :value="formatted" /><a-tag>{{
        status
      }}</a-tag>
    </div>
    <a-space wrap>
      <a-button type="primary" :disabled="active" @click="handleStart">{{
        text.start
      }}</a-button>
      <a-button :disabled="!active" @click="handleDestroy">{{
        text.destroy
      }}</a-button>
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
