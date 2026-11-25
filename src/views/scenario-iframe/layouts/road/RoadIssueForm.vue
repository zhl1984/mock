<template>
  <a-form layout="vertical" class="road-issue-form pd-12" @submit="save">
    <strong v-if="inline" class="rif-heading font-base">{{
      t("scenarioQuality.objectAnnotation")
    }}</strong>
    <a-spin :spinning="loading">
      <a-form-item
        :label="t('scenarioIframeLayout.sampleCommentContent')"
        required
        :help="error || undefined"
        :validate-status="error ? 'error' : undefined"
      >
        <a-textarea
          v-model:value="content"
          :rows="3"
          :maxlength="LIMIT"
          show-count
          :disabled="locked"
          :placeholder="t('scenarioIframeLayout.sampleCommentPlaceholder')"
        />
      </a-form-item>
      <a-form-item :label="t('scenarioIframeLayout.sampleCommentType')">
        <a-radio-group v-model:value="severity" :disabled="locked">
          <a-radio value="MUST_FIX">{{
            t("scenarioIframeLayout.mustFix")
          }}</a-radio>
          <a-radio value="SUGGESTION">{{
            t("scenarioIframeLayout.suggestion")
          }}</a-radio>
        </a-radio-group>
      </a-form-item>
    </a-spin>
    <footer class="rif-actions gap-8">
      <a-button v-if="!inline" :disabled="saving" @click="emit('close')">{{
        t("scenarioTemplates.cancel")
      }}</a-button>
      <a-button v-if="loadFailed" @click="load">{{
        t("scenarioQuality.refreshHistory")
      }}</a-button>
      <a-button
        type="primary"
        html-type="submit"
        :loading="saving"
        :disabled="locked"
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
const emit = defineEmits<{ saved: [issueId: number]; close: [] }>();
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
    if (op !== serial) return;
    issueId.value = savedId;
    baseline = { content: description, severity: issueLevel };
    content.value = description;
    message.success(t("scenarioQuality.saveSuccess"));
    emit("saved", savedId);
  } catch (failure) {
    if (op === serial)
      error.value =
        failure instanceof Error
          ? failure.message
          : t("scenarioQuality.saveFailed");
  } finally {
    saving.value = false;
    if (op === serial && reloadPending) void load();
  }
}

// 外部审核变更后重新同步；冻结目标由父组件 key 隔离，卸载后屏蔽晚到响应。
watch(() => props.refreshKey, load, { immediate: true });
onBeforeUnmount(() => {
  serial++;
});
</script>

<style scoped>
.rif-heading {
  display: block;
  margin-bottom: 12px;
  color: var(--dm-text);
}
.rif-actions {
  display: flex;
  justify-content: flex-end;
}
.road-issue-form :deep(.ant-form-item) {
  margin-bottom: 12px;
}
</style>
