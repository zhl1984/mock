<template>
  <section class="scenario-quality-panel" :class="{ 'sqp-compact': compact }">
    <main class="sqp-panel">
      <header v-if="!compact" class="sqp-header">
        <h1 class="sqp-title font-md font-bold">
          {{ $t("scenarioIframeLayout.qualityComment") }}
        </h1>
        <a-button
          type="text"
          class="sqp-icon-button"
          :title="$t('scenarioIframeLayout.close')"
          :aria-label="$t('scenarioIframeLayout.close')"
          @click="handleClose"
        >
          <CloseOutlined />
        </a-button>
      </header>

      <div class="sqp-content">
        <ScenarioQcForm
          v-model:form="form"
          :target="target"
          :view-only="viewOnly || saving"
          :validation-requested="validationRequested"
        />
        <a-alert v-if="saveError" type="error" show-icon :message="saveError" />
      </div>
      <!-- 业务布局决定操作区结构；校验、防重和保存仍由公共 Panel 执行。 -->
      <slot
        v-if="controlled && !record"
        name="actions"
        :save="handleSave"
        :saving="saving"
        :can-save="canSave"
      />
    </main>

    <aside v-if="!compact" class="sqp-rail">
      <a-button
        type="text"
        class="sqp-rail-button"
        :title="$t('scenarioIframeLayout.annotationObjects')"
        :aria-label="$t('scenarioIframeLayout.annotationObjects')"
        @click="handleLabelOpen"
      >
        <ScenarioRailIcon type="objects" />
      </a-button>
      <a-button
        type="text"
        class="sqp-rail-button sqp-rail-button--active"
        :title="$t('scenarioIframeLayout.qualityComment')"
        :aria-label="$t('scenarioIframeLayout.qualityComment')"
      >
        <ScenarioRailIcon type="quality" />
      </a-button>
    </aside>
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { useI18n } from "vue-i18n";
import { CloseOutlined } from "@ant-design/icons-vue";

import { QUALITY_COMMENT_MAX_LENGTH } from "@/quality-comment/validation";

import { SCENARIO_TEMPLATE_COMPONENTS } from "../../templates";
import ScenarioRailIcon from "./ScenarioRailIcon.vue";
import {
  validateQualityForm,
  type QualityFormData,
} from "../../templates/qualityComment";
import type { ScenarioLayoutMessageProps } from "../../type";
import { readQualityTarget } from "./qualityContext";
import type {
  QualityDataSource,
  QualitySession,
  QualitySessionRecord,
} from "./qualitySession";

const props = defineProps<
  Partial<ScenarioLayoutMessageProps> & {
    /** 显式会话启用唯一直接保存路径；不传时保留原 collector。 */
    session?: QualitySession;
    dataSource?: QualityDataSource;
    /** 历史记录只读查看，不参与保存或收集。 */
    record?: QualitySessionRecord;
    compact?: boolean;
  }
>();

const emit = defineEmits<{
  (event: "close"): void;
  /** 切回标注对象面板，不销毁当前质检表单草稿。 */
  (event: "label-open"): void;
  (event: "saved", record: QualitySessionRecord): void;
}>();

const ScenarioQcForm = SCENARIO_TEMPLATE_COMPONENTS.qc;
const route = useRoute();
const { t } = useI18n();

/** 显式数据源/记录即隔离旧收集流程，未就绪不能回落成旧样本评论。 */
const controlled = computed(() =>
  Boolean(props.session || props.dataSource || props.record),
);
/** 查看模式和权限独立于属性面板只读；保存中禁止改变已提交正文。 */
const viewOnly = computed(
  () =>
    Boolean(props.record) ||
    route.query.mode === "view" ||
    (controlled.value && !props.session?.canCreate),
);
const frozenSession = ref<QualitySession>();
/** 未指定目标时以当前样本 ID 生成样本级目标；非法对象目标保持为空。 */
const itemId = computed(() =>
  typeof route.params.itemId === "string" ? route.params.itemId : "",
);
const target = computed(
  () =>
    props.record?.target ??
    (controlled.value
      ? (frozenSession.value?.target ?? null)
      : readQualityTarget(route.query.qualityTarget, itemId.value)),
);

const form = ref<QualityFormData>({ content: "", severity: "MUST_FIX" });
const validationRequested = ref(false);
const saving = ref(false);
const savedSuccessfully = ref(false);
const saveError = ref("");
let operation = 0;
/** 缺少当前目标或权限撤销时禁止保存，草稿仍留在原会话。 */
const canSave = computed(() =>
  Boolean(
    props.dataSource &&
      props.session?.target &&
      target.value &&
      !viewOnly.value &&
      !saving.value &&
      !savedSuccessfully.value,
  ),
);

