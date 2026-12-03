<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from "vue";
import { useRoute } from "vue-router";
import { useI18n } from "vue-i18n";
import { message } from "ant-design-vue";
import { AimOutlined, DeleteOutlined } from "@ant-design/icons-vue";
import { useThemeStore } from "@/stores/theme";
import utils from "@/utils";
import {
  scenarioIframeApi,
  type ScenarioIframeLabel,
} from "@/views/scenario-iframe/api";
import type { ScenarioLayoutMessageProps } from "@/views/scenario-iframe/type";
import type { MessageHandle } from "@/views/scenario-iframe/messages/message";
import PropertyForm from "@/views/scenario-iframe/templates/PropertyForm.vue";
import { toDynamicFormSchema } from "@/views/scenario-iframe/layouts/2d/data";
import { isAnnotationPanelReadonly } from "./annotationPermission";
import {
  emptyAction,
  readAction,
  validRange,
  validTime,
  type ActionForm,
} from "./actionProperty";
import {
  frameToTime,
  timeToFrame,
  readVideoMetadata,
  validVideoRange,
  type VideoMetadata,
} from "./videoPosition";

const props = defineProps<ScenarioLayoutMessageProps>();
const emit = defineEmits<{
  ready: [];
  sync: [value: ActionForm];
  remove: [];
}>();
const route = useRoute();
const { t } = useI18n();
const themeStore = useThemeStore();
const theme = computed(() => (themeStore.isDark ? "dark" : "light"));
const form = ref<ActionForm>(emptyAction());
// 激活状态独立于标签选择，未选标签的真实片段仍需允许编辑。
const hasActiveSegment = ref(false);
// 仅在本地重置模板校验；此渲染版本不参与任何通信载荷。
const formGeneration = ref(0);
const labels = shallowRef<ScenarioIframeLabel[]>([]);
const loading = ref(false);
const loaded = ref(false);
const loadFailed = ref(false);
const loadAttempt = ref(0);
const timeError = ref(false);
// 保留输入边界的非法帧状态，避免换算失败后误用上次合法秒数。
const invalidEndInput = ref(false);
const labelError = ref(false);
const currentTime = ref<number | null>(null);
const video = shallowRef<VideoMetadata | null>(null);
const frameMode = ref(false);
const startValue = computed(() =>
  frameMode.value
    ? (timeToFrame(form.value.start, video.value) ?? undefined)
    : (form.value.start ?? undefined),
);
const endValue = computed(() =>
  frameMode.value
    ? (timeToFrame(form.value.end, video.value) ?? undefined)
    : (form.value.end ?? undefined),
);
const inputDisabled = computed(
  () => disabled.value || (frameMode.value && !video.value),
);
const startLabel = computed(() =>
  t(frameMode.value ? "actionProperty.startFrame" : "actionProperty.start"),
);
const endLabel = computed(() =>
  t(frameMode.value ? "actionProperty.endFrame" : "actionProperty.end"),
);
const rangeHelp = computed(() =>
  t(
    frameMode.value
      ? "actionProperty.invalidFrameRange"
      : "actionProperty.invalidRange",
  ),
);
const locateLabel = computed(() =>
  t(
    frameMode.value
      ? "actionProperty.currentEndFrame"
      : "actionProperty.currentEnd",
  ),
);
/** 在控件读取输入前截去多余小数，兼容键盘输入和粘贴。 */
function handleEndTextInput(event: Event) {
  if (frameMode.value || !(event.target instanceof HTMLInputElement)) return;
  const input = event.target;
  const limited = input.value.replace(/(\.\d{3})\d+/g, "$1");
  if (limited !== input.value) {
    const cursor = input.selectionStart;
    input.value = limited;
    if (cursor !== null)
      input.setSelectionRange(
        Math.min(cursor, limited.length),
        Math.min(cursor, limited.length),
      );
  }
}
/** 秒数仅格式化显示，不改写定位或帧换算得到的精确值。 */
function formatEnd(
  value: number | string | undefined,
  info: { userTyping: boolean; input: string },
) {
  if (info.userTyping) return info.input;
  if (value === undefined || value === "") return "";
  const [whole, fraction = ""] = String(value).split(".");
  return `${whole}.${fraction.slice(0, 3).padEnd(3, "0")}`;
}
/** 仅在输入边界换算帧号；表单与中继始终持有秒数。 */
function handleEndInput(value: number | string | null) {
  if (inputDisabled.value) return;
  invalidEndInput.value = typeof value === "string";
  if (typeof value === "string") return;
  const seconds =
    value === null
      ? null
      : frameMode.value
        ? frameToTime(value, video.value)
        : value;
  if (value !== null && seconds === null) {
    invalidEndInput.value = true;
    timeError.value = true;
    return;
  }
  handleTimeChange("end", seconds);
}
/** 帧模式依赖视频信息；秒模式兼容未接入元信息的旧场景。 */
function rangeValid(required = false) {
  if (invalidEndInput.value) return false;
  if (frameMode.value && !video.value) return false;
  if (
    frameMode.value &&
    form.value.start !== null &&
    form.value.end !== null &&
    timeToFrame(form.value.end, video.value)! <=
      timeToFrame(form.value.start, video.value)!
  )
    return false;
  return video.value
    ? validVideoRange(form.value.start, form.value.end, video.value, required)
    : validRange(form.value.start, form.value.end, required);
}
// 引用只用于调用模板公开的校验接口，不读取模板内部表单状态。
const propertyForm = ref<InstanceType<typeof PropertyForm>>();
let revision = 0;
let readySent = false;
let confirmation: MessageHandle | undefined;
const disabled = computed(() => isAnnotationPanelReadonly(route.query));
// 标签与确认依赖配置；时间输入仅受模式权限控制。
const configDisabled = computed(() => disabled.value || !loaded.value);
// 权限变化也使正在等待的场景时间失效，不能切回编辑后套用旧回执。
watch(
  () => [route.query.mode, route.query.taskMode, route.query.itemMode],
  () => {
    revision++;
  },
);
const selectedLabel = computed(() =>
  labels.value.find((label) => label.labelId === form.value.labelId),
);
// 标签切换不使用配置默认值，初始属性必须为空。
const schema = computed(() =>
  toDynamicFormSchema(selectedLabel.value?.attributes ?? []).map((field) => ({
    ...field,
    value: undefined,
  })),
);
const options = computed(() =>
  labels.value.map((label) => ({
    value: label.labelId,
    label: label.labelName,
  })),
);
const title = computed(
  () => selectedLabel.value?.labelName ?? t("actionProperty.emptyTitle"),
);
const confirmed = computed(() => form.value.status === "confirmed");
const statusColor = computed(() => (confirmed.value ? "success" : "warning"));
const statusText = computed(() =>
  t(confirmed.value ? "actionProperty.confirmed" : "actionProperty.pending"),
);
const buttonText = computed(() =>
  t(confirmed.value ? "actionProperty.completed" : "actionProperty.complete"),
);
const buttonType = computed(() => (confirmed.value ? "default" : "primary"));
const buttonClass = computed(() => ({
  "app-complete--confirmed": confirmed.value,
}));

