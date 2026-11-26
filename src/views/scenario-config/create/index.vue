<script setup lang="ts">
import { computed, inject, reactive, ref, shallowRef, watch } from "vue";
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
  loadScenePromptLibrary,
  saveScenePromptBinding,
  type PromptTemplate,
} from "@/api/prompt-templates";
import {
  MAIN_LAYOUT_BREADCRUMB,
  type MainLayoutBreadcrumbSetter,
} from "@/constants/inject";

const { t } = useI18n();
const router = useRouter();
const route = useRoute();
const editing = computed(() => route.name === "scenario-edit");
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
const templateId = ref<string>();
const templates = shallowRef<PromptTemplate[]>([]);
const templateOptions = computed(() =>
  templates.value.map((item) => ({ value: item.id, label: item.name })),
);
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

/** Load the scene and migrate its merchant's legacy bindings before editing. */
async function loadScene() {
  sceneId.value = editing.value ? Number(route.params.id) : undefined;
  Object.assign(draft, { name: "", description: "" });
  templateId.value = undefined;
  templates.value = [];
  loadFailed.value = false;
  const id = sceneId.value;
  const currentPath = route.path;
  loading.value = true;
  try {
    const [scene, library] = await Promise.all([
      id === undefined ? undefined : getScenarioDesignDetailApi(id),
      loadScenePromptLibrary(),
    ]);
    if (route.path !== currentPath) return;
    if (scene)
      Object.assign(draft, {
        name: scene.name,
        description: scene.description,
      });
    templates.value = library.templates;
    if (id !== undefined) templateId.value = library.sceneBindings[id];
  } catch {
    if (route.path === currentPath) loadFailed.value = true;
  } finally {
    if (route.path === currentPath) loading.value = false;
  }
}

watch(() => route.path, loadScene, { immediate: true });

/** Save scene fields and its binding; a retry after partial creation reuses the saved ID. */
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
  let sceneSaved = false;
  try {
    const id = sceneId.value;
    if (id === undefined)
      sceneId.value = (await createScenarioDesignApi({ ...draft })).id;
    else await updateScenarioDesignApi(id, { ...draft });
    sceneSaved = true;
    if (sceneId.value !== undefined)
      await saveScenePromptBinding(sceneId.value, templateId.value);
    message.success(t("scenarioConfig.feedback.saved"));
    handleBack();
  } catch (cause) {
    message.error(
      sceneSaved && cause instanceof Error
        ? cause.message
        : t(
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
      <a-form-item :label="t('semanticSearch.scenePromptLink')">
        <a-select
          v-model:value="templateId"
          :options="templateOptions"
          :placeholder="t('semanticSearch.scenePromptSelect')"
          :aria-label="t('semanticSearch.scenePromptLink')"
          :disabled="submitting"
          allow-clear
          show-search
          option-filter-prop="label"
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
