<template>
  <slot v-if="controlledView" name="layout" :form="PropertyFields">
    <PropertyFields />
  </slot>
  <section v-else ref="panelRoot" class="scenario-property-panel">
    <header ref="headerRoot" class="spp-header">
      <h1 class="spp-title font-md font-bold">
        {{ $t("scenarioIframeLayout.objectProperty") }}
      </h1>
      <a-button
        type="text"
        class="spp-icon-button"
        :title="$t('scenarioIframeLayout.close')"
        :aria-label="$t('scenarioIframeLayout.close')"
        @click="handleClose"
      >
        <CloseOutlined />
      </a-button>
    </header>

    <div ref="contentRoot" class="spp-content">
      <ScenarioPropertyForm
        :schema="schema"
        :values="values"
        :theme="theme"
        @change="handlePropertyChange"
      />
    </div>

    <section v-if="isQualityMode" ref="qualityRoot" class="spp-quality">
      <ScenarioQcForm
        v-model:form="qualityForm"
        :target="qualityTarget"
        :validation-requested="validationRequested"
        compact
      />
      <footer ref="footerRoot" class="spp-footer pd-t-16 pd-x-24 pd-b-24">
        <a-button
          type="primary"
          size="large"
          block
          :disabled="!qualityTarget || qualitySaving"
          :loading="qualitySaving"
          @click="handleQualitySave"
        >
          {{ $t("scenarioIframeLayout.saveQualityComment") }}
        </a-button>
      </footer>
    </section>
  </section>
</template>