/**
 * 发出当前片段的独立快照，避免后续编辑改变已排队的载荷。
 * 完整属性快照只发给 object，由 object 判断概要是否需要同步场景。
 */
function notify() {
  // 标签与属性编辑共享出口，不能绕过结束位置校验发送本地非法草稿。
  if (!rangeValid(true)) {
    timeError.value = true;
    return;
  }
  const snapshot = utils.cloneDeep(form.value);
  // object 需要所有有效概要变化；属性值不发送到场景。
  emit("sync", snapshot);
}

/**
 * 输入阶段只修改本地草稿，失焦时才校验并通知场景。
 * 空输入保留 null，不把未填写时间转换为零。
 * 修改确认片段立即回退待确认，并使等待中的取时回执失效。
 */
function handleTimeChange(
  field: "start" | "end",
  value: number | string | null,
) {
  if (
    disabled.value ||
    typeof value === "string" ||
    form.value[field] === value
  )
    return;
  form.value[field] = value;
  form.value.status = "pending";
  // 改回原时间也需要同步已撤销的确认状态，不能仅按最终时间去重。
  lastTimes = "";
  revision++;
}

let lastTimes = "";
/**
 * 失焦、回车和快捷设置检查完整时间区间，空值也不能同步。
 * 与上次有效时间相同不重复发送，非法区间仅展示错误。
 */
function handleTimeBlur() {
  if (disabled.value) return;
  timeError.value = !rangeValid(true);
  const times = JSON.stringify([form.value.start, form.value.end]);
  if (!timeError.value && times !== lastTimes) {
    lastTimes = times;
    notify();
  }
}

