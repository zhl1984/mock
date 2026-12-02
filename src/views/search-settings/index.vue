<script setup lang="ts">
import { computed, inject, ref, shallowRef, watch } from "vue";
import { message } from "ant-design-vue";
import {
  getRerankAnnotationSettings,
  listProjectPromptTemplates,
  resolveRerankAnnotationPrompt,
  saveRerankAnnotationSettings,
  type PromptTemplate,
  type RerankAnnotationSettings,
} from "@/api/prompt-templates";
import { loadSearchState, saveSettings } from "@/api/semantic-search";
import {
  MAIN_LAYOUT_BREADCRUMB,
  type MainLayoutBreadcrumbSetter,
} from "@/constants/inject";
import { useUserStore } from "@/stores/user";
import { readSnapshot, writeSnapshot, makeSnapshot } from "./snapshot";
import { useSearchText } from "@/views/semantic-search/useText";
import { useSearchSettingsAccess } from "./useSearchSettingsAccess";
import { applySearchParameters, type SearchParameters } from "./parameters";

const { tr } = useSearchText();
const { admin, role, permissions } = useSearchSettingsAccess();
inject<MainLayoutBreadcrumbSetter>(MAIN_LAYOUT_BREADCRUMB)?.(() => [
  { path: "/scene-search", title: tr("title") },
  { path: "/search-settings", title: tr("searchConfiguration") },
]);
const user = useUserStore();
const merchant = computed(() => user.user?.merchantId ?? "single-merchant");
const snapshot = shallowRef(readSnapshot(merchant.value));
const annotation = ref<RerankAnnotationSettings>({
  ...snapshot.value.annotation,
});
const templates = shallowRef<PromptTemplate[]>([]);
const templateOptions = computed(() =>
  templates.value.map(({ id, name }) => ({ value: id, label: name })),
);
const draft = ref<SearchParameters>({ ...snapshot.value.parameters });
const limitOptions = [20, 50, 100].map((value) => ({
  value,
  label: String(value),
}));
const templatesLoading = ref(false);
const saving = ref(false);
const vectorEnabled = computed(() => snapshot.value.vectorEnabled);
const rerankEnabled = computed(() => snapshot.value.rerankEnabled);
const vectorDisabled = computed(
  () => !admin.value || !vectorEnabled.value || saving.value,
);
const rerankDisabled = computed(
  () => !admin.value || !rerankEnabled.value || saving.value,
);
const canSave = computed(
  () => admin.value && (vectorEnabled.value || rerankEnabled.value),
);

/** 同步数字输入项，将清空状态统一保存为 null。 */
function handleNumberDraftChange(
  field: "historyDays" | "threshold" | "rerankThreshold",
  value: string | number | null,
): void {
  draft.value[field] = typeof value === "number" ? value : null;
}

/** Reset only the draft; neither entry nor reset reads from the network. */
function reset() {
  snapshot.value = readSnapshot(merchant.value);
  draft.value = { ...snapshot.value.parameters };
  annotation.value = { ...snapshot.value.annotation };
}

watch(merchant, () => {
  templates.value = [];
  reset();
});

/** Load the choices only when the template selector is opened. */
async function handleTemplateDropdown(open: boolean) {
  if (!open || templatesLoading.value) return;
  const scope = merchant.value;
  templatesLoading.value = true;
  try {
    const options = await listProjectPromptTemplates();
    if (scope === merchant.value) templates.value = options;
  } catch {
    if (scope === merchant.value) message.error(tr("loadFailed"));
  } finally {
    templatesLoading.value = false;
  }
}

/** Refresh service switches before saving so disabled parameters are preserved. */
async function save() {
  if (!canSave.value || saving.value) return;
  const scope = merchant.value;
  const submitted = { ...draft.value };
  const annotationDraft = { ...annotation.value };
  saving.value = true;
  try {
    const latest = (await loadSearchState()).settings;
    if (scope !== merchant.value || !admin.value) return;
    // Merge only edited fields so first-entry defaults do not overwrite server values.
    const baseline = snapshot.value.parameters;
    const current = makeSnapshot(latest, { enabled: false }).parameters;
    const next = applySearchParameters(latest, {
      threshold:
        submitted.threshold !== baseline.threshold
          ? submitted.threshold
          : current.threshold,
      historyDays:
        submitted.historyDays !== baseline.historyDays
          ? submitted.historyDays
          : current.historyDays,
      suppress:
        submitted.suppress !== baseline.suppress
          ? submitted.suppress
          : current.suppress,
      rerankThreshold:
        submitted.rerankThreshold !== baseline.rerankThreshold
          ? submitted.rerankThreshold
          : current.rerankThreshold,
      rerankLimit:
        submitted.rerankLimit !== baseline.rerankLimit
          ? submitted.rerankLimit
          : current.rerankLimit,
    });
    if (
      !next ||
      (latest.vectorEnabled === false && !latest.reranker?.enabled)
    ) {
      message.warning(tr("searchConfigurationInvalid"));
      return;
    }
    const annotationChanged =
      latest.reranker?.enabled === true &&
      (annotationDraft.enabled !== snapshot.value.annotation.enabled ||
        annotationDraft.templateId !== snapshot.value.annotation.templateId);
    const savedAnnotation = annotationChanged
      ? annotationDraft
      : await getRerankAnnotationSettings();
    if (scope !== merchant.value || !admin.value) return;
    if (annotationChanged && savedAnnotation.enabled) {
      resolveRerankAnnotationPrompt(
        savedAnnotation,
        await listProjectPromptTemplates(),
      );
    }
    if (scope !== merchant.value || !admin.value) return;
    await saveSettings(role.value, next, permissions.value);
    if (scope !== merchant.value || !admin.value) return;
    if (latest.reranker?.enabled && savedAnnotation === annotationDraft)
      await saveRerankAnnotationSettings(savedAnnotation);
    const saved = makeSnapshot(next, savedAnnotation);
    writeSnapshot(scope, saved);
    if (scope !== merchant.value) return;
    snapshot.value = saved;
    draft.value = { ...saved.parameters };
    annotation.value = { ...saved.annotation };
    message.success(tr("saved"));
  } catch (error) {
    if (scope === merchant.value)
      message.error(error instanceof Error ? error.message : tr("failed"));
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <DmAppFormPageShell>
    <a-form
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
            :loading="templatesLoading"
            :placeholder="tr('scenePromptSelect')"
            :aria-label="tr('scenePromptLabel')"
            :disabled="rerankDisabled"
            size="large"
            @dropdown-visible-change="handleTemplateDropdown"
          />
        </a-form-item>
      </div>
    </a-form>
    <template #actions>
      <a-button
        type="primary"
        :loading="saving"
        :disabled="!canSave"
        @click="save"
        >{{ tr("saveConfig") }}</a-button
      >
      <a-button :disabled="saving" @click="reset">{{ tr("reset") }}</a-button>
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
