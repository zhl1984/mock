<template>
  <a-form
    layout="vertical"
    class="road-issue-form"
    :class="{ 'rif-inline': inline }"
    :hide-required-mark="true"
    @submit="save"
  >
    <div class="rif-body">
      <strong v-if="inline" class="rif-heading font-xl">{{
        t("scenarioQuality.objectAnnotation")
      }}</strong>
      <a-spin :spinning="loading">
        <a-form-item
          class="rif-field"
          :label="t('scenarioIframeLayout.sampleCommentContent')"
          :help="error || undefined"
          :validate-status="error ? 'error' : undefined"
        >
          <a-textarea
            v-model:value="content"
            :rows="1"
            :auto-size="{ minRows: 1, maxRows: 3 }"
            :maxlength="LIMIT"
            aria-required="true"
            :disabled="locked"
            :placeholder="t('scenarioIframeLayout.sampleCommentPlaceholder')"
          />
        </a-form-item>
        <a-form-item
          class="rif-field"
          :label="t('scenarioIframeLayout.sampleCommentType')"
        >
          <a-radio-group v-model:value="severity" :disabled="locked">
            <a-radio value="MUST_FIX" :disabled="locked">{{
              t("scenarioIframeLayout.mustFix")
            }}</a-radio>
            <a-radio value="SUGGESTION" :disabled="locked">{{
              t("scenarioIframeLayout.suggestion")
            }}</a-radio>
          </a-radio-group>
        </a-form-item>
      </a-spin>
    </div>
    <footer class="rif-actions">
      <a-button
        v-if="!inline"
        size="middle"
        :disabled="saving"
        @click="emit('close')"
        >{{ t("scenarioTemplates.cancel") }}</a-button
      >
      <a-button v-if="loadFailed" size="middle" @click="load">{{
        t("scenarioQuality.refreshHistory")
      }}</a-button>
      <a-button
        type="primary"
        size="middle"
        html-type="submit"
        :block="inline"
        :loading="saving"
        :disabled="locked || !content.trim()"
        >{{ t("scenarioIframeLayout.saveQualityComment") }}</a-button
      >
    </footer>
  </a-form>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from "vue";
import { useI18n } from "vue-i18n";
import { message } from "ant-design-vue";
import {
  scenarioIframeApi,
  type ScenarioIframeIssueLevel,
  type ScenarioIframeQualityCurrent,
} from "../../api";
import { trimQualityCommentContent } from "@/quality-comment/validation";
import type { QualitySession } from "../common/qualitySession";
import { canEditRoadIssue, findRoadIssue } from "./roadReview";

const LIMIT = 100;
const props = defineProps<{
  session: QualitySession;
  inline?: boolean;
  refreshKey: number;
  validate: (session: QualitySession) => Promise<void>;
}>();
const emit = defineEmits<{
  saved: [issueId: number, sessionId: string];
  close: [];
}>();
const { t } = useI18n();
const content = ref("");
const severity = ref<ScenarioIframeIssueLevel>("MUST_FIX");
const current = shallowRef<ScenarioIframeQualityCurrent | null>(null);
const issueId = ref<number | null>(null);
const loading = ref(false);
const saving = ref(false);
const loadFailed = ref(false);
const error = ref("");
let serial = 0;
let reloadPending = false;
let baseline = {
  content: "",
  severity: "MUST_FIX" as ScenarioIframeIssueLevel,
};
// 样本允许没有对象主键，对象必须持有宿主冻结的后端主键。
const annotationId = computed(() =>
  props.session.target?.scope === "OBJECT"
    ? Number(props.session.location?.annotationObjectId)
    : null,
);
const validTarget = computed(
  () =>
    props.session.target?.scope === "SAMPLE" ||
    (props.session.target?.scope === "OBJECT" &&
      Number.isSafeInteger(annotationId.value) &&
      (annotationId.value ?? 0) > 0),
);
const locked = computed(
  () =>
    loading.value ||
    saving.value ||
    loadFailed.value ||
    !validTarget.value ||
    !canEditRoadIssue(props.session, current.value),
);

/** 只读取当前审核；刷新时保护用户尚未保存的输入，删除和轮次结束会使旧问题 ID 失效。 */
async function load() {
  // 写入和刷新同时到达时，等到拿到问题 ID 后再读取最新一轮。
  if (saving.value) {
    reloadPending = true;
    return;
  }
  reloadPending = false;
  const op = ++serial;
  const session = props.session;
  loading.value = true;
  loadFailed.value = false;
  try {
    const result = await scenarioIframeApi.getQualityRecords(
      session.qualityTaskId,
      { itemId: session.itemId, pageSize: 1, pageNo: 1 },
    );
    if (op !== serial) return;
    const previous = current.value;
    current.value = result.current;
    const issue = validTarget.value
      ? findRoadIssue(result.current?.issues ?? [], annotationId.value)
      : undefined;
    const dirty =
      content.value !== baseline.content ||
      severity.value !== baseline.severity;
    const previousId = issueId.value;
    issueId.value = issue?.id ?? null;
    baseline = {
      content: issue?.description ?? "",
      severity: issue?.issueLevel ?? "MUST_FIX",
    };
    const sameReview =
      previous?.reviewerId === result.current?.reviewerId &&
      previous?.editable === result.current?.editable;
    if (
      !dirty ||
      !sameReview ||
      (previousId !== null && previousId !== issueId.value)
    ) {
      content.value = baseline.content;
      severity.value = baseline.severity;
    }
    error.value = "";
  } catch (failure) {
    if (op !== serial) return;
    loadFailed.value = true;
    message.error(
      failure instanceof Error
        ? failure.message
        : t("scenarioIframeLayout.loadFailed"),
    );
  } finally {
    if (op === serial) loading.value = false;
  }
}

