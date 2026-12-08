<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from "vue";
import { useI18n } from "vue-i18n";
import { message, Upload } from "ant-design-vue";
import {
  BugOutlined,
  ClearOutlined,
  CopyOutlined,
  DownloadOutlined,
  UploadOutlined,
} from "@ant-design/icons-vue";
import type { PromptTemplatePayload } from "@/api/prompt-template";
import { testPromptTemplateApi } from "@/api/prompt-template";
import { downloadBuffer } from "@/utils/download";

const props = defineProps<{
  draft: PromptTemplatePayload;
  disabled: boolean;
  canExecute: boolean;
  validate: () => Promise<void>;
}>();
const { t } = useI18n();
const file = ref<File>();
const preview = ref("");
const running = ref(false);
const output = ref("");
const hasOutput = computed(() => output.value.trim().length > 0);

/** 复制模型原文，剪贴板不可用时给出反馈。 */
async function handleCopyOutput() {
  if (!hasOutput.value) return;
  try {
    await navigator.clipboard.writeText(output.value);
    message.success(t("promptTemplate.test.copySuccess"));
  } catch {
    message.error(t("promptTemplate.test.copyFailed"));
  }
}

/** 验证 JSON 后下载原文，保留数字精度与原始格式。 */
function handleExportOutput() {
  if (!hasOutput.value) return;
  try {
    JSON.parse(output.value);
  } catch {
    message.warning(t("promptTemplate.test.invalidJson"));
    return;
  }
  try {
    downloadBuffer(
      new Blob([output.value], { type: "application/json" }),
      "model-output.json",
    );
  } catch {
    message.error(t("promptTemplate.test.exportFailed"));
  }
}
const blocked = computed(() => props.disabled || running.value);
// 图片上传不依赖 AI 校验；仅开始测试必须等待当前正文校验成功。
const executeDisabled = computed(
  () => blocked.value || !file.value || !props.canExecute,
);
const resetDisabled = computed(
  () => !running.value && !file.value && !output.value,
);
let controller: AbortController | undefined;
let alive = true;
/** 文件只在本地保存和预览；LIST_IGNORE 禁止 Upload 发起网络上传。 */
function handleSelect(next: File) {
  if (blocked.value) return Upload.LIST_IGNORE;
  if (!["image/jpeg", "image/png", "image/webp"].includes(next.type)) {
    message.error(t("promptTemplate.test.invalidImage"));
    return Upload.LIST_IGNORE;
  }
  if (preview.value) URL.revokeObjectURL(preview.value);
  file.value = next;
  preview.value = URL.createObjectURL(next);
  output.value = "";
  return Upload.LIST_IGNORE;
}
/** 显式执行读取当前草稿快照；表单未通过校验时不发起模型请求。 */
async function handleExecute() {
  if (executeDisabled.value || !file.value) return;
  running.value = true;
  try {
    await props.validate();
  } catch {
    running.value = false;
    return;
  }
  // 校验等待期间可能已重置或卸载，此时不再发起请求。
  if (!running.value || !alive || !file.value) return;
  const currentController = new AbortController();
  controller = currentController;
  output.value = "";
  try {
    const raw = await testPromptTemplateApi(
      {
        image: file.value,
        draft: { ...props.draft, types: [...props.draft.types] },
      },
      currentController.signal,
    );
    if (
      alive &&
      controller === currentController &&
      !currentController.signal.aborted
    )
      output.value = raw;
  } catch (error) {
    // 重置及离开导致的取消不显示失败，旧请求不影响新一轮测试。
    if (
      alive &&
      controller === currentController &&
      !currentController.signal.aborted
    )
      message.error(
        error instanceof Error
          ? error.message
          : t("promptTemplate.test.failed"),
      );
  } finally {
    if (alive && controller === currentController) {
      running.value = false;
      controller = undefined;
    }
  }
}
/** 重置立即终止等待，释放预览并回到可重新上传的空态。 */
function handleReset() {
  controller?.abort();
  controller = undefined;
  running.value = false;
  file.value = undefined;
  output.value = "";
  if (preview.value) URL.revokeObjectURL(preview.value);
  preview.value = "";
} // 本地图片和测试请求都属于组件实例，离开页面统一释放。
onBeforeUnmount(() => {
  alive = false;
  controller?.abort();
  if (preview.value) URL.revokeObjectURL(preview.value);
});
</script>
<template>
  <section class="prompt-test-sample">
    <div class="pts-input">
      <div class="pts-header flex">
        <h3 class="pts-title">{{ t("promptTemplate.test.title") }}</h3>
        <div class="flex gap-8">
          <a-tooltip :title="t('promptTemplate.test.execute')"
            ><a-button
              class="icon-btn"
              :aria-label="t('promptTemplate.test.execute')"
              :disabled="executeDisabled"
              :loading="running"
              @click="handleExecute"
              ><template #icon><BugOutlined /></template></a-button
          ></a-tooltip>
          <a-tooltip :title="t('promptTemplate.test.reset')"
            ><a-button
              class="icon-btn"
              :aria-label="t('promptTemplate.test.reset')"
              :disabled="resetDisabled"
              @click="handleReset"
              ><template #icon><ClearOutlined /></template></a-button
          ></a-tooltip>
        </div>
      </div>
      <div class="pts-upload-wrap" :aria-busy="running">
        <a-upload-dragger
          class="pts-upload"
          accept="image/jpeg,image/png,image/webp"
          :multiple="false"
          :show-upload-list="false"
          :disabled="blocked"
          :before-upload="handleSelect"
        >
          <img
            v-if="preview"
            class="pts-preview"
            :src="preview"
            :alt="t('promptTemplate.test.preview')"
          />
          <div v-else>
            <UploadOutlined />
            <p>{{ t("promptTemplate.test.upload") }}</p>
            <span class="pts-muted">JPG、PNG、WEBP</span>
          </div>
        </a-upload-dragger>
        <div v-if="running" class="pts-scan" aria-hidden="true">
          <div class="pts-scan-line" />
        </div>
      </div>
    </div>
    <div class="pts-results">
      <div class="pts-header flex">
        <h3 class="pts-title">{{ t("promptTemplate.test.output") }}</h3>
        <div class="flex gap-8">
          <a-tooltip :title="t('promptTemplate.test.copyOutput')">
            <a-button
              class="icon-btn"
              :aria-label="t('promptTemplate.test.copyOutput')"
              :disabled="!hasOutput"
              @click="handleCopyOutput"
            >
              <template #icon><CopyOutlined /></template>
            </a-button>
          </a-tooltip>
          <a-tooltip :title="t('promptTemplate.test.exportJson')">
            <a-button
              class="icon-btn"
              :aria-label="t('promptTemplate.test.exportJson')"
              :disabled="!hasOutput"
              @click="handleExportOutput"
            >
              <template #icon><DownloadOutlined /></template>
            </a-button>
          </a-tooltip>
        </div>
      </div>
      <pre class="pts-output" v-text="output" />
    </div>
  </section>
