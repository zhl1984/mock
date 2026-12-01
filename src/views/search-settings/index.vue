<script setup lang="ts">
import { computed, inject, onMounted, ref, shallowRef } from "vue";
import { message } from "ant-design-vue";
import {
  getRerankAnnotationSettings,
  listProjectPromptTemplates,
  resolveRerankAnnotationPrompt,
  saveRerankAnnotationSettings,
  type PromptTemplate,
  type RerankAnnotationSettings,
} from "@/api/prompt-templates";
import {
  loadSearchState,
  saveSettings,
  type SearchSettings,
} from "@/api/semantic-search";
import {
  MAIN_LAYOUT_BREADCRUMB,
  type MainLayoutBreadcrumbSetter,
} from "@/constants/inject";
import { useSearchText } from "@/views/semantic-search/useText";
import { useSearchSettingsAccess } from "./useSearchSettingsAccess";
import { applySearchParameters, type SearchParameters } from "./parameters";

const { tr } = useSearchText();
const { admin, role, permissions } = useSearchSettingsAccess();
inject<MainLayoutBreadcrumbSetter>(MAIN_LAYOUT_BREADCRUMB)?.(() => [
  { path: "/scene-search", title: tr("title") },
  { path: "/search-settings", title: tr("searchConfiguration") },
]);
const settings = shallowRef<SearchSettings>();
const annotation = ref<RerankAnnotationSettings>({ enabled: false });
const templates = shallowRef<PromptTemplate[]>([]);
const templateOptions = computed(() =>
  templates.value.map(({ id, name }) => ({ value: id, label: name })),
);
const draft = ref<SearchParameters>({
  threshold: null,
  historyDays: null,
  suppress: false,
  rerankThreshold: null,
  rerankLimit: 50,
});
const limitOptions = [20, 50, 100].map((value) => ({
  value,
  label: String(value),
}));
const loading = ref(false);
const failed = ref(false);
const saving = ref(false);
const vectorEnabled = computed(() => settings.value?.vectorEnabled !== false);
const rerankEnabled = computed(
  () => settings.value?.reranker?.enabled === true,
);
const vectorDisabled = computed(
  () => !admin.value || !vectorEnabled.value || saving.value,
);
const rerankDisabled = computed(
  () => !admin.value || !rerankEnabled.value || saving.value,
);
const canSave = computed(
  () =>
    !!settings.value &&
    admin.value &&
    (vectorEnabled.value || rerankEnabled.value),
);

/** 同步数字输入项，将清空状态统一保存为 null。 */
function handleNumberDraftChange(
  field: "historyDays" | "threshold" | "rerankThreshold",
  value: string | number | null,
): void {
  draft.value[field] = typeof value === "number" ? value : null;
}

/** Load saved values, including values retained while a model is disabled. */
async function load() {
  loading.value = true;
  failed.value = false;
  try {
    const [state, savedAnnotation, availableTemplates] = await Promise.all([
      loadSearchState(),
      getRerankAnnotationSettings(),
      listProjectPromptTemplates(),
    ]);
    const result = state.settings;
    settings.value = result;
    annotation.value = savedAnnotation;
    templates.value = availableTemplates;
    draft.value = {
      threshold: result.threshold,
      historyDays: result.historyDays,
      suppress: result.suppress ?? false,
      rerankThreshold: result.reranker?.threshold ?? 0.5,
      rerankLimit: result.rerankLimit ?? 50,
    };
  } catch {
    failed.value = true;
  } finally {
    loading.value = false;
  }
}

/** Recheck toggles before saving so a stale form cannot overwrite disabled parameters. */
async function save() {
  if (!canSave.value || saving.value || loading.value) return;
  saving.value = true;
  try {
    const latest = (await loadSearchState()).settings;
    const next = applySearchParameters(latest, draft.value);
    settings.value = latest;
    if (!canSave.value) return;
    if (!next) {
      message.warning(tr("searchConfigurationInvalid"));
      return;
    }
    if (latest.reranker?.enabled)
      resolveRerankAnnotationPrompt(
        annotation.value,
        await listProjectPromptTemplates(),
      );
    await saveSettings(role.value, next, permissions.value);
    if (latest.reranker?.enabled)
      await saveRerankAnnotationSettings(annotation.value);
    await load();
    message.success(tr("saved"));
  } catch (error) {
    message.error(error instanceof Error ? error.message : tr("failed"));
  } finally {
    saving.value = false;
  }
}

