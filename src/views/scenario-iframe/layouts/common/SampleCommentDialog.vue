<template>
  <a-modal
    :open="true"
    :title="t('scenarioIframeLayout.sampleComment')"
    :confirm-loading="submitting"
    :mask-closable="false"
    :keyboard="!submitting"
    :closable="!submitting"
    :ok-text="t('scenarioIframeLayout.saveQualityComment')"
    :cancel-text="t('scenarioTemplates.cancel')"
    centered
    transition-name=""
    mask-transition-name=""
    :mask-style="maskStyle"
    @cancel="handleCancel"
    @ok="handleSubmit"
  >
    <a-form layout="vertical" class="sample-comment-dialog">
      <a-form-item
        :label="t('scenarioIframeLayout.sampleCommentContent')"
        required
        :validate-status="errorMessage ? 'error' : undefined"
        :help="errorMessage"
      >
        <a-textarea
          v-model:value="content"
          :maxlength="SAMPLE_COMMENT_MAX_LENGTH"
          :placeholder="t('scenarioIframeLayout.sampleCommentPlaceholder')"
          :rows="4"
          :disabled="submitting"
        />
      </a-form-item>
      <a-form-item :label="t('scenarioIframeLayout.sampleCommentType')">
        <a-radio-group v-model:value="severity" :disabled="submitting">
          <a-radio value="MUST_FIX">{{
            t("scenarioIframeLayout.mustFix")
          }}</a-radio>
          <a-radio value="SUGGESTION">{{
            t("scenarioIframeLayout.suggestion")
          }}</a-radio>
        </a-radio-group>
      </a-form-item>
    </a-form>
  </a-modal>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute } from "vue-router";

import { scenarioIframeApi } from "@/views/scenario-iframe/api";
import type { ScenarioRegisterMessageHandler } from "@/views/scenario-iframe/type";

type SampleCommentSeverity = "MUST_FIX" | "SUGGESTION";

interface SampleCommentDraft {
  id: number;
  description: string;
  issueLevel: SampleCommentSeverity;
}

const SAMPLE_COMMENT_MAX_LENGTH = 1000;

/** 页面本身透明，遮罩比默认 45% 略深，仍能看到下层工作台。 */
const maskStyle = { backgroundColor: "rgb(0 0 0 / 58%)" };

const emit = defineEmits<{
  (event: "ready"): void;
  (event: "close"): void;
  (event: "saved"): void;
}>();
const route = useRoute();
const { t } = useI18n();
const props = defineProps<{
  registerMessageHandler?: ScenarioRegisterMessageHandler;
}>();
const content = ref("");
const severity = ref<SampleCommentSeverity>("MUST_FIX");
const submitting = ref(false);
const errorMessage = ref("");
const currentIssueId = ref<number | null>(null);
/** 分组回填先给健康场景。打开时再读路由，避免setup时参数未就绪被当成新增。 */
const usesQualityReview = computed(
  () => route.params.scenarioType === "health",
);
let readyFrame: number | undefined;

/** 清空可编辑草稿，避免已删除的样本问题留在下次保存里。 */
function resetSampleForm() {
  currentIssueId.value = null;
  content.value = "";
  severity.value = "MUST_FIX";
  errorMessage.value = "";
}

/** 只接受正在审核样本行带来的问题身份，缺字段时不当成已有批注。 */
function readSampleDraft(payload: unknown): SampleCommentDraft | null {
  if (!payload || typeof payload !== "object") return null;
  const row = payload as {
    id?: unknown;
    description?: unknown;
    issueLevel?: unknown;
  };
  const id = Number(row.id);
  if (!Number.isSafeInteger(id) || id <= 0) return null;
  if (typeof row.description !== "string") return null;
  if (row.issueLevel !== "MUST_FIX" && row.issueLevel !== "SUGGESTION")
    return null;
  return {
    id,
    description: row.description,
    issueLevel: row.issueLevel,
  };
}