// 受控会话仅在身份/详情变化时重置；权限回声和主题切换不能清空草稿。
watch(
  [
    () => props.session?.sessionId,
    () => props.record?.qcId,
    () =>
      controlled.value
        ? ""
        : `${route.query.mode}:${route.query.qualityTarget}:${itemId.value}`,
  ],
  () => {
    operation += 1;
    frozenSession.value = props.session
      ? (JSON.parse(JSON.stringify(props.session)) as QualitySession)
      : undefined;
    form.value = props.record
      ? { content: props.record.content, severity: props.record.severity }
      : { content: "", severity: "MUST_FIX" };
    validationRequested.value = false;
    saving.value = false;
    savedSuccessfully.value = false;
    saveError.value = "";
  },
  { immediate: true },
);

// 仅查看模式跳过收集；其余场景均通过外壳收集质检内容。
watch(
  [viewOnly, controlled, () => props.registerCollector],
  ([readonly, directSave, registerCollector], _previous, onCleanup) => {
    if (readonly || directSave || !registerCollector) return;
    const unregister = registerCollector("quality-submit", () => {
      validationRequested.value = true;
      // 缺少目标时不得降级成样本评论。
      if (!target.value) {
        return {
          status: false,
          message: t("scenarioQuality.targetUnavailable"),
          data: undefined,
        };
      }
      const errorKey = validateQualityForm(form.value);
      if (errorKey) {
        return {
          status: false,
          message: t(errorKey, { max: QUALITY_COMMENT_MAX_LENGTH }),
          data: undefined,
        };
      }
      return {
        status: true,
        message: "",
        data: {
          content: form.value.content.trim(),
          severity: form.value.severity,
          target: target.value,
        },
      };
    });
    onCleanup(unregister);
  },
  { immediate: true },
);

/** 校验后只调用一次数据源；会话切换或销毁后丢弃旧结果，不覆盖新草稿。 */
async function handleSave() {
  if (!canSave.value || !props.dataSource || !frozenSession.value) return;
  validationRequested.value = true;
  const errorKey = validateQualityForm(form.value);
  if (errorKey) return;
  const current = ++operation;
  saving.value = true;
  saveError.value = "";
  try {
    // 目标身份固定在打开时，权限却必须读取当前值，支持同会话撤销后恢复权限。
    const result = await props.dataSource.save(
      { ...frozenSession.value, canCreate: props.session?.canCreate === true },
      {
        content: form.value.content.trim(),
        severity: form.value.severity,
      },
    );
    // 数据源成功与仍有效的窗口同时成立，才通知宿主关闭和刷新。
    if (current === operation && !viewOnly.value && props.session?.target) {
      // 宿主关闭消息可能尚未处理；本会话成功后不能再次提交同一份意见。
      savedSuccessfully.value = true;
      emit("saved", result);
    }
  } catch (error) {
    if (current === operation)
      saveError.value =
        error instanceof Error
          ? error.message
          : t("scenarioQuality.saveFailed");
  } finally {
    if (current === operation) saving.value = false;
  }
}

// 组件卸载后异步保存不能再通知已销毁宿主。
onBeforeUnmount(() => {
  operation += 1;
});

/** 请求宿主关闭当前质检 iframe。 */
function handleClose() {
  emit("close");
}

/** 切回标注对象面板；该入口不是全屏操作。 */
function handleLabelOpen() {
  emit("label-open");
}
</script>

<style scoped lang="less">
.scenario-quality-panel {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 48px;
  width: 100%;
  height: 100%;
  min-width: 358px;
  overflow: hidden;
  color: var(--dm-text);
  background: var(--dm-bg-layout);
  border-radius: 12px;
  box-shadow: 0 4px 16px rgb(0 0 0 / 6%);
}

.sqp-panel {
  display: flex;
  min-width: 0;
  min-height: 0;
  flex-direction: column;
  overflow: hidden;
  background: var(--dm-bg-container);
  border-right: 1px solid var(--dm-border-2);
}

.sqp-header {
  display: flex;
  flex: 0 0 72px;
  align-items: center;
  justify-content: space-between;
  padding: 0 16px;
  border-bottom: 1px solid var(--dm-border-2);
}

.sqp-title {
  margin: 0;
  color: var(--dm-text);
}

.sqp-icon-button,
.sqp-rail-button {
  color: var(--dm-text-2);
}

.sqp-icon-button {
  display: inline-flex;
  width: 32px;
  height: 32px;
  align-items: center;
  justify-content: center;
  padding: 0;
  font-size: 0.2rem;
  line-height: 1;
}

.sqp-content {
  flex: 1;
  min-height: 0;
  overflow: auto;
}

.sqp-rail {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  padding-top: 20px;
  background: var(--dm-bg-layout);
}

.sqp-rail-button {
  width: 32px;
  height: 32px;
  flex: 0 0 32px;
  padding: 0;
  font-size: 0.22rem;
}

.sqp-rail-button svg {
  display: block;
  width: 22px;
  height: 22px;
}

.sqp-rail-button--active {
  color: var(--dm-primary);
}

.sqp-compact {
  display: flex;
  min-width: 0;
  border-radius: 0;
  box-shadow: none;
}

.sqp-compact .sqp-panel {
  flex: 1;
  border-right: 0;
}
</style>
