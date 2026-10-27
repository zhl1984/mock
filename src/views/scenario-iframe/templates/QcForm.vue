<template>
  <section class="scenario-qc-form" :class="rootClasses">
    <a-empty
      v-if="!target"
      :description="t('scenarioQuality.targetUnavailable')"
    />
    <!-- 属性面板内联区按 UI 稿只保留批注录入，目标与说明由面板上下文承担。 -->
    <template v-else-if="compact">
      <h2 class="sqf-title font-md font-bold">
        {{ t("scenarioQuality.objectAnnotation") }}
      </h2>
      <div class="sqf-field flex-column gap-8">
        <label class="sqf-label font-base" for="scenario-qc-content">
          {{ t("scenarioQuality.contentLabel") }}
        </label>
        <a-textarea
          id="scenario-qc-content"
          :value="form.content"
          :auto-size="compactContentAutoSize"
          :maxlength="maxLength"
          :disabled="viewOnly"
          :status="inputStatus"
          :aria-label="t('scenarioQuality.contentLabel')"
          :placeholder="t('scenarioQuality.contentPlaceholder')"
          @update:value="handleContentChange"
        />
      </div>
      <div class="sqf-field flex-column gap-8">
        <span class="sqf-label font-base">
          {{ t("scenarioQuality.typeLabel") }}
        </span>
        <a-radio-group
          :value="form.severity"
          :disabled="viewOnly"
          class="sqf-severity"
          :aria-label="t('scenarioQuality.typeLabel')"
          @update:value="handleSeverityChange"
        >
          <a-radio value="MUST_FIX">{{ t("scenarioQuality.mustFix") }}</a-radio>
          <a-radio value="SUGGESTION">{{
            t("scenarioQuality.suggestion")
          }}</a-radio>
        </a-radio-group>
      </div>
      <a-alert
        v-if="errorMessage"
        type="error"
        show-icon
        :message="errorMessage"
      />
    </template>
    <template v-else>
      <header class="flex-between flex-wrap gap-8">
        <div class="sqf-heading font-md font-bold">
          {{ t("scenarioQuality.title") }}
        </div>
        <a-tag :color="severityColor">{{ severityLabel }}</a-tag>
      </header>
      <div class="sqf-hint font-sm">
        {{ t("scenarioQuality.hint", { max: maxLength }) }}
      </div>
      <div class="sqf-target font-base">
        {{ targetLabel }}：{{ targetDisplay }}
      </div>
      <a-textarea
        :value="form.content"
        :auto-size="{ minRows: 6, maxRows: 10 }"
        :maxlength="maxLength"
        :disabled="viewOnly"
        :status="inputStatus"
        :aria-label="t('scenarioQuality.title')"
        :placeholder="placeholder"
        @update:value="handleContentChange"
      />
      <div class="flex-between flex-wrap gap-8">
        <a-radio-group
          :value="form.severity"
          :disabled="viewOnly"
          :aria-label="t('scenarioQuality.severity')"
          option-type="button"
          button-style="solid"
          @update:value="handleSeverityChange"
        >
          <a-radio-button value="MUST_FIX">{{
            t("scenarioQuality.mustFix")
          }}</a-radio-button>
          <a-radio-button value="SUGGESTION">{{
            t("scenarioQuality.suggestion")
          }}</a-radio-button>
        </a-radio-group>
        <span class="sqf-counter font-xs"
          >{{ trimmedLength }}/{{ maxLength }}</span
        >
      </div>
      <a-alert
        v-if="errorMessage"
        type="error"
        show-icon
        :message="errorMessage"
      />
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import {
  QUALITY_COMMENT_MAX_LENGTH,
  trimQualityCommentContent,
} from "@/quality-comment/validation";
import {
  getQualityTargetDisplay,
  validateQualityForm,
  type QualityFormData,
  type QualityTarget,
} from "./qualityComment";

