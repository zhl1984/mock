<script setup lang="ts">
import { computed, inject, reactive, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import { message, type FormInstance } from "ant-design-vue";
import {
  createScenarioDesignApi,
  getScenarioDesignDetailApi,
  updateScenarioDesignApi,
  type ScenarioDesignInput,
} from "@/api/scenario-design";
import {
  defaultMultimodalSettings,
  loadSearchState,
  saveSettings,
} from "@/api/semantic-search";
import { SCENE_PROMPT_MAX_LENGTH } from "@/api/semantic-search/scene-prompts";
import { useSearchSettingsAccess } from "@/views/search-settings/useSearchSettingsAccess";
import {
  MAIN_LAYOUT_BREADCRUMB,
  type MainLayoutBreadcrumbSetter,
} from "@/constants/inject";

const { t } = useI18n();
const router = useRouter();
const route = useRoute();
const editing = computed(() => route.name === "scenario-edit");
const { admin, role, permissions } = useSearchSettingsAccess();
const setLayoutPath = inject<MainLayoutBreadcrumbSetter>(
  MAIN_LAYOUT_BREADCRUMB,
);
setLayoutPath?.(() => [
  { path: "/scenario-config", title: t("navigation.menus.scenarioConfig") },
  {
    path: route.path,
    title: t(
      editing.value
        ? "scenarioConfig.actions.editScene"
        : "scenarioConfig.actions.create",
    ),
  },
]);

const formRef = ref<FormInstance>();
const draft = reactive<ScenarioDesignInput>({ name: "", description: "" });
const prompt = ref("");
const savedPrompt = ref("");
// Record a newly created ID immediately so retrying a failed prompt save cannot create a duplicate.
const sceneId = ref<number>();
const loading = ref(false);
const loadFailed = ref(false);
const submitting = ref(false);
const rules = computed(() => ({
  name: [
    {
      required: true,
      whitespace: true,
      message: t("scenarioConfig.modal.validation.name"),
    },
  ],
}));

/** 返回列表，取消时不写入当前草稿。 */
function handleBack(): void {
  void router.push({ name: "scenario-config" });
}

/** Load the scene and its existing override from the source used by inference. */
async function loadScene() {
  sceneId.value = editing.value ? Number(route.params.id) : undefined;
  Object.assign(draft, { name: "", description: "" });
  prompt.value = savedPrompt.value = "";
  loadFailed.value = false;
  loading.value = false;
  const id = sceneId.value;
  if (id === undefined) return;
  const currentPath = route.path;
  loading.value = true;
  try {
    const [scene, state] = await Promise.all([
      getScenarioDesignDetailApi(id),
      admin.value ? loadSearchState() : undefined,
    ]);
    if (route.path !== currentPath) return;
    Object.assign(draft, { name: scene.name, description: scene.description });
    prompt.value = savedPrompt.value =
      state?.settings.multimodal?.scenePrompts?.[id] ?? "";
  } catch {
    if (route.path === currentPath) loadFailed.value = true;
  } finally {
    if (route.path === currentPath) loading.value = false;
  }
}

watch(() => route.path, loadScene, { immediate: true });

/** Save the scene, then update only its own prompt override in the active model settings. */
async function handleSubmit(): Promise<void> {
  if (submitting.value || loading.value || loadFailed.value) return;
  submitting.value = true;
  try {
    await formRef.value?.validate();
  } catch {
    // 字段错误由 Ant Design 表单展示，不触发创建请求。
    submitting.value = false;
    return;
  }
  const text = prompt.value.trim();
  const promptChanged = admin.value && text !== savedPrompt.value;
  let sceneSaved = false;
  try {
    // Read the settings before changing the scene so an unreachable service cannot leave a partial first save.
    const settings = promptChanged
      ? (await loadSearchState()).settings
      : undefined;
    const id = sceneId.value;
    if (id === undefined)
      sceneId.value = (await createScenarioDesignApi({ ...draft })).id;
    else await updateScenarioDesignApi(id, { ...draft });
    sceneSaved = true;
    if (settings && sceneId.value !== undefined) {
      const multimodal = settings.multimodal ?? defaultMultimodalSettings;
      const scenePrompts = { ...multimodal.scenePrompts };
      // An empty field removes this scene's override and restores the service default.
      if (text) scenePrompts[sceneId.value] = text;
      else delete scenePrompts[sceneId.value];
      await saveSettings(
        role.value,
        { ...settings, multimodal: { ...multimodal, scenePrompts } },
        permissions.value,
      );
      savedPrompt.value = text;
    }
    message.success(t("scenarioConfig.feedback.saved"));
    handleBack();
  } catch {
    message.error(
      t(
        sceneSaved
          ? "semanticSearch.scenePromptSaveFailed"
          : "scenarioConfig.feedback.saveFailed",
      ),
    );
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <DmAppFormPageShell class="scenario-create-page">
    <a-result
      v-if="loadFailed"
      status="error"
      :title="t('scenarioConfig.feedback.detailFailed')"
    >
      <template #extra
        ><a-button @click="loadScene">{{
          t("scenarioConfig.actions.retry")
        }}</a-button></template
      >
    </a-result>
    <a-spin v-else-if="loading" />
    <a-form
      v-else
      ref="formRef"
      :model="draft"
      :rules="rules"
      class="app-form-page-form"
      layout="vertical"
      autocomplete="off"
    >
      <a-form-item name="name" :label="t('scenarioConfig.table.name')">
        <a-input v-model:value="draft.name" />
      </a-form-item>
      <a-form-item :label="t('semanticSearch.scenePromptLabel')">
        <a-textarea
          v-model:value="prompt"
          :rows="5"
          :maxlength="SCENE_PROMPT_MAX_LENGTH"
          :disabled="!admin || submitting"
        />
      </a-form-item>
      <a-form-item
        name="description"
        :label="t('scenarioConfig.table.description')"
      >
        <a-textarea
          v-model:value="draft.description"
          :rows="1"
          class="app-description-textarea"
        />
      </a-form-item>
    </a-form>
    <template #actions>
      <a-button
        type="primary"
        :loading="submitting"
        :disabled="loading || loadFailed"
        @click="handleSubmit"
        >{{ t("common.confirmAction") }}</a-button
      >
      <a-button :disabled="submitting" @click="handleBack">{{
        t("common.cancel")
      }}</a-button>
    </template>
  </DmAppFormPageShell>
</template>