<script setup lang="ts">
import {
  computed,
  h,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from "vue";
import { CloseOutlined } from "@ant-design/icons-vue";
import { message as antMessage } from "ant-design-vue";
import { useI18n } from "vue-i18n";
import { useRoute } from "vue-router";

import type { DynamicFormField, DynamicFormTheme } from "@/dynamic-form/types";
import { useThemeStore } from "@/stores/theme";
import { QUALITY_COMMENT_MAX_LENGTH } from "@/quality-comment/validation";
import {
  scenarioIframeApi,
  type ScenarioIframeQualityIssueInput,
} from "@/views/scenario-iframe/api";

import { SCENARIO_TEMPLATE_COMPONENTS } from "../../templates";
import {
  validateQualityForm,
  type QualityFormData,
  type QualityTarget,
} from "../../templates/qualityComment";
import type {
  ScenarioLayoutMessageProps,
  ScenarioPropertySnapshot,
} from "../../type";

/**
 * initialSnapshot 仅供确有业务初始值的工作台使用；未提供时展示空状态。
 * 只要收到 PROPERTY_OBJECT_SYNC，后续展示与编辑都以消息快照为准。
 */
const props = defineProps<
  ScenarioLayoutMessageProps & {
    initialSnapshot?: ScenarioPropertySnapshot;
    /** 显式受控接入：只渲染公共字段，消息与宿主确认交由调用方适配。 */
    controlledView?: {
      schema: DynamicFormField[];
      values: Record<string, unknown> | null;
      disabled: boolean;
      theme: DynamicFormTheme;
    };
  }
>();

const emit = defineEmits<{
  /** 受控模式仅发字段补丁，绝不修改宿主确认值或触发旧质检收集。 */
  (event: "change", values: Record<string, unknown>): void;
  (event: "close"): void;
  /** 关闭前清空标签面板的对象选择，避免列表残留高亮。 */
  (event: "property-clear"): void;
  /** 表单挂载后请求标签面板补发当前对象快照。 */
  (event: "property-ready", payload: object): void;
  /** 把属性卡片的真实内容高度同步给宿主，由宿主调整 iframe 容器。 */
  (event: "property-resize", payload: { height: number }): void;
  /** 把单次字段修改按对象 ID 回传给标签面板。 */
  (
    event: "property-change",
    payload: { objectId: string | number; values: Record<string, unknown> },
  ): void;
}>();

const ScenarioPropertyForm = SCENARIO_TEMPLATE_COMPONENTS.property;
const ScenarioQcForm = SCENARIO_TEMPLATE_COMPONENTS.qc;
/**
 * 稳定的字段组件供布局插槽摆放；回填只更新 props，不重建组件而打断输入。
 * 每次渲染绑定该次视图，旧表单迟到事件不能写入已经切换的视图。
 */
function PropertyFields() {
  const view = props.controlledView;
  if (!view) return null;
  return h(ScenarioPropertyForm, {
    ...view,
    onChange: (changes: Record<string, unknown>) => {
      if (view !== props.controlledView || view.disabled) return;
      emit("change", changes);
    },
  });
}
const themeStore = useThemeStore();
const route = useRoute();
const { t } = useI18n();
const panelRoot = ref<HTMLElement | null>(null);
const headerRoot = ref<HTMLElement | null>(null);
const contentRoot = ref<HTMLElement | null>(null);
const qualityRoot = ref<HTMLElement | null>(null);
const footerRoot = ref<HTMLElement | null>(null);
let lastReportedHeight = 0;
let resizeObserver: ResizeObserver | undefined;

// 初始快照只在挂载时读取一次，避免消息与 props 同时更新时互相覆盖。
const schema = ref<DynamicFormField[] | undefined>(
  props.initialSnapshot?.schema,
);
const values = ref<Record<string, unknown> | null>(
  props.initialSnapshot?.values ?? null,
);
const objectId = ref<string | number | null>(
  props.initialSnapshot?.objectId ?? null,
);
const qualityTarget = ref<QualityTarget | null>(
  props.initialSnapshot?.qualityTarget ?? null,
);
const qualityForm = ref<QualityFormData>({
  content: "",
  severity: "MUST_FIX",
});
const validationRequested = ref(false);
const qualitySaving = ref(false);
const currentItemName = ref("");
const theme = computed<DynamicFormTheme>(() =>
  themeStore.isDark ? "dark" : "light",
);
/** 质检操作只属于质检入口，标注模式不保留按钮和分隔线空间。 */
const isQualityMode = computed(() => route.query.mode === "quality");

// 接入模式在挂载时确定；受控入口不参与旧 2D 的消息与质检收集生命周期。
const legacyMessaging: ScenarioLayoutMessageProps = props.controlledView
  ? {}
  : props;

/** 标签面板决定当前对象与字段；空对象快照清空表单，避免沿用上一个对象。 */
const unregister = legacyMessaging.registerMessageHandler?.((message) => {
  if (message.source !== "label" || message.type !== "PROPERTY_OBJECT_SYNC")
    return;
  const payload = message.payload as
    | {
        objectId: string | number | null;
        schema?: DynamicFormField[];
        values?: Record<string, unknown> | null;
        qualityTarget?: QualityTarget | null;
      }
    | undefined;
  if (!payload) return;
  objectId.value = payload.objectId;
  schema.value = payload.schema;
  values.value = payload.objectId === null ? null : (payload.values ?? {});
  qualityTarget.value =
    payload.objectId === null ? null : (payload.qualityTarget ?? null);
});

/** 当前对象变化时清空旧批注，避免把草稿保存到新的对象目标。 */
watch(objectId, () => {
  qualityForm.value = { content: "", severity: "MUST_FIX" };
  validationRequested.value = false;
});

/** 将可用的路由 ID 收窄为接口需要的正整数；非法值保持缺省。 */
function toPositiveInteger(value: unknown): number | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  const parsed = Number(raw);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : undefined;
}

/** 路由参数统一收窄为非空字符串，供任务和样本上下文查询使用。 */
function getRouteId(value: unknown): string {
  const raw = Array.isArray(value) ? value[0] : value;
  return typeof raw === "string" ? raw.trim() : "";
}

/** 从任务样本列表解析后端实际必填的样本名称，并在当前 iframe 内缓存。 */
async function resolveItemName(taskId: string, itemId: number) {
  if (currentItemName.value) return currentItemName.value;
  const task = await scenarioIframeApi.getTaskInfo(taskId);
  const sample = task.samples.find((item) => item.itemId === itemId);
  const itemName = sample?.itemName?.trim();
  if (!itemName) throw new Error(t("scenarioQuality.sampleUnavailable"));
  currentItemName.value = itemName;
  return itemName;
}

