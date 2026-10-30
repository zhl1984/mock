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
import { nextTick, onBeforeUnmount, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute } from "vue-router";

import { scenarioIframeApi } from "@/views/scenario-iframe/api";

type SampleCommentSeverity = "MUST_FIX" | "SUGGESTION";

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
const content = ref("");
const severity = ref<SampleCommentSeverity>("MUST_FIX");
const submitting = ref(false);
const errorMessage = ref("");

let readyFrame: number | undefined;
// 等待 Teleport 与表单完成挂载，再跨过一个绘制帧发送就绪，首帧直接展示完整弹窗。
onMounted(async () => {
  await nextTick();
  readyFrame = requestAnimationFrame(() => {
    readyFrame = requestAnimationFrame(() => emit("ready"));
  });
});
onBeforeUnmount(() => {
  if (readyFrame !== undefined) cancelAnimationFrame(readyFrame);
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