</template>
<style scoped>
.prompt-test-sample {
  display: flex;
  flex-wrap: wrap;
  gap: 24px;
  min-width: 0;
  background: var(--dm-bg-container);
  border-radius: 8px;
}
/* 卡片内部滚动时保留上传和结果区的原始高度，避免 flex 压缩内容。 */
.prompt-test-sample > * {
  flex-shrink: 0;
}
.pts-header {
  height: 32px;
  align-items: center;
  justify-content: space-between;
}
.pts-title {
  margin: 0;
  color: var(--dm-text);
}
/* 覆盖扫描层不接管点击，保持上传区边界和图片预览不变。 */
.pts-upload-wrap {
  position: relative;
  overflow: hidden;
  border-radius: 8px;
}
.pts-scan {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: color-mix(in srgb, var(--dm-primary) 14%, transparent);
}
.pts-scan-line {
  position: absolute;
  left: 0;
  right: 0;
  height: 1px;
  background: var(--dm-primary);
  box-shadow: 0 0 24px 6px
    color-mix(in srgb, var(--dm-primary) 30%, transparent);
  animation: pts-scan-move 3.2s linear infinite;
}
@keyframes pts-scan-move {
  0% {
    top: 0%;
    opacity: 0;
  }
  10%,
  40% {
    opacity: 1;
  }
  50% {
    top: 100%;
    opacity: 0;
  }
  60%,
  90% {
    opacity: 1;
  }
  100% {
    top: 0%;
    opacity: 0;
  }
}
@media (prefers-reduced-motion: reduce) {
  .pts-scan-line {
    animation: none;
    top: 50%;
  }
}
.pts-upload {
  display: block;
  height: 520px;
}
.pts-upload :deep(.ant-upload-drag) {
  height: 100%;
}
/* 将上传交互层铺满固定高度，使空态内容在整个拖拽区域居中。 */
.pts-upload :deep(.ant-upload-btn) {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
}
.pts-preview {
  max-width: 100%;
  max-height: 496px;
  object-fit: contain;
}
.pts-muted,
.pts-placeholder {
  color: var(--dm-text-3);
}
.pts-status {
  margin: 0;
  color: var(--dm-text-2);
}
.pts-input,
.pts-results {
  flex: 0 0 816px;
  width: 816px;
}
.pts-header {
  height: 32px;
  margin-bottom: 16px;
}
.pts-result {
  min-width: 0;
}
.pts-label {
  display: flex;
  align-items: center;
  height: 32px;
  margin-bottom: 16px;
  font-weight: 600;
  line-height: 20px;
}
.pts-output {
  box-sizing: border-box;
  margin: 0;
  padding: 12px;
  height: 520px;
  overflow: auto;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  border: 1px solid var(--dm-border);
  border-radius: 6px;
  font-family: inherit;
}
</style>