const props = withDefaults(
  defineProps<{
    form?: QualityFormData;
    target?: QualityTarget | null;
    viewOnly?: boolean;
    validationRequested?: boolean;
    /** 属性面板内联区使用紧凑样式，独立质检弹窗保持完整表单。 */
    compact?: boolean;
  }>(),
  {
    form: () => ({ content: "", severity: "MUST_FIX" }),
    target: null,
    viewOnly: false,
    validationRequested: false,
    compact: false,
  },
);
const emit = defineEmits<{
  (event: "update:form", value: QualityFormData): void;
}>();
const { t } = useI18n();
const maxLength = QUALITY_COMMENT_MAX_LENGTH;
/** 紧凑模式按 UI 稿使用三行输入框，避免挤压属性表单的可视区域。 */
const compactContentAutoSize = { minRows: 3, maxRows: 6 };
/** 两种模式共用表单模型与校验，仅外层间距和展示内容由模式决定。 */
const rootClasses = computed(() =>
  props.compact
    ? "scenario-qc-form--compact flex-column gap-16 pd-t-24 pd-x-24 pd-b-16"
    : "scenario-qc-form--full flex-column gap-16 pd-24",
);

/** 同一正文规范用于计数、校验和布局提交，空白不计入有效字符。 */
const trimmedLength = computed(
  () => trimQualityCommentContent(props.form.content).length,
);
/** 提交校验由布局发起；只读历史不展示编辑错误。 */
const errorMessage = computed(() => {
  if (props.viewOnly || !props.validationRequested) return "";
  const key = validateQualityForm(props.form);
  return key ? t(key, { max: maxLength }) : "";
});
/** 错误状态只影响正文展示，不清空用户输入。 */
const inputStatus = computed(() => (errorMessage.value ? "error" : undefined));
/** 性质展示与选择使用同一受控模型，未知性质明确提示而不默认转换。 */
const severityLabel = computed(() =>
  t(
    props.form.severity === "MUST_FIX"
      ? "scenarioQuality.mustFix"
      : props.form.severity === "SUGGESTION"
        ? "scenarioQuality.suggestion"
        : "scenarioQuality.validation.severity",
  ),
);
/** 沿用旧质检的红色/金色性质标识。 */
const severityColor = computed(() =>
  props.form.severity === "MUST_FIX" ? "red" : "gold",
);
/** 目标来自打开弹窗时的快照，不跟随外部当前对象选择。 */
const targetDisplay = computed(() =>
  props.target ? getQualityTargetDisplay(props.target) : "",
);
/** 区分样本级和对象级，避免把对象 ID 当成标注 ID。 */
const targetLabel = computed(() =>
  t(
    props.target?.scope === "OBJECT"
      ? "scenarioQuality.objectTarget"
      : "scenarioQuality.sampleTarget",
  ),
);
/** 按目标范围提示意见内容，查看时仍使用同一表单结构。 */
const placeholder = computed(() =>
  t(
    props.target?.scope === "OBJECT"
      ? "scenarioQuality.objectPlaceholder"
      : "scenarioQuality.samplePlaceholder",
  ),
);

/** 发出完整新模型，不原地修改父级持有的草稿。 */
function handleContentChange(content: string) {
  if (props.viewOnly || !props.target) return;
  emit("update:form", { ...props.form, content });
}

/** 仅接受两种正式性质，并在只读时阻止编辑事件。 */
function handleSeverityChange(severity: string) {
  if (props.viewOnly || !props.target) return;
  if (severity !== "MUST_FIX" && severity !== "SUGGESTION") return;
  emit("update:form", { ...props.form, severity });
}
</script>

<style scoped>
.scenario-qc-form {
  width: 100%;
  box-sizing: border-box;
  color: var(--dm-text);
  background: var(--dm-bg-container);
}

/* 独立表单仍填满容器；属性面板的紧凑变体则按真实内容收缩。 */
.scenario-qc-form--full {
  min-height: 100%;
}

.sqf-hint,
.sqf-counter {
  color: var(--dm-text-3);
}

.sqf-target {
  overflow-wrap: anywhere;
}

/* 紧凑内联区：标题、字段标签和选项对齐 UI 稿，正文与类型保持两行信息层级。 */
.sqf-title {
  margin: 0;
  color: var(--dm-text);
}

.sqf-label {
  color: var(--dm-text);
  line-height: 22px;
}

.sqf-severity {
  display: flex;
  gap: 40px;
}

.sqf-severity :deep(.ant-radio-wrapper) {
  margin-inline-end: 0;
}
</style>