onMounted(load);
</script>

<template>
  <DmAppFormPageShell>
    <a-spin :spinning="loading">
      <a-result v-if="failed" status="error" :title="tr('loadFailed')">
        <template #extra
          ><a-button @click="load">{{ tr("retry") }}</a-button></template
        >
      </a-result>
      <a-form
        v-else-if="settings"
        class="app-form-page-form"
        layout="vertical"
        style="width: min(816px, 100%)"
      >
        <div class="sset-group">
          <h2 class="sset-group-title font-md font-bold m-b-12">
            {{ tr("history") }}
          </h2>
          <a-form-item :label="tr('retention')" :required="vectorEnabled">
            <a-input-number
              :value="draft.historyDays ?? undefined"
              class="sset-number"
              size="large"
              :min="1"
              :max="3650"
              :precision="0"
              :disabled="vectorDisabled"
              :aria-label="tr('retention')"
              @update:value="handleNumberDraftChange('historyDays', $event)"
            />
          </a-form-item>
        </div>
        <div class="sset-group sset-group--paired">
          <h2 class="sset-group-title font-md font-bold m-b-12">
            {{ tr("vectorSearch") }}
          </h2>
          <a-form-item :label="tr('vectorScore')" :required="vectorEnabled">
            <a-input-number
              :value="draft.threshold ?? undefined"
              class="sset-number"
              size="large"
              :min="0"
              :max="1"
              :step="0.05"
              :precision="2"
              :disabled="vectorDisabled"
              :aria-label="tr('vectorScore')"
              @update:value="handleNumberDraftChange('threshold', $event)"
            />
          </a-form-item>
          <a-form-item class="sset-switch" :label="tr('suppress')">
            <a-switch
              v-model:checked="draft.suppress"
              :disabled="vectorDisabled"
              :aria-label="tr('suppress')"
            />
          </a-form-item>
        </div>
        <div class="sset-group sset-group--paired">
          <h2 class="sset-group-title font-md font-bold m-b-12">
            {{ tr("rerank") }}
          </h2>
          <a-form-item :label="tr('rerankThreshold')" :required="rerankEnabled">
            <a-input-number
              :value="draft.rerankThreshold ?? undefined"
              class="sset-number"
              size="large"
              :min="0"
              :max="1"
              :step="0.05"
              :precision="2"
              :disabled="rerankDisabled"
              :aria-label="tr('rerankThreshold')"
              @update:value="handleNumberDraftChange('rerankThreshold', $event)"
            />
          </a-form-item>
          <a-form-item :label="tr('rerankLimit')" :required="rerankEnabled">
            <a-select
              v-model:value="draft.rerankLimit"
              :options="limitOptions"
              size="large"
              :disabled="rerankDisabled"
              :aria-label="tr('rerankLimit')"
            />
          </a-form-item>
          <a-form-item class="sset-switch" :label="tr('rerankAnnotation')">
            <a-switch
              v-model:checked="annotation.enabled"
              :disabled="rerankDisabled"
              :aria-label="tr('rerankAnnotation')"
            />
          </a-form-item>
          <a-form-item
            v-if="annotation.enabled"
            :label="tr('scenePromptLabel')"
            required
          >
            <a-select
              v-model:value="annotation.templateId"
              :options="templateOptions"
              :placeholder="tr('scenePromptSelect')"
              :aria-label="tr('scenePromptLabel')"
              :disabled="rerankDisabled"
              size="large"
            />
          </a-form-item>
        </div>
      </a-form>
    </a-spin>
    <template #actions>
      <a-button
        type="primary"
        :loading="saving"
        :disabled="!canSave || failed || loading"
        @click="save"
        >{{ tr("saveConfig") }}</a-button
      >
      <a-button :disabled="loading || saving" @click="load">{{
        tr("reset")
      }}</a-button>
    </template>
  </DmAppFormPageShell>
</template>

<style scoped>
.sset-group + .sset-group {
  padding-top: 20px;
}
.sset-group--paired {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  column-gap: 16px;
}
.sset-group-title {
  grid-column: 1 / -1;
}
.sset-switch :deep(.ant-form-item-control-input) {
  min-height: 40px;
}
.sset-number {
  width: 100%;
}
</style>