/**
 * 点击时才将场景最新推送时间填入结束时间，不发起请求。
 * 保留原始秒数，不进行截断或四舍五入，并沿用时段校验。
 */
function handleCurrentTime() {
  if (
    inputDisabled.value ||
    !hasActiveSegment.value ||
    currentTime.value === null
  )
    return;
  handleTimeChange("end", currentTime.value);
  invalidEndInput.value = false;
  handleTimeBlur();
}

/**
 * 标签变化意味着属性定义整体切换，不能继承上个标签的同名字段。
 * 不使用标签配置中的默认值，新标签的属性值从空对象开始。
 * 同时通知场景和 object，让时间轴与片段列表撤销确认状态。
 */
function handleLabel(value: unknown) {
  // Select supports several value shapes; this panel only accepts numeric label IDs.
  if (typeof value !== "number") return;
  if (configDisabled.value || form.value.labelId === value) return;
  form.value = {
    ...form.value,
    labelId: value,
    labelName:
      labels.value.find((label) => label.labelId === value)?.labelName ?? "",
    values: {},
    status: "pending",
  };
  labelError.value = false;
  revision++;
  notify();
}

/**
 * 模板只发单字段补丁，布局拥有完整属性对象并负责合并。
 * 相同补丁不发送消息，避免无变化的控件回调撤销确认。
 * 只读模式也在此检查权限，不单独依赖控件 disabled。
 */
function handleProperties(values: Record<string, unknown>) {
  if (
    disabled.value ||
    utils.isEqual(
      values,
      Object.fromEntries(
        Object.keys(values).map((key) => [key, form.value.values[key]]),
      ),
    )
  )
    return;
  form.value.values = { ...form.value.values, ...values };
  form.value.status = "pending";
  revision++;
  notify();
}

/**
 * 确认时统一校验时间、标签及所选标签的动态属性规则。
 * 模板公开接口负责字段错误展示，布局仅判断错误集合是否为空。
 * 不执行持久化请求，校验通过后由消息通知宿主更新片段状态。
 */
function handleConfirm() {
  if (configDisabled.value || confirmed.value) return;
  timeError.value = !rangeValid(true);
  labelError.value = !selectedLabel.value;
  const errors =
    propertyForm.value?.validateValues([], form.value.values, true) ?? [];
  if (timeError.value || labelError.value || errors.length) return;
  form.value.status = "confirmed";
  revision++;
  notify();
}

/**
 * 删除只通知 object，由 object 删除激活项并同步场景列表。
 * 确认框打开后若片段已改变，旧确认操作不得删除新的片段。
 * 用户取消时不发消息；确认后立即恢复初始空态等待新初始化。
 */
function handleRemove() {
  if (disabled.value || !hasActiveSegment.value) return;
  const current = revision;
  confirmation = props.openMessage?.({
    kind: "confirm",
    props: {
      title: t("actionProperty.deleteTitle"),
      content: t("actionProperty.deleteContent"),
      okText: t("common.confirmAction"),
      cancelText: t("common.cancel"),
      danger: true,
    },
    on: {
      confirm() {
        if (disabled.value || !hasActiveSegment.value || current !== revision)
          return;
        emit("remove");
        reset();
      },
    },
  });
}

/**
 * 新任务、切样本、外部完整初始化以及删除共用同一空态规则。
 * revision 防止等待中的旧取时结果覆盖重置后的表单。
 * 清除时间去重基线和校验，避免新片段继承上次错误提示。
 */
function reset() {
  hasActiveSegment.value = false;
  revision++;
  formGeneration.value++;
  form.value = emptyAction();
  timeError.value = false;
  invalidEndInput.value = false;
  labelError.value = false;
  lastTimes = JSON.stringify([null, null]);
}

/** 失败重试保留当前草稿，重新取得配置后才开放标签与确认操作。 */
function handleRetryConfig() {
  if (!loading.value) loadAttempt.value++;
}

