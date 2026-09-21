<script setup lang="ts">
import { inject, onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import { message } from "ant-design-vue";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
import ConnectModelModal, {
  type ConnectModelForm,
} from "../components/ConnectModelModal.vue";
import { createModelConfigApi } from "@/api/model-config";

const router = useRouter();
const { t } = useI18n();
const setLayoutPath = inject(MAIN_LAYOUT_BREADCRUMB);

// 独立新建页沿用列表权限，面包屑提供返回列表入口。
onMounted(() => {
  setLayoutPath?.(() => [
    { path: "/model-config", title: t("navigation.menus.modelManagement") },
    { path: "/model-config/create", title: t("modelConfig.addModel") },
  ]);
});

/** 取消或创建成功后返回列表，由列表重新挂载加载数据。 */
function handleBack(): void {
  void router.push({ name: "model-config" });
}

const submitting = ref(false);

/** 创建模型，成功后返回列表。 */
async function handleSubmitModel(form: ConnectModelForm): Promise<void> {
  if (submitting.value) return;
  submitting.value = true;
  try {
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
    handleBack();
    message.success(t("modelConfig.feedback.created"));
  } catch (error: unknown) {
    message.error(
      error instanceof Error
        ? error.message
        : t("modelConfig.feedback.operationFailed"),
    );
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <ConnectModelModal
    page
    :open="true"
    :submitting="submitting"
    @update:open="handleBack"
    @submit="handleSubmitModel"
  />
</template>
