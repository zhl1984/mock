<script setup lang="ts">
import { computed, inject, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import { message } from "ant-design-vue";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
import EditModelModal, {
  type EditModelForm,
} from "../components/EditModelModal.vue";
import {
  getModelConfigDetailApi,
  updateModelConfigApi,
} from "@/api/model-config";
import type { ModelRecord } from "../types";
import { mapModelRecord } from "../model-record";
import {
  getRerankValidationModel,
  RERANK_TEXT_ID,
  updateRerankValidationModel,
} from "@/api/rerank-workflow";
import SearchModelForm from "../components/SearchModelForm.vue";
import {
  getSearchModel,
  isSearchModelId,
  mergeSearchModel,
  type SearchModelDraft,
} from "../search-models";
import {
  getLocalModelSearchSettings,
  saveLocalModelSearchSettings,
} from "@/api/model-search-settings";
import { loadModelCardOverrides } from "@/api/model-card-overrides";
import { useSearchSettingsAccess } from "@/views/search-settings/useSearchSettingsAccess";

const route = useRoute();
const router = useRouter();
const { t } = useI18n();
const setLayoutPath = inject(MAIN_LAYOUT_BREADCRUMB);
const isReadonly = computed(() => route.name === "model-config-detail");
const editingModel = ref<ModelRecord | null>(null);
const loading = ref(true);
const loadError = ref("");
const submitting = ref(false);
const searchModel = ref<SearchModelDraft>();
const searchModelId = computed(() =>
  isSearchModelId(route.params.id) ? route.params.id : undefined,
);
const { admin } = useSearchSettingsAccess();

/** 详情和编辑共用页面；切换记录或模式时重新加载，忽略过期响应。 */
watch(
  () => route.fullPath,
  async (_path, _previous, onCleanup) => {
    let active = true;
    onCleanup(() => {
      active = false;
    });
    loading.value = true;
    loadError.value = "";
    editingModel.value = null;
    searchModel.value = undefined;
    setLayoutPath?.(() => [
      { path: "/model-config", title: t("navigation.menus.modelManagement") },
      {
        path: route.fullPath,
        title: t(
          isReadonly.value
            ? "modelConfig.editModal.viewTitle"
            : "modelConfig.editModal.title",
        ),
      },
    ]);
    try {
      if (searchModelId.value) {
        if (!admin.value) throw new Error(t("semanticSearch.forbidden"));
        const id = searchModelId.value;
        const settings = await getLocalModelSearchSettings();
        const model = getSearchModel(settings, id);
        const overrides = await loadModelCardOverrides();
        if (active)
          searchModel.value = {
            ...model,
            enabled: overrides[id] ?? model.enabled,
          };
        return;
      }
      const id = Number(route.params.id);
      // 地址栏参数无效时直接展示失败态，避免请求不存在的记录。
      if (!Number.isInteger(id) || id <= 0)
        throw new Error(t("modelConfig.feedback.operationFailed"));
      const record =
        id === RERANK_TEXT_ID
          ? admin.value
            ? await getRerankValidationModel()
            : null
          : await getModelConfigDetailApi(id);
      if (!record) throw new Error(t("modelConfig.feedback.operationFailed"));
      const detail = mapModelRecord(record);

      if (active) editingModel.value = detail;
    } catch (error) {
      if (active)
        loadError.value =
          error instanceof Error
            ? error.message
            : t("modelConfig.feedback.operationFailed");
    } finally {
      if (active) loading.value = false;
    }
  },
  { immediate: true },
);

/** 查看返回、取消编辑或保存成功后回到原列表。 */
function handleBack(): void {
  void router.push({ name: "model-config" });
}

/** 将当前模型的表单内容合并到本地目录。 */
async function handleSaveSearchModel(draft: SearchModelDraft): Promise<void> {
  const id = searchModelId.value;
  if (!id || !admin.value || isReadonly.value || submitting.value) return;
  submitting.value = true;
  try {
    await saveLocalModelSearchSettings(
      mergeSearchModel(await getLocalModelSearchSettings(), id, draft),
    );
    handleBack();
    message.success(t("modelConfig.feedback.updated"));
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

/** 沿用原编辑内容保存模型，成功后返回列表。 */
async function handleSaveModel(form: EditModelForm): Promise<void> {
  if (!editingModel.value || isReadonly.value || submitting.value) return;
  submitting.value = true;
  try {
    const input = {
      apiEndpoint: form.endpoint,
      apiKey: form.apiKey,
      labels: form.labels.flatMap((label) =>
        label.code.trim() && label.platformLabelId
          ? [
              {
                outputLabelName: label.code.trim(),
                platformLabelId: label.platformLabelId,
              },
            ]
          : [],
      ),
      modelDesc: form.purpose,
      modelName: form.name,
      selfIterationEnabled: form.supportsIteration,
      selfIterationSupported: editingModel.value.selfIterationSupported,
    };
    if (editingModel.value.key === RERANK_TEXT_ID) {
      if (!admin.value) return;
      await updateRerankValidationModel(input);
    } else await updateModelConfigApi(editingModel.value.key, input);
    handleBack();
    message.success(t("modelConfig.feedback.updated"));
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
  <main class="management-detail-page">
    <a-spin v-if="loading" />
    <a-result v-else-if="loadError" status="error" :title="loadError">
      <template #extra>
        <a-button @click="handleBack">{{
          t("modelConfig.connectModal.cancel")
        }}</a-button>
      </template>
    </a-result>
    <SearchModelForm
      v-else-if="searchModelId && searchModel"
      :key="searchModelId"
      :model-id="searchModelId"
      :initial="searchModel"
      :readonly="isReadonly"
      :submitting="submitting"
      @cancel="handleBack"
      @save="handleSaveSearchModel"
    />
    <EditModelModal
      v-else
      page
      :open="true"
      :model="editingModel"
      :local-replay="editingModel?.key === RERANK_TEXT_ID"
      :readonly="isReadonly"
      :submitting="submitting"
      @update:open="handleBack"
      @submit="handleSaveModel"
    />
  </main>
</template>

<style scoped lang="less">
.management-detail-page {
  height: 100%;
}
</style>
