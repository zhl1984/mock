<template>
  <a-modal
    class="sample-comment-modal"
    :width="480"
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
    <template #closeIcon><CloseCircleOutlined /></template>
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
import { CloseCircleOutlined } from "@ant-design/icons-vue";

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
/** 分组审核场景按当前路由回填，避免已有问题误当成新增。 */
const usesQualityReview = computed(
  () =>
    route.params.scenarioType === "health" ||
    route.params.scenarioType === "embodied",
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

<style lang="less">
/* 公共弹窗按场景设计稿布局，颜色继续随 iframe 主题切换。 */
.sample-comment-modal {
  .ant-modal-content {
    display: flex;
    flex-direction: column;
    max-height: 90vh;
    padding: 0;
    overflow: hidden;
    border: 1px solid var(--dm-border-2);
    border-radius: 6px;
    background: var(--sip-comment-body, var(--dm-bg-container));
  }

  .ant-modal-header {
    margin: 0;
    padding: 16px 48px 16px 14px;
    border-bottom: 1px solid var(--dm-border-2);
    background: var(--dm-bg-container);
  }

  .ant-modal-title {
    color: var(--dm-text);
    font-size: 16px;
    font-weight: 600;
    line-height: 23px;
  }

  .ant-modal-close {
    top: 11px;
    inset-inline-end: 10px;
    width: 32px;
    height: 32px;
    color: var(--dm-text-2);
    font-size: 18px;
  }

  /* 图标尺寸独立于关闭按钮的点击区域，避免组件默认字号影响。 */
  .ant-modal-close .anticon,
  .ant-modal-close .anticon svg {
    width: 18px;
    height: 18px;
    font-size: 18px;
  }

  .ant-modal-body {
    min-height: 0;
    overflow-y: auto;
    padding: 16px 15px 26px;
  }

  .ant-modal-footer {
    display: flex;
    flex-shrink: 0;
    justify-content: flex-end;
    gap: 16px;
    margin: 0;
    padding: 14px 16px;
    border-top: 1px solid var(--dm-border-2);
    background: var(--dm-bg-container);
  }

  .ant-modal-footer .ant-btn {
    min-width: 72px;
    height: 34px;
    margin-inline-start: 0;
    border-radius: 3px;
    border-color: var(--dm-border);
    background: var(--dm-bg-elevated);
    color: var(--sip-review-text, var(--dm-text));
    font-size: 14px;
    font-weight: 600;
    box-shadow: none;
  }

  /* 清除组件库相邻按钮的默认外边距，实际间距只由 16px gap 控制。 */
  .ant-modal-footer .ant-btn + .ant-btn:not(.ant-dropdown-trigger) {
    margin-inline-start: 0;
  }

  .ant-modal-footer .ant-btn-primary {
    border-color: var(--sip-comment-primary, var(--dm-primary));
    background: var(--sip-comment-primary, var(--dm-primary));
    color: #fff;
  }

  .ant-modal-footer .ant-btn:hover {
    border-color: var(--dm-primary-hover);
  }

  .ant-modal-footer .ant-btn-primary:hover {
    background: var(--dm-primary-hover);
  }
}
</style>

<style scoped lang="less">
.sample-comment-dialog {
  :deep(.ant-form-item) {
    margin-bottom: 16px;
  }

  :deep(.ant-form-item:last-child) {
    margin-bottom: 0;
  }

  :deep(.ant-form-item-label) {
    padding-bottom: 6px;
  }

  :deep(.ant-form-item-label > label),
  :deep(.ant-radio-wrapper) {
    color: var(--sip-review-text, var(--dm-text));
    font-size: 14px;
    line-height: 22px;
  }

  :deep(.ant-form-item-label > label) {
    font-weight: 600;
  }

  :deep(textarea.ant-input) {
    min-height: 82px;
    height: 82px;
    padding: 6px 12px;
    border-color: var(--dm-border);
    border-radius: 4px;
    background: var(--dm-bg-elevated);
    color: var(--dm-text);
    font-size: 14px;
    line-height: 22px;
  }

  :deep(textarea.ant-input:focus) {
    border-color: var(--dm-primary);
  }

  :deep(textarea.ant-input-status-error) {
    border-color: var(--dm-error);
  }

  :deep(.ant-radio-group) {
    display: flex;
    flex-wrap: wrap;
    gap: 14px;
  }

  :deep(.ant-radio-wrapper) {
    margin-inline-end: 0;
  }

  :deep(.ant-radio-inner) {
    border-color: var(--dm-border);
    background: var(--dm-bg-elevated);
  }

  :deep(.ant-radio-checked .ant-radio-inner) {
    border-color: var(--sip-comment-primary, var(--dm-primary));
    background: var(--sip-comment-primary, var(--dm-primary));
  }
}
</style>
