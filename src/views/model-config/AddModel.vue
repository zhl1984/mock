<script setup lang="ts">
import { inject, onMounted, ref } from "vue";
import { message } from "ant-design-vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import { createModelConfigApi } from "@/api/model-config";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
import ConnectModel from "./components/ConnectModel.vue";
import type { ConnectModelForm } from "./components/ConnectModel.vue";

const { t } = useI18n();
const router = useRouter();
const setLayoutPath = inject(MAIN_LAYOUT_BREADCRUMB);
const submitting = ref(false);
const formRef = ref<{ submit: () => Promise<ConnectModelForm> }>();

/** 返回仍然挂载的模型列表，由列表在子路由退出时刷新真实数据。 */
function returnToList(): void {
  void router.push({ name: "model-config" });
}

/** 取消不发送接入请求，提交中的点击不启动第二次导航。 */
function handleCancel(): void {
  if (!submitting.value) returnToList();
}

/** 表单校验失败由字段内联错误呈现，不额外弹出操作失败。 */
function isValidateError(error: unknown): boolean {
  return typeof error === "object" && error !== null && "errorFields" in error;
}

/** 只在校验通过且接口明确成功后离开；失败保留本次草稿。 */
async function handleConfirm(): Promise<void> {
  if (submitting.value) return;
  submitting.value = true;
  try {
    const form = await formRef.value?.submit();
    if (!form) return;
    await createModelConfigApi({
      apiEndpoint: form.endpoint,
      apiKey: form.apiKey,
      apiProtocol: "HTTP_JSON",
      labels: form.labels.flatMap((label) =>
        label.code.trim() && label.relatedKey
          ? [
              {
                outputLabelName: label.code.trim(),
                platformLabelId: label.relatedKey,
              },
            ]
          : [],
      ),
      modelDesc: form.purpose,
      modelName: form.name,
      selfIterationEnabled: form.supportsIteration,
      selfIterationSupported: true,
    });
    message.success(t("modelConfig.feedback.created"));
    returnToList();
  } catch (error: unknown) {
    if (isValidateError(error)) return;
    message.error(
      error instanceof Error
        ? error.message
        : t("modelConfig.feedback.operationFailed"),
    );
  } finally {
    submitting.value = false;
  }
}

/** 直达路由和从列表进入都生成一致面包屑，不依赖历史缓存。 */
onMounted(() => {
  setLayoutPath?.(() => [
    {
      path: "/model-config",
      title: t("navigation.menus.modelConfig"),
    },
    {
      path: "/model-config/connect",
      title: t("modelConfig.connectModal.title"),
    },
  ]);
});
</script>

<template>
  <div class="model-form-page">
    <div class="model-form-scroll">
      <section class="model-form-section">
        <ConnectModel ref="formRef" />
      </section>
    </div>
    <footer class="flex model-form-actions">
      <a-button type="primary" :loading="submitting" @click="handleConfirm">{{
        t("modelConfig.connectModal.submit")
      }}</a-button>
      <a-button :disabled="submitting" @click="handleCancel">{{
        t("modelConfig.connectModal.cancel")
      }}</a-button>
    </footer>
  </div>
</template>

<style scoped>
.model-form-page {
  box-sizing: border-box;
  width: calc(100% - 48px);
  height: calc(100% - 48px);
  min-height: 0;
  margin: 24px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  background: var(--dm-bg-container);
}
.model-form-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding-bottom: 24px;
}
.model-form-section {
  box-sizing: border-box;
  width: 100%;
  max-width: calc(100% * 2 / 3);
  margin: 0;
  padding: 24px;
  background: transparent;
}
.model-form-actions {
  flex: 0 0 auto;
  gap: 12px;
  padding: 16px 24px;
  border-top: 1px solid var(--dm-border);
  background: var(--dm-bg-container);
}
@media (width <= 640px) {
  .model-form-section {
    padding: 16px;
  }
}
</style>