// 完整同步替换全部状态；动作变更按接收顺序应用，不再依赖片段身份匹配。
const stopMessages = props.registerMessageHandler?.((event) => {
  if (event.source === "scenario" && event.type === "SCENARIO_VIDEO_METADATA") {
    video.value = readVideoMetadata(event.payload);
    return;
  }
  if (event.source === "scenario" && event.type === "SCENARIO_CURRENT_TIME") {
    const payload = event.payload as
      | { type?: string; time?: unknown; fps?: unknown }
      | undefined;
    frameMode.value = payload?.type === "fps";
    if (frameMode.value) {
      currentTime.value =
        typeof payload?.fps === "number"
          ? frameToTime(payload.fps, video.value)
          : null;
      return;
    }
    if (
      payload &&
      typeof payload === "object" &&
      "time" in payload &&
      validTime(payload.time)
    )
      currentTime.value = payload.time;
    return;
  }
  if (
    event.source !== "actions" ||
    event.type !== "PLATFORM_PROPERTY_FORM_SYNC"
  )
    return;
  if (event.payload === null) {
    reset();
    return;
  }
  const value = readAction(event.payload);
  if (!value) return;
  reset();
  hasActiveSegment.value = true;
  form.value = value;
  lastTimes = JSON.stringify([value.start, value.end]);
});

/**
 * 标签配置由平台获取，片段结果只由 object 或场景提供。
 * 当前接口未支持 ACTION_SEGMENT 筛选，暂合并全部返回标签并去重。
 * 配置和业务订阅都准备好后发送 ready，避免场景过早下发初始值。
 */
watch(
  () => [route.params.taskId, route.params.itemId, loadAttempt.value],
  async ([taskId, itemId], previous, onCleanup) => {
    let active = true;
    onCleanup(() => {
      active = false;
    });
    // 同一任务重试只刷新配置，不丢弃用户已填写的时段草稿。
    const contextChanged =
      !previous || taskId !== previous[0] || itemId !== previous[1];
    if (contextChanged) {
      reset();
      currentTime.value = null;
      video.value = null;
      frameMode.value = false;
      readySent = false;
    }
    loaded.value = false;
    loadFailed.value = false;
    loading.value = false;
    labels.value = [];
    if (typeof taskId !== "string" || !taskId) return;
    loading.value = true;
    try {
      const config = await scenarioIframeApi.getLabelConfig(
        taskId,
        "ACTION_SEGMENT",
      );
      if (!active) return;
      labels.value = [
        ...new Map(
          config.labels.map((label) => [label.labelId, label]),
        ).values(),
      ];
      loaded.value = true;
      // 首次请求失败后重试成功，也必须通知片段面板补发初始值。
      if (!readySent) {
        readySent = true;
        emit("ready");
      }
    } catch (cause) {
      if (active) loadFailed.value = true;
      if (active)
        message.error(
          cause instanceof Error
            ? cause.message
            : t("scenarioIframeLayout.loadFailed"),
        );
    } finally {
      if (active) loading.value = false;
    }
  },
  { immediate: true },
);

// 仅提交检查本地未同步的错误；暂存继续由片段面板收集最后同步快照。
const stopCollect = props.registerCollector?.("annotation-submit", () => {
  if (!hasActiveSegment.value || rangeValid(true)) return { valid: true };
  timeError.value = true;
  return {
    valid: false,
    errors: [{ field: "actionProperties.end", message: rangeHelp.value }],
  };
});

onBeforeUnmount(() => {
  revision++;
  stopMessages?.();
  stopCollect?.();
  confirmation?.destroy();
});
</script>