/** 冻结保存目标；成功立即采用服务端问题 ID，下次保存直接更新。 */
async function save() {
  if (locked.value) return;
  const description = trimQualityCommentContent(content.value);
  error.value = !description
    ? t("scenarioQuality.validation.required")
    : description.length > LIMIT
      ? t("scenarioQuality.validation.maxLength", { max: LIMIT })
      : "";
  if (error.value) return;
  const session = props.session;
  const op = serial;
  const issueLevel = severity.value;
  const id = annotationId.value;
  saving.value = true;
  try {
    await props.validate(session);
    if (op !== serial || !canEditRoadIssue(props.session, current.value))
      return;
    const input = { description, issueLevel };
    let savedId = issueId.value;
    if (savedId !== null) {
      await scenarioIframeApi.updateQualityIssue(
        session.qualityTaskId,
        savedId,
        input,
      );
    } else {
      const itemId = Number(session.itemId);
      if (
        !Number.isSafeInteger(itemId) ||
        itemId <= 0 ||
        !current.value?.itemName
      )
        throw new Error(t("scenarioIframeLayout.sampleCommentUnavailable"));
      const objectFields =
        session.target?.scope === "OBJECT" && id !== null
          ? {
              annotationObjectId: id,
              annotationObjectName: session.target.objectName,
              trackId: session.location?.trackId,
            }
          : {};
      savedId = await scenarioIframeApi.saveQualityIssue(
        session.qualityTaskId,
        { ...input, itemId, itemName: current.value.itemName, ...objectFields },
      );
    }
    if (op !== serial) {
      // 已提交的写入仍需刷新审核列表，回执沿用发起保存时的会话。
      emit("saved", savedId, session.sessionId);
      return;
    }
    issueId.value = savedId;
    baseline = { content: description, severity: issueLevel };
    content.value = description;
    message.success(t("scenarioQuality.saveSuccess"));
    emit("saved", savedId, session.sessionId);
  } catch (failure) {
    if (op === serial)
      error.value =
        failure instanceof Error
          ? failure.message
          : t("scenarioQuality.saveFailed");
  } finally {
    saving.value = false;
    if (reloadPending) void load();
  }
}

// 样本重开会重置表单会话；已有写入结束后再回读，避免重复创建问题。
watch(
  [() => props.session.sessionId, () => props.refreshKey],
  ([sessionId], [previousId]) => {
    if (previousId && sessionId !== previousId) {
      serial++;
      current.value = null;
      issueId.value = null;
      baseline = { content: "", severity: "MUST_FIX" };
      content.value = baseline.content;
      severity.value = baseline.severity;
      error.value = "";
    }
    void load();
  },
  { immediate: true },
);
onBeforeUnmount(() => {
  serial++;
  reloadPending = false;
});
</script>

<style scoped>
.road-issue-form {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  background: var(--dm-bg-container);
}
.rif-inline {
  height: auto;
  border-top: 1px solid var(--dm-border);
}
.rif-body {
  flex: 1 1 auto;
  min-height: 0;
  overflow: auto;
  padding: 20px 16px;
}
.rif-heading {
  display: block;
  margin-bottom: 14px;
  color: var(--dm-text);
  line-height: 24px;
}
.rif-actions {
  display: flex;
  flex-shrink: 0;
  justify-content: flex-end;
  gap: 20px;
  padding: 16px;
  border-top: 1px solid var(--dm-border);
}
.rif-actions :deep(.ant-btn) {
  min-width: 72px;
  height: 34px;
  border-radius: 4px;
}
.rif-inline .rif-actions {
  gap: 8px;
  padding: 15px 16px 14px;
}
.rif-inline .rif-body {
  padding-bottom: 24px;
}
.rif-field {
  margin-bottom: 8px;
}
.rif-inline .rif-field {
  margin-bottom: 20px;
}
.rif-field:last-child {
  margin-bottom: 0;
}
.rif-field :deep(.ant-form-item-label) {
  padding-bottom: 4px;
}
.rif-field :deep(.ant-form-item-label > label) {
  color: var(--dm-text-2);
  font-size: 0.16rem;
  font-weight: 500;
  line-height: 20px;
}
.rif-field :deep(textarea.ant-input) {
  color: var(--dm-text);
  background: var(--road-input-bg, var(--dm-bg-container));
  border-color: var(--dm-border);
  border-radius: 4px;
}
.rif-field :deep(.ant-radio-wrapper) {
  margin-inline-end: 20px;
}
.rif-field :deep(.ant-radio-wrapper:last-child) {
  margin-inline-end: 0;
}
</style>
