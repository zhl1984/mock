<script setup lang="ts">
import { computed, h, onBeforeUnmount, ref, shallowRef, watch } from "vue";
import { useRoute } from "vue-router";
import { useI18n } from "vue-i18n";
import { Modal, message } from "ant-design-vue";
import {
  AimOutlined,
  DeleteOutlined,
  ExclamationCircleFilled,
} from "@ant-design/icons-vue";
import { useThemeStore } from "@/stores/theme";
import utils from "@/utils";
import {
  scenarioIframeApi,
  type ScenarioIframeLabel,
} from "@/views/scenario-iframe/api";
import type {
  ScenarioLayoutMessageProps,
  ScenarioLayoutRequestCallbacks,
} from "@/views/scenario-iframe/type";
import PropertyForm from "@/views/scenario-iframe/templates/PropertyForm.vue";
import { toDynamicFormSchema } from "@/views/scenario-iframe/layouts/2d/data";
import {
  emptyAction,
  readAction,
  validRange,
  validTime,
  type ActionForm,
} from "./actionProperty";

const props = defineProps<ScenarioLayoutMessageProps>();
const emit = defineEmits<{
  "current-time": [
    payload: undefined,
    callbacks: ScenarioLayoutRequestCallbacks,
  ];
  ready: [];
  sync: [value: ActionForm];
  remove: [value: { labelId: number }];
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
const labelError = ref(false);
const requesting = ref<"start" | "end" | null>(null);
// 引用只用于调用模板公开的校验接口，不读取模板内部表单状态。
const propertyForm = ref<InstanceType<typeof PropertyForm>>();
let revision = 0;
let disposed = false;
let readySent = false;
let confirmation: ReturnType<typeof Modal.confirm> | undefined;
const disabled = computed(
  () =>
    ![undefined, "annotation", "re"].includes(
      route.query.mode as string | undefined,
    ),
);
// 标签与确认依赖配置；时间输入仅受模式权限控制。
const configDisabled = computed(() => disabled.value || !loaded.value);
// 权限变化也使正在等待的场景时间失效，不能切回编辑后套用旧回执。
watch(
  () => route.query.mode,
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
 * ACTION_SEGMENT_CHANGE 不包含属性，场景只负责时间、标签及状态协调。
 * sync=true 时另发完整属性快照给 object，由 SDK 经场景中继。
 */
function notify() {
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
 * 失焦检查时间精度与顺序，不要求用户此时已经填写两项。
 * 完整必填检查留给确认按钮，便于先输入开始或结束任一字段。
 * 与上次有效时间相同不重复发送，非法区间仅展示错误。
 */
function handleTimeBlur() {
  if (disabled.value) return;
  timeError.value = !validRange(form.value.start, form.value.end);
  const times = JSON.stringify([form.value.start, form.value.end]);
  if (!timeError.value && times !== lastTimes) {
    lastTimes = times;
    notify();
  }
}

/**
 * field 仅在面板本地决定填入位置，请求不带 field 或其他载荷。
 * 场景回复秒数必须符合已约定精度，不进行截断或四舍五入。
 * 编辑、切片、删除、权限变化或卸载后的回执不再写入表单。
 */
async function handleCurrentTime(field: "start" | "end") {
  if (disabled.value || requesting.value) return;
  const current = revision;
  requesting.value = field;
  try {
    const result = await new Promise<unknown>((resolve, reject) => {
      emit("current-time", undefined, { resolve, reject });
    });
    if (disposed || current !== revision || disabled.value) return;
    const time =
      result && typeof result === "object" && "time" in result
        ? result.time
        : undefined;
    if (!validTime(time)) throw new Error(t("actionProperty.invalidTime"));
    handleTimeChange(field, time);
    handleTimeBlur();
  } catch (cause) {
    if (!disposed && current === revision)
      message.error(
        cause instanceof Error ? cause.message : t("actionProperty.timeFailed"),
      );
  } finally {
    requesting.value = null;
  }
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
  timeError.value = !validRange(form.value.start, form.value.end, true);
  labelError.value = !selectedLabel.value;
  const errors =
    propertyForm.value?.validateValues([], form.value.values, true) ?? [];
  if (timeError.value || labelError.value || errors.length) return;
  form.value.status = "confirmed";
  revision++;
  notify();
}

/**
 * 删除只按约定向场景发送 labelId，由场景调度片段面板。
 * 确认框打开后若片段已改变，旧确认操作不得删除新的片段。
 * 用户取消时不发消息；确认后立即恢复初始空态等待新初始化。
 */
function handleRemove() {
  if (disabled.value || form.value.labelId === null) return;
  const labelId = form.value.labelId;
  const current = revision;
  confirmation = Modal.confirm({
    title: t("actionProperty.deleteTitle"),
    content: t("actionProperty.deleteContent"),
    class: "app-delete-confirm",
    icon: h(ExclamationCircleFilled),
    okText: t("common.confirmAction"),
    cancelText: t("common.cancel"),
    okType: "primary",
    okButtonProps: { danger: true },
    onOk() {
      if (disabled.value || current !== revision) return;
      emit("remove", { labelId });
      reset();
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
  labelError.value = false;
  lastTimes = JSON.stringify([null, null]);
}

/** 失败重试保留当前草稿，重新取得配置后才开放标签与确认操作。 */
function handleRetryConfig() {
  if (!loading.value) loadAttempt.value++;
}

// 完整同步替换全部状态；动作变更按接收顺序应用，不再依赖片段身份匹配。
const stopMessages = props.registerMessageHandler?.((event) => {
  if (event.source !== "object" || event.type !== "PLATFORM_FORM_SYNC") return;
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
      readySent = false;
    }
    loaded.value = false;
    loadFailed.value = false;
    loading.value = false;
    labels.value = [];
    if (typeof taskId !== "string" || !taskId) return;
    loading.value = true;
    try {
      const config = await scenarioIframeApi.getLabelConfig(taskId);
      if (!active) return;
      labels.value = [
        ...new Map(
          [...config.labels, ...config.globalLabels].map((label) => [
            label.labelId,
            label,
          ]),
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

onBeforeUnmount(() => {
  disposed = true;
  revision++;
  stopMessages?.();
  confirmation?.destroy();
});
</script>

<template>
  <div class="action-property-panel font-base">
    <header v-if="hasActiveSegment" class="app-header">
      <strong class="font-md">{{ title }}</strong
      ><a-tag :color="statusColor">{{ statusText }}</a-tag>
      <a-button
        type="text"
        danger
        :disabled="disabled || form.labelId === null"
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
            :help="timeError ? t('actionProperty.invalidRange') : undefined"
          >
            <div class="app-times">
              <a-form-item
                :label="t('actionProperty.start')"
                required
                :validate-status="timeError ? 'error' : undefined"
              >
                <div class="app-time-control">
                  <a-input-number
                    :value="form.start ?? undefined"
                    :disabled="disabled"
                    :min="0"
                    :step="0.1"
                    :precision="3"
                    @change="handleTimeChange('start', $event)"
                    @blur="handleTimeBlur"
                  /><a-button
                    class="app-time-locate"
                    :disabled="disabled || requesting !== null"
                    :loading="requesting === 'start'"
                    :aria-label="t('actionProperty.currentStart')"
                    @click="handleCurrentTime('start')"
                    ><template #icon><AimOutlined /></template
                  ></a-button>
                </div>
              </a-form-item>
              <a-form-item
                :label="t('actionProperty.end')"
                required
                :validate-status="timeError ? 'error' : undefined"
              >
                <div class="app-time-control">
                  <a-input-number
                    :value="form.end ?? undefined"
                    :disabled="disabled"
                    :min="0"
                    :step="0.1"
                    :precision="3"
                    @change="handleTimeChange('end', $event)"
                    @blur="handleTimeBlur"
                  /><a-button
                    class="app-time-locate"
                    :disabled="disabled || requesting !== null"
                    :loading="requesting === 'end'"
                    :aria-label="t('actionProperty.currentEnd')"
                    @click="handleCurrentTime('end')"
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
        :disabled="configDisabled"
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
  padding: 8px;
  border-bottom: 1px solid var(--dm-border);
  flex-shrink: 0;
}
.app-header strong {
  flex: 1;
  overflow-wrap: anywhere;
}
.app-content {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 16px 8px;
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
  padding: 16px 8px;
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
