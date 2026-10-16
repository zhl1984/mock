<script setup lang="ts">
import { computed, inject, ref, watch } from "vue";
import { message } from "ant-design-vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import {
  getModelConfigDetailApi,
  updateModelConfigApi,
} from "@/api/model-config";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
import EditModel from "./components/EditModelForm.vue";
import type { EditModelSubmission } from "./components/EditModelForm.vue";
import { mapModelRecord } from "./record";
import type { ModelRecord } from "./types";

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const setLayoutPath = inject(MAIN_LAYOUT_BREADCRUMB);
const model = ref<ModelRecord | null>(null);
const loading = ref(false);
const submitting = ref(false);
const formRef = ref<{ submit: () => Promise<EditModelSubmission> }>();
let loadVersion = 0;

/** 同一表单按路由区分查看和编辑。 */
const readonly = computed(() => route.name === "model-config-detail");
const pageTitle = computed(() =>
  readonly.value
    ? t("modelConfig.pages.detail")
    : t("modelConfig.editModal.title"),
);

/** 返回仍然挂载的模型列表，由列表在子路由退出时刷新真实数据。 */
function returnToList(): void {
  void router.push({ name: "model-config" });
}

/** 取消不发送更新请求，提交中的点击不启动第二次导航。 */
function handleCancel(): void {
  if (!submitting.value) returnToList();
}

/** 查询最新模型详情，避免沿用列表中的省略字段。 */
async function loadModel(): Promise<void> {
  const version = ++loadVersion;
  const id = Number(route.params.id);
  model.value = null;
  if (!Number.isSafeInteger(id) || id <= 0) {
    message.error(t("modelConfig.feedback.operationFailed"));
    return;
  }
  loading.value = true;
  try {
    const detail = mapModelRecord(await getModelConfigDetailApi(id));
    if (version !== loadVersion) return;
    model.value = detail;
  } catch (error: unknown) {
    if (version !== loadVersion) return;
    message.error(
      error instanceof Error
        ? error.message
        : t("modelConfig.feedback.operationFailed"),
    );
  } finally {
    if (version === loadVersion) loading.value = false;
  }
}

/** 只在接口明确成功后离开；失败保留本次修改。 */
async function handleConfirm(): Promise<void> {
  const current = model.value;
  if (submitting.value || readonly.value || !current) return;
  submitting.value = true;
  try {
    const form = await formRef.value?.submit();
    if (!form) return;
    await updateModelConfigApi(current.key, {
      apiKey: form.apiKey,
      // 最新设计不编辑输出标签，更新时原样保留详情中的现有关联。
      labels: current.labels.map((label) => ({
        outputLabelName: label.outputLabelName,
        platformLabelId: label.platformLabelId,
      })),
      modelDesc: form.purpose,
      projectTypeId: form.projectTypeId,
      selfIterationEnabled: form.supportsIteration,
      selfIterationSupported: current.selfIterationSupported,
    });
    message.success(t("modelConfig.feedback.updated"));
    returnToList();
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

/** 模式或记录变化时重载并更新面包屑。 */
watch(
  () => route.fullPath,
  () => {
    setLayoutPath?.(() => [
      {
        path: "/model-config",
        title: t("navigation.menus.modelConfig"),
      },
      {
        path: route.fullPath,
        title: pageTitle.value,
      },
    ]);
    void loadModel();
  },
  { immediate: true },
);
</script>

<template>
  <div class="model-form-page secondary-form-page">
    <div class="model-form-scroll">
      <a-spin :spinning="loading">
        <section class="model-form-section secondary-form-body">
          <EditModel
            v-if="model"
            ref="formRef"
            :model="model"
            :readonly="readonly"
          />
        </section>
      </a-spin>
    </div>
    <footer class="flex model-form-actions secondary-form-footer">
      <a-button
        v-if="!readonly"
        type="primary"
        :loading="submitting"
        :disabled="loading || !model"
        @click="handleConfirm"
        >{{ t("modelConfig.editModal.save") }}</a-button
      >
      <a-button :disabled="submitting" @click="handleCancel">{{
        readonly
          ? t("modelConfig.pages.back")
          : t("modelConfig.connectModal.cancel")
      }}</a-button>
    </footer>
  </div>
</template>

<style scoped>
.model-form-page {
  box-sizing: border-box;
  width: 100%;
  height: 100%;
  min-height: 0;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  background: var(--dm-bg-container);
}
.model-form-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
}
.model-form-section {
  box-sizing: border-box;
  width: 100%;
  max-width: none;
  margin: 0;
  padding-top: 24px;
  padding-bottom: 24px;
  background: transparent;
}
.model-form-actions {
  flex: 0 0 auto;
  gap: 12px;
  padding: 16px 24px;
  border-top: 1px solid var(--dm-border);
  background: var(--dm-bg-container);
}
</style>
