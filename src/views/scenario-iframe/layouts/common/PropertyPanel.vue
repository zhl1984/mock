<template>
  <slot v-if="controlledView" name="layout" :form="PropertyFields">
    <PropertyFields />
  </slot>
  <section
    v-else
    class="scenario-property-panel"
    :class="{ 'scenario-property-panel--identity': showObjectIdentity }"
  >
    <header class="spp-header flex-between">
      <h1 class="spp-title font-md font-bold">
        {{ $t("scenarioIframeLayout.objectProperty") }}
      </h1>
      <a-button
        type="text"
        class="spp-icon-button font-lg"
        :title="$t('scenarioIframeLayout.close')"
        :aria-label="$t('scenarioIframeLayout.close')"
        @click="handleClose"
      >
        <CloseCircleOutlined />
      </a-button>
    </header>

    <div class="spp-content">
      <a-form
        v-if="visibleIdentity"
        layout="vertical"
        class="spp-identity pd-t-16 pd-x-16"
      >
        <a-form-item :label="$t('scenarioPropertyForm.label')">
          <a-select
            :value="visibleIdentity.labelId"
            :options="labelOptions"
            :disabled="identityDisabled"
            @change="handleIdentityLabelChange"
          />
        </a-form-item>
        <a-form-item :label="$t('scenarioPropertyForm.objectName')">
          <a-input
            :value="objectNameDraft"
            :disabled="identityDisabled"
            @change="handleObjectNameChange"
            @focus="handleObjectNameFocus"
            @blur="handleObjectNameBlur"
          />
        </a-form-item>
      </a-form>
      <ScenarioPropertyForm
        :schema="schema"
        :values="values"
        :disabled="propertyDisabled"
        :theme="theme"
        @change="handlePropertyChange"
      />
    </div>

    <section v-if="canCreateComment" class="spp-quality">
      <ScenarioQcForm
        v-model:form="qualityForm"
        :target="qualityTarget"
        :validation-requested="validationRequested"
        compact
      />
      <footer class="spp-footer flex-column pd-y-12 pd-x-16">
        <a-button
          type="primary"
          class="spp-save-button"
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
import { computed, h, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { CloseCircleOutlined } from "@ant-design/icons-vue";
import { message as antMessage } from "ant-design-vue";
import { useI18n } from "vue-i18n";
import { getPanelPermissions } from "./permissions";
import { useRoute } from "vue-router";
import { useSampleCommentPermission } from "./composables/useSampleCommentPermission";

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
import { findCurrentQualityIssue } from "../../templates/qualityReview";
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
    /** 2D 显式展示固定身份字段，其他工作台继续使用原属性布局。 */
    showObjectIdentity?: boolean;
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
  /** 身份编辑由宿主确认并进入原有撤销与保存链路。 */
  (
    event: "annotation-identity-change",
    payload: { objectId: string | number; labelId: number; objectName: string },
  ): void;
  /** 表单挂载后请求标签面板补发当前对象快照。 */
  (event: "property-ready", payload: object): void;
  /** 健康场景对象批注保存后，由宿主刷新正在审核和历史。 */
  (event: "quality-saved", payload: object): void;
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
    disabled: view.disabled || !permissions.value.annotation,
    onChange: (changes: Record<string, unknown>) => {
      if (
        view !== props.controlledView ||
        view.disabled ||
        !permissions.value.annotation
      )
        return;
      emit("change", changes);
    },
  });
}
const themeStore = useThemeStore();
const route = useRoute();
const permissions = computed(() => getPanelPermissions(route));
const { t } = useI18n();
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
const identity = ref<ScenarioPropertySnapshot["identity"]>(
  props.initialSnapshot?.identity ?? null,
);
// 名称草稿与宿主确认值分离，避免逐字修改画布、对象列表及撤销记录。
const objectNameDraft = ref(identity.value?.objectName ?? "");
const objectNameEditing = ref(false);
const labelOptions = ref<NonNullable<ScenarioPropertySnapshot["labelOptions"]>>(
  props.initialSnapshot?.labelOptions ?? [],
);
const identityDisabled = computed(() => !permissions.value.annotation);
// 全局标签及空选择不展示普通对象身份；身份不进入动态表单的字段值。
const visibleIdentity = computed(() =>
  props.showObjectIdentity && objectId.value !== null ? identity.value : null,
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
const currentIssueId = ref<number | null>(null);
let refillSerial = 0;
const usesQualityReview = computed(() => permissions.value.quality);
const currentItemName = ref("");
const theme = computed<DynamicFormTheme>(() =>
  themeStore.isDark ? "dark" : "light",
);
/** 质检操作只属于质检入口，标注模式不保留按钮和分隔线空间。 */
const { canComment } = useSampleCommentPermission(
  route,
  props.registerMessageHandler,
);
const canCreateComment = computed(
  () => permissions.value.review && canComment.value,
);
/** 质检和查看只能读取属性；批注表单保留独立的编辑权限。 */
const propertyDisabled = computed(() => !permissions.value.annotation);

// 接入模式在挂载时确定；受控入口不参与旧 2D 的消息与质检收集生命周期。
const legacyMessaging: ScenarioLayoutMessageProps = props.controlledView
  ? {}
  : props;

/** 标签面板决定当前对象与字段；空对象快照清空表单，避免沿用上一个对象。 */
const unregister = legacyMessaging.registerMessageHandler?.((message) => {
  if (message.type === "QUALITY_ISSUE_REMOVED") {
    const issueId = Number(
      (message.payload as { issueId?: unknown } | undefined)?.issueId,
    );
    // 删掉的正是当前回填时，清空表单，避免下次保存把已删除问题又写回去。
    if (issueId === currentIssueId.value) {
      currentIssueId.value = null;
      qualityForm.value = { content: "", severity: "MUST_FIX" };
      validationRequested.value = false;
    }
    return;
  }
  if (message.source !== "label" || message.type !== "PROPERTY_OBJECT_SYNC")
    return;
  const payload = message.payload as
    | {
        objectId: string | number | null;
        schema?: DynamicFormField[];
        values?: Record<string, unknown> | null;
        qualityTarget?: QualityTarget | null;
        identity?: ScenarioPropertySnapshot["identity"];
        labelOptions?: ScenarioPropertySnapshot["labelOptions"];
      }
    | undefined;
  if (!payload) return;
  // 同一身份的后台回填保留输入；切对象或标签时旧草稿不能跨上下文提交。
  const preserveNameDraft =
    objectNameEditing.value &&
    payload.objectId === objectId.value &&
    payload.identity?.labelId === identity.value?.labelId;
  objectId.value = payload.objectId;
  // 每次快照都替换，兼容旧消息缺少 identity 时也不会残留上一个对象信息。
  identity.value =
    payload.objectId === null ? null : (payload.identity ?? null);
  if (!preserveNameDraft) {
    objectNameDraft.value = identity.value?.objectName ?? "";
    objectNameEditing.value = false;
  }
  labelOptions.value = payload.labelOptions ?? [];
  schema.value = payload.schema;
  values.value = payload.objectId === null ? null : (payload.values ?? {});
  qualityTarget.value =
    payload.objectId === null ? null : (payload.qualityTarget ?? null);
});

/** 只在对象切换时清空旧批注。同一对象的属性同步不能清掉用户正在输入的草稿。 */
watch(
  () =>
    qualityTarget.value?.scope === "OBJECT"
      ? String(qualityTarget.value.objectId)
      : "",
  () => {
    qualityForm.value = { content: "", severity: "MUST_FIX" };
    validationRequested.value = false;
    currentIssueId.value = null;
    const target = qualityTarget.value;
    if (!usesQualityReview.value || target?.scope !== "OBJECT") return;
    const serial = ++refillSerial;
    void refillQualityIssue(target, serial);
  },
);

/** 同一对象已有正在审核的问题时回填，并记住问题 ID 供再次保存走编辑。 */
async function refillQualityIssue(target: QualityTarget, serial: number) {
  const taskId = getRouteId(route.params.taskId);
  const itemId = toPositiveInteger(route.params.itemId);
  if (!taskId || itemId === undefined || target.scope !== "OBJECT") return;
  try {
    const result = await scenarioIframeApi.getQualityRecords(taskId, {
      itemId,
    });
    if (serial !== refillSerial || !result.current?.editable) return;
    const matched = findCurrentQualityIssue(result.current.issues, {
      scope: "OBJECT",
      objectId: target.objectId,
      annotationIds: target.annotationIds,
      // 2D 画布 ID 与批注接口使用的框主键不同。
      annotationObjectId:
        route.params.scenarioType === "2d"
          ? toPositiveInteger(target.annotationObjectId)
          : undefined,
    });
    if (!matched || serial !== refillSerial) return;
    currentIssueId.value = matched.id;
    qualityForm.value = {
      content: matched.description,
      severity: matched.issueLevel,
    };
  } catch {
    // 回填失败时保留空白草稿，用户仍可新增。查询错误不在属性区再弹一层。
  }
}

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

/** 将受控表单和目标转换为质检问题参数，2D 对象必须关联已保存标注。 */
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
    input.annotationObjectName = target.objectName;
    if (route.params.scenarioType === "2d") {
      const annotationObjectId = toPositiveInteger(target.annotationObjectId);
      if (annotationObjectId === undefined) {
        throw new Error(t("scenarioQuality.annotationNotSaved"));
      }
      input.annotationObjectId = annotationObjectId;
      return input;
    }
    // 其他工作台继续沿用轨迹与框 ID 的关联规则。
    input.trackId = String(target.objectId);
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
    if (!canCreateComment.value)
      return { status: true, message: "", data: undefined };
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

/** 仅在属性可编辑时回传变化字段，由标签面板按对象 ID 合并。 */
function handlePropertyChange(changes: Record<string, unknown>) {
  // 事件层同步拦截只读输入，防止切换模式前的迟到回调修改对象属性。
  if (propertyDisabled.value || objectId.value === null) return;
  // 先更新本地展示，避免等待跨 iframe 往返造成输入回跳。
  values.value = { ...values.value, ...changes };
  emit("property-change", { objectId: objectId.value, values: changes });
}

/** 标签切换只更新当前对象；全部配置标签均可选择，工具绑定仅限制后续绘制。 */
function handleIdentityLabelChange(value: unknown) {
  const option = labelOptions.value.find((item) => item.value === value);
  if (!option || !identity.value) return;
  sendIdentityChange(option.value, identity.value.objectName);
}

/** 名称输入只维护原始草稿，允许空值及中间态，等待失焦再同步宿主。 */
function handleObjectNameChange(event: Event) {
  const input = event.target;
  if (
    !(input instanceof HTMLInputElement) ||
    identityDisabled.value ||
    !identity.value
  )
    return;
  objectNameDraft.value = input.value;
}

/** 获得焦点后保留当前输入，防止同一对象的宿主确认快照覆盖草稿。 */
function handleObjectNameFocus() {
  if (identityDisabled.value || !identity.value) return;
  objectNameEditing.value = true;
}

/** 失焦时统一裁剪并提交，切换上下文或未修改名称不会产生额外身份变更。 */
function handleObjectNameBlur() {
  if (!objectNameEditing.value) return;
  objectNameEditing.value = false;
  if (identityDisabled.value || !identity.value) return;
  const name = objectNameDraft.value.trim();
  objectNameDraft.value = name;
  sendIdentityChange(identity.value.labelId, name);
}

/** 固定字段与属性值分开提交，宿主随后以完整画布快照确认结果。 */
function sendIdentityChange(labelId: number, objectName: string) {
  if (identityDisabled.value || objectId.value === null || !identity.value)
    return;
  if (
    identity.value.labelId === labelId &&
    identity.value.objectName === objectName
  )
    return;
  // 连续改名、切标签时保留刚提交的本地值，避免等待跨 iframe 确认时互相覆盖。
  const option = labelOptions.value.find((item) => item.value === labelId);
  identity.value = {
    labelId,
    labelName: option?.label ?? identity.value.labelName,
    objectName,
  };
  objectNameDraft.value = objectName;
  emit("annotation-identity-change", {
    objectId: objectId.value,
    labelId,
    objectName,
  });
}

onMounted(() => {
  // 受控布局的生命周期由宿主入口管理，不能重复发就绪、测量或注册旧消息。
  if (props.controlledView) return;
  emit("property-ready", {});
});
onBeforeUnmount(() => {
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
  if (!canCreateComment.value) return;
  validationRequested.value = true;
  if (qualitySaving.value) return;
  if (!qualityTarget.value) {
    antMessage.error(t("scenarioQuality.targetUnavailable"));
    return;
  }
  const errorKey = validateQualityForm(qualityForm.value);
  if (errorKey) {
    antMessage.error(t(errorKey, { max: QUALITY_COMMENT_MAX_LENGTH }));
    return;
  }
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
    if (usesQualityReview.value && currentIssueId.value != null) {
      await scenarioIframeApi.updateQualityIssue(taskId, currentIssueId.value, {
        issueLevel: input.issueLevel,
        description: input.description,
      });
    } else if (usesQualityReview.value) {
      currentIssueId.value = await scenarioIframeApi.saveQualityIssue(
        taskId,
        input,
      );
    } else {
      await scenarioIframeApi.saveQualityIssue(taskId, input);
      qualityForm.value = { content: "", severity: "MUST_FIX" };
      validationRequested.value = false;
    }
    if (usesQualityReview.value) {
      emit("quality-saved", {});
      // 保存成功后通知宿主收起属性面板，失败时保留当前草稿。
      emit("close");
    }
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
  --spp-header-height: 55px;
  display: flex;
  box-sizing: border-box;
  width: 100%;
  height: 100%;
  max-height: 100%;
  min-width: 0;
  min-height: 0;
  flex-direction: column;
  overflow: hidden;
  color: var(--dm-text);
  background: var(--dm-bg-container);
  border: 1px solid var(--dm-border-2);
  border-radius: 8px;
  box-shadow: 0 4px 16px rgb(0 0 0 / 6%);
}

.spp-header {
  box-sizing: border-box;
  flex: 0 0 var(--spp-header-height);
  padding: 0 8px 0 24px;
  border-bottom: 1px solid var(--dm-border-2);
}

.scenario-property-panel--identity .spp-header {
  padding-left: 16px;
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
  line-height: 1;
}

.spp-content {
  /* 面板保持与标签栏等高，属性内容超出可用区域时仅在此处滚动。 */
  flex: 1 1 0;
  min-height: 0;
  overflow: auto;
  scrollbar-width: none;
}

/* 滚动由属性容器统一承担，表单本身按真实内容高度布局。 */
.spp-content :deep(.scenario-property-form) {
  height: auto;
  overflow: visible;
}

.scenario-property-panel--identity .spp-content :deep(.scenario-property-form) {
  /* 动态属性与身份字段使用相同的 16px 留白，避免控件左右错位。 */
  padding: 16px;
}

.scenario-property-panel--identity .spp-content :deep(.ant-form-item) {
  /* 身份及旧属性渲染器采用同一字段间距，避免混用组件库默认的 24px。 */
  margin-bottom: 16px;
}

.scenario-property-panel--identity
  .spp-content
  :deep(.ant-form-item:last-child) {
  /* 末项间距由下一区域的内边距承接，不叠加两份留白。 */
  margin-bottom: 0;
}

.scenario-property-panel--identity
  .spp-content
  :deep(.dynamic-form-panel .form-panel) {
  /* schema 渲染器使用 gap，与身份字段及旧属性渲染器保持一致。 */
  gap: 16px;
}

.spp-quality {
  display: flex;
  flex: 0 0 auto;
  flex-direction: column;
  /* 短视口优先保留面板标题与保存入口，批注正文在剩余高度内滚动。 */
  max-height: min(360px, calc(100% - var(--spp-header-height)));
  min-height: 0;
  overflow: hidden;
  border-top: 1px solid var(--dm-border-2);
  scrollbar-width: none;
}

.spp-quality::-webkit-scrollbar {
  display: none;
}

.spp-quality :deep(.scenario-qc-form--compact) {
  flex: 1 1 auto;
  height: auto !important;
  min-height: 0 !important;
  overflow: auto;
  scrollbar-width: none;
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

/* flex 工具类消除继承 html 基准字号产生的匿名行盒，保存区不留额外空白。 */
.spp-footer {
  flex: 0 0 auto;
  border-top: 1px solid var(--dm-border-2);
}

/* 328px 属性面板两侧各留 16px，对应设计稿 296 × 34px 的保存按钮。 */
.spp-save-button {
  height: 34px;
}
</style>