/** 直接使用列表传来的批注 ID、正文和级别，不重复查询。 */
function applySampleDraft(payload: unknown): boolean {
  const draft = readSampleDraft(payload);
  if (!draft) return false;
  currentIssueId.value = draft.id;
  content.value = draft.description;
  severity.value = draft.issueLevel;
  errorMessage.value = "";
  return true;
}

/** 每次打开由宿主传入当前批注；没有批注时清空上次弹窗留下的草稿。 */
function syncSampleIssue(payload?: unknown) {
  if (submitting.value) return;
  if (!usesQualityReview.value || !applySampleDraft(payload)) resetSampleForm();
}

// 质检列表删掉这条样本批注后，弹窗里的回填一并清掉。
const unregisterRemoved = props.registerMessageHandler?.((message) => {
  if (message.type === "SAMPLE_COMMENT_REFRESH") {
    syncSampleIssue(message.payload);
    return;
  }
  if (message.type !== "QUALITY_ISSUE_REMOVED") return;
  const issueId = Number(
    (message.payload as { issueId?: unknown } | undefined)?.issueId,
  );
  if (issueId !== currentIssueId.value) return;
  resetSampleForm();
});

// 等待 Teleport 与表单完成挂载，再跨过一个绘制帧发送就绪，首帧直接展示完整弹窗。
onMounted(async () => {
  await nextTick();
  readyFrame = requestAnimationFrame(() => {
    readyFrame = requestAnimationFrame(() => emit("ready"));
  });
});
onBeforeUnmount(() => {
  if (readyFrame !== undefined) cancelAnimationFrame(readyFrame);
  unregisterRemoved?.();
});

/** 从路由参数读取单值 ID，拒绝缺少任务或样本上下文的提交。 */
function getRouteId(value: unknown): string {
  if (Array.isArray(value)) return String(value[0] ?? "");
  return typeof value === "string" ? value : "";
}

/** 数字主键按接口常用类型提交，非数字 ID 保留原值交由后端校验。 */
function normalizeId(value: string): string | number {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : value;
}

/** 保存期间禁止关闭，避免请求完成前丢失当前草稿。 */
function handleCancel() {
  if (!submitting.value) emit("close");
}

/** 校验正文并保存样本级质检问题，失败时保留用户输入。 */
async function handleSubmit() {
  const description = content.value.trim();
  if (!description) {
    errorMessage.value = t("scenarioIframeLayout.sampleCommentRequired");
    return;
  }
  if (submitting.value) return;
  const taskId = getRouteId(route.params.taskId);
  const itemId = getRouteId(route.params.itemId);
  if (!taskId || !itemId) {
    errorMessage.value = t("scenarioIframeLayout.sampleCommentUnavailable");
    return;
  }
  submitting.value = true;
  errorMessage.value = "";
  try {
    // 已有问题直接按原 ID 更新，无需查询新增所需的样本名称。
    if (usesQualityReview.value && currentIssueId.value != null) {
      await scenarioIframeApi.updateQualityIssue(taskId, currentIssueId.value, {
        issueLevel: severity.value,
        description,
      });
    } else {
      const task = await scenarioIframeApi.getTaskInfo(taskId);
      const sample = task.samples.find(
        (item) => String(item.itemId) === String(itemId),
      );
      if (!sample?.itemName) {
        errorMessage.value = t("scenarioIframeLayout.sampleCommentUnavailable");
        return;
      }
      await scenarioIframeApi.saveQualityIssue(taskId, {
        itemId: normalizeId(itemId),
        itemName: sample.itemName,
        issueLevel: severity.value,
        description,
      });
    }
    emit("saved");
  } catch (error) {
    errorMessage.value =
      error instanceof Error && error.message
        ? error.message
        : t("scenarioIframeLayout.sampleCommentFailed");
  } finally {
    submitting.value = false;
  }
}
</script>

<style scoped lang="less">
.sample-comment-dialog {
  padding-top: 8px;
}
</style>