<template>
  <div class="action-property-panel font-base">
    <header v-if="hasActiveSegment" class="app-header">
      <strong class="font-md">{{ title }}</strong
      ><a-tag class="m-l-10" :color="statusColor">{{ statusText }}</a-tag>
      <div class="flex-1"></div>
      <a-button
        type="text"
        danger
        class="app-remove icon-btn"
        :disabled="disabled"
        :aria-label="t('actionProperty.remove')"
        @click="handleRemove"
        ><DeleteOutlined
      /></a-button>
    </header>
    <div
      class="app-content"
      :class="{ 'app-content--empty': !hasActiveSegment }"
    >
      <a-empty
        v-if="!hasActiveSegment"
        :description="t('actionProperty.noActiveSegment')"
      />
      <a-spin v-else :spinning="loading">
        <a-form layout="vertical" size="middle">
          <div class="app-section-title">
            <strong>{{ t("actionProperty.range") }}</strong
            ><a-tooltip
              :title="t('actionProperty.rangeTip')"
              placement="bottomRight"
              arrow-point-at-center
              ><a-button type="link">{{
                t("actionProperty.how")
              }}</a-button></a-tooltip
            >
          </div>
          <a-form-item
            :validate-status="timeError ? 'error' : undefined"
            :help="timeError ? rangeHelp : undefined"
          >
            <div class="app-times">
              <a-form-item
                :label="startLabel"
                required
                :validate-status="timeError ? 'error' : undefined"
              >
                <div class="app-time-control">
                  <a-input-number
                    :value="startValue"
                    :disabled="true"
                    :min="frameMode ? 1 : 0"
                    :step="frameMode ? 1 : 0.1"
                    :precision="frameMode ? 0 : 3"
                    @blur="handleTimeBlur"
                  />
                </div>
              </a-form-item>
              <a-form-item
                :label="endLabel"
                required
                :validate-status="timeError ? 'error' : undefined"
              >
                <div
                  class="app-time-control"
                  @input.capture="handleEndTextInput"
                >
                  <a-input-number
                    :value="endValue"
                    :disabled="inputDisabled"
                    :step="frameMode ? 1 : 0.1"
                    :max="frameMode ? undefined : video?.duration"
                    :formatter="frameMode ? undefined : formatEnd"
                    @change="handleEndInput"
                    @blur="handleTimeBlur"
                    @press-enter="handleTimeBlur"
                  /><a-button
                    class="app-time-locate"
                    :disabled="inputDisabled || currentTime === null"
                    :aria-label="locateLabel"
                    @click="handleCurrentTime"
                    ><template #icon><AimOutlined /></template
                  ></a-button>
                </div>
              </a-form-item>
            </div>
          </a-form-item>
          <strong class="app-section-title">{{
            t("actionProperty.operation")
          }}</strong>
          <a-form-item
            :label="t('actionProperty.label')"
            required
            :validate-status="labelError ? 'error' : undefined"
            :help="labelError ? t('actionProperty.requiredLabel') : undefined"
          >
            <a-select
              :value="form.labelId ?? undefined"
              :options="options"
              :disabled="configDisabled"
              @change="handleLabel"
            />
          </a-form-item>
          <a-button
            v-if="loadFailed"
            :loading="loading"
            @click="handleRetryConfig"
            >{{ t("actionProperty.retryConfig") }}</a-button
          >
        </a-form>
        <PropertyForm
          v-if="selectedLabel"
          :key="`${formGeneration}:${form.labelId}`"
          ref="propertyForm"
          :schema="schema"
          :values="form.values"
          :disabled="configDisabled"
          :theme="theme"
          @change="handleProperties"
        />
      </a-spin>
    </div>
    <footer v-if="hasActiveSegment" class="app-footer">
      <a-button
        block
        :type="buttonType"
        :class="buttonClass"
        :disabled="configDisabled || inputDisabled"
        @click="handleConfirm"
        >{{ buttonText }}</a-button
      >
    </footer>
  </div>
</template>

<style scoped lang="less">
.action-property-panel {
  height: 100%;
  display: flex;
  flex-direction: column;
  color: var(--dm-text);
  background: var(--dm-bg-container);
}
.app-header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px var(--sip-padding);
  flex-shrink: 0;
}
.app-remove {
  color: var(--dm-error);
}
.app-content {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 8px var(--sip-padding);
}
/* 为底部保留更多留白，使空状态在可用区域居中略偏上。 */
.app-content--empty {
  display: grid;
  place-items: center;
  padding: 16px 16px 15vh;
}
.app-section-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
}
.app-times {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}
.app-times :deep(.ant-form-item) {
  flex: 1;
  min-width: 140px;
  margin-bottom: 0;
}
.app-time-control {
  display: flex;
  gap: 6px;
}
.app-time-locate {
  flex: 0 0 32px;
  width: 32px;
  height: 32px;
  padding: 0;
}
.app-time-control :deep(.ant-input-number) {
  flex: 1;
  min-width: 0;
}
.app-footer {
  padding: 12px var(--sip-padding);
  border-top: 1px solid var(--dm-border);
  flex-shrink: 0;
}
.app-complete--confirmed {
  color: var(--dm-info);
  background: var(--dm-info-bg);
  border-color: var(--dm-info-border);
}
.app-content :deep(.scenario-property-form),
.app-content :deep(.dynamic-form-panel) {
  padding: 0;
  height: auto;
  overflow: visible;
}
</style>