/** 将受控表单和目标转换为 1.8 质检问题接口参数。 */
function buildQualityIssueInput(
  itemId: number,
  itemName: string,
): ScenarioIframeQualityIssueInput | null {
  const target = qualityTarget.value;
  if (!target) return null;
  const input: ScenarioIframeQualityIssueInput = {
    itemId,
    itemName,
    issueLevel: qualityForm.value.severity,
    description: qualityForm.value.content.trim(),
  };
  if (target.scope === "OBJECT") {
    input.trackId = String(target.objectId);
    input.annotationObjectName = target.objectName;
    const annotationObjectId = target.annotationIds
      .map(toPositiveInteger)
      .find((id) => id !== undefined);
    if (annotationObjectId !== undefined) {
      input.annotationObjectId = annotationObjectId;
    }
  }
  return input;
}

/** 属性面板继续参与 quality-submit 收集，并返回接口可直接使用的单条问题。 */
const unregisterCollector = legacyMessaging.registerCollector?.(
  "quality-submit",
  async () => {
    validationRequested.value = true;
    if (!qualityTarget.value) {
      return {
        status: false,
        message: t("scenarioQuality.targetUnavailable"),
        data: undefined,
      };
    }
    const errorKey = validateQualityForm(qualityForm.value);
    if (errorKey) {
      return {
        status: false,
        message: t(errorKey, { max: QUALITY_COMMENT_MAX_LENGTH }),
        data: undefined,
      };
    }
    const taskId = getRouteId(route.params.taskId);
    const itemId = toPositiveInteger(route.params.itemId);
    if (!taskId || itemId === undefined) {
      return {
        status: false,
        message: t("scenarioQuality.sampleUnavailable"),
        data: undefined,
      };
    }
    try {
      const itemName = await resolveItemName(taskId, itemId);
      return {
        status: true,
        message: "",
        data: buildQualityIssueInput(itemId, itemName),
      };
    } catch (error) {
      return {
        status: false,
        message:
          error instanceof Error
            ? error.message
            : t("scenarioQuality.sampleUnavailable"),
        data: undefined,
      };
    }
  },
);

/** 只回传发生变化的字段，由标签面板按对象 ID 合并。 */
function handlePropertyChange(changes: Record<string, unknown>) {
  if (objectId.value === null) return;
  // 先更新本地展示，避免等待跨 iframe 往返造成输入回跳。
  values.value = { ...values.value, ...changes };
  emit("property-change", { objectId: objectId.value, values: changes });
}

/** 计算标题、完整表单内容和底部操作的真实高度，避免 iframe 空白区域覆盖画布。 */
function reportPropertyHeight() {
  const panel = panelRoot.value;
  const header = headerRoot.value;
  const content = contentRoot.value;
  if (!panel || !header || !content) return;
  const form = content.firstElementChild as HTMLElement | null;
  // 表单自身可能在已缩短的 iframe 内滚动，必须读取其完整 scrollHeight 才能再次扩高。
  const contentHeight = Math.max(content.scrollHeight, form?.scrollHeight ?? 0);
  const height = Math.ceil(
    header.offsetHeight +
      contentHeight +
      (qualityRoot.value?.offsetHeight ?? 0),
  );
  if (height <= 0 || height === lastReportedHeight) return;
  lastReportedHeight = height;
  emit("property-resize", { height });
}

/** Vue 完成表单或模式更新后再读取布局尺寸，保证上报的是最新内容。 */
function schedulePropertyResize() {
  void nextTick(reportPropertyHeight);
}

watch([schema, values, isQualityMode], schedulePropertyResize, { deep: true });

onMounted(() => {
  // 受控布局的生命周期由宿主入口管理，不能重复发就绪、测量或注册旧消息。
  if (props.controlledView) return;
  emit("property-ready", {});
  schedulePropertyResize();
  // 宽度、字体或表单控件自身尺寸变化时重新计算内容高度。
  if (typeof ResizeObserver !== "undefined") {
    resizeObserver = new ResizeObserver(reportPropertyHeight);
    if (panelRoot.value) resizeObserver.observe(panelRoot.value);
    if (contentRoot.value) resizeObserver.observe(contentRoot.value);
    if (qualityRoot.value) resizeObserver.observe(qualityRoot.value);
    if (footerRoot.value) resizeObserver.observe(footerRoot.value);
  }
});
onBeforeUnmount(() => {
  resizeObserver?.disconnect();
  unregister?.();
  unregisterCollector?.();
});

/** 请求宿主关闭对象属性 iframe；先通知标签面板清空对象选择。 */
function handleClose() {
  emit("property-clear");
  emit("close");
}

/** 校验通过后直接保存质检问题；失败保留草稿供用户重试。 */
async function handleQualitySave() {
  validationRequested.value = true;
  if (
    qualitySaving.value ||
    !qualityTarget.value ||
    validateQualityForm(qualityForm.value)
  )
    return;
  const taskId = getRouteId(route.params.taskId);
  const itemId = toPositiveInteger(route.params.itemId);
  if (!taskId || itemId === undefined) {
    antMessage.error(t("scenarioQuality.sampleUnavailable"));
    return;
  }
  qualitySaving.value = true;
  try {
    const itemName = await resolveItemName(taskId, itemId);
    const input = buildQualityIssueInput(itemId, itemName);
    if (!input) throw new Error(t("scenarioQuality.targetUnavailable"));
    await scenarioIframeApi.saveQualityIssue(taskId, input);
    qualityForm.value = { content: "", severity: "MUST_FIX" };
    validationRequested.value = false;
    antMessage.success(t("scenarioQuality.saveSuccess"));
  } catch (error) {
    antMessage.error(
      error instanceof Error ? error.message : t("scenarioQuality.saveFailed"),
    );
  } finally {
    qualitySaving.value = false;
  }
}
</script>

<style scoped lang="less">
.scenario-property-panel {
  display: flex;
  width: 100%;
  height: 100%;
  max-height: 100%;
  min-width: 0;
  min-height: 0;
  flex-direction: column;
  overflow: hidden;
  color: var(--dm-text);
  background: var(--dm-bg-container);
  border-radius: 12px;
  box-shadow: 0 4px 16px rgb(0 0 0 / 6%);
}

.spp-header {
  display: flex;
  flex: 0 0 72px;
  align-items: center;
  justify-content: space-between;
  padding: 0 24px;
  border-bottom: 1px solid var(--dm-border-2);
}

.spp-title {
  margin: 0;
  color: var(--dm-text);
}

.spp-icon-button {
  display: inline-flex;
  width: 32px;
  height: 32px;
  align-items: center;
  justify-content: center;
  padding: 0;
  color: var(--dm-text-2);
  font-size: 0.2rem;
  line-height: 1;
}

.spp-content {
  /* 属性较少时不拉伸占满剩余高度，让批注和保存紧跟表单。 */
  flex: 0 1 auto;
  min-height: 0;
  overflow: auto;
  scrollbar-width: none;
}

/* 滚动由属性容器统一承担，表单本身按真实内容高度参与面板上报。 */
.spp-content :deep(.scenario-property-form) {
  height: auto;
  overflow: visible;
}

.spp-quality {
  display: flex;
  flex: 0 0 auto;
  flex-direction: column;
  max-height: 360px;
  overflow: auto;
  border-top: 1px solid var(--dm-border-2);
  scrollbar-width: none;
}

.spp-quality::-webkit-scrollbar {
  display: none;
}

.spp-quality :deep(.scenario-qc-form--compact) {
  height: auto !important;
  min-height: 0 !important;
}

.spp-content::-webkit-scrollbar {
  display: none;
}

/* 属性面板固定三列选项，单选和多选按同一列线对齐。 */
.spp-content :deep(.ant-radio-group),
.spp-content :deep(.ant-checkbox-group) {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0;
}

.spp-content :deep(.ant-radio-wrapper),
.spp-content :deep(.ant-checkbox-wrapper) {
  min-width: 0;
  margin-inline: 0 !important;
}

/* UI 稿中保存按钮与批注区同属底部区块，不再额外绘制分隔线。 */
.spp-footer {
  flex: 0 0 auto;
}
</style>
