<script setup lang="ts">
import { computed, inject, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import { message, type FormInstance } from "ant-design-vue";
import { generateDataset, type InheritanceInput } from "@/api/semantic-search";
import { useSemanticSearchStore } from "@/stores/semantic-search";
import { useDatasetStore } from "@/stores/dataset";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
import { useSearchText } from "@/views/semantic-search/useText";
import AnnotationInheritance from "@/views/semantic-search/components/AnnotationInheritance.vue";
const { tr } = useSearchText();
const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const store = useSemanticSearchStore();
const datasets = useDatasetStore();
const setBreadcrumb = inject(MAIN_LAYOUT_BREADCRUMB);
const name = ref("");
const description = ref("");
const scenes = ref<number[]>([]);
const saving = ref(false);
const loading = ref(true);
const formRef = ref<FormInstance>();
const inheritanceReady = ref(true);
const inherit = ref<InheritanceInput>({
  enabled: false,
  templateId: "",
  projectIds: [],
  choices: {},
});
const ids = computed(() =>
  typeof route.query.samples === "string"
    ? [...new Set(route.query.samples.split(",").filter(Boolean))]
    : [],
);
const sceneOptions = computed(() =>
  store.scenes.map((s) => ({ value: s.id, label: s.name })),
);
/** 校验当前成员及名称，继承冲突未决时不提交；可空场景不作为拦截条件。 */
async function handleSubmit() {
  if (saving.value || loading.value || !ids.value.length) return;
  try {
    await formRef.value?.validate();
  } catch {
    return;
  }
  // 异步表单校验期间的连续点击也只允许一次提交。
  if (saving.value) return;
  if (!inheritanceReady.value) {
    message.warning(tr("inheritIncomplete"));
    return;
  }
  saving.value = true;
  try {
    const item = await generateDataset({
      sampleIds: [...ids.value],
      name: name.value,
      description: description.value,
      sceneIds: [...scenes.value],
      ...inherit.value,
      projectIds: [...inherit.value.projectIds],
      choices: { ...inherit.value.choices },
    });
    await store.refresh();
    await datasets
      .refresh()
      .catch(() => message.warning(tr("realDatasetUnavailable")));
    message.success(tr("generateSuccess"));
    void router.push(`/dataset-management/${item.id}`);
  } catch (error) {
    message.error(error instanceof Error ? error.message : tr("failed"));
  } finally {
    saving.value = false;
  }
}
onMounted(() => {
  setBreadcrumb?.(() => [
    { path: "/scene-search", title: tr("title") },
    { path: "/semantic-candidates", title: tr("candidates") },
    { path: route.fullPath, title: tr("generate") },
  ]);
  void store
    .refresh()
    .catch(() => message.error(tr("loadFailed")))
    .finally(() => {
      loading.value = false;
    });
});
</script>
<template>
  <main class="candidate-dataset-create">
    <DmAppFormPageShell>
      <div class="m-b-24">
        <h1 class="font-xl font-bold m-0">{{ tr("generate") }}</h1>
        <p class="cdc-muted m-t-8">
          {{ tr("generateCount", { count: ids.length }) }}
        </p>
      </div>
      <a-alert
        v-if="!ids.length"
        type="warning"
        :message="tr('noSelection')"
        class="m-b-20"
      />
      <a-form
        ref="formRef"
        class="app-form-page-form"
        layout="vertical"
        :model="{ name }"
        :disabled="saving || loading"
      >
        <a-form-item
          name="name"
          :label="tr('name')"
          :rules="[
            {
              required: true,
              whitespace: true,
              message: tr('namePlaceholder'),
            },
          ]"
          required
          ><a-input
            v-model:value="name"
            :placeholder="tr('namePlaceholder')"
            :maxlength="255"
        /></a-form-item>
        <a-form-item :label="tr('targetScenes')" :extra="tr('sceneOptional')"
          ><a-select
            v-model:value="scenes"
            mode="multiple"
            :options="sceneOptions"
            :placeholder="tr('selectScene')"
        /></a-form-item>
        <a-form-item :label="tr('description')"
          ><a-textarea
            v-model:value="description"
            class="app-description-textarea"
            :rows="1"
            :placeholder="tr('descriptionPlaceholder')"
        /></a-form-item>
        <AnnotationInheritance
          v-model="inherit"
          :ids="ids"
          :disabled="saving || loading"
          @ready-change="inheritanceReady = $event"
        />
      </a-form>
      <p class="cdc-muted font-xs m-t-16 m-b-0">{{ tr("reuseHint") }}</p>
      <template #actions
        ><a-button
          type="primary"
          :disabled="!ids.length || loading || !inheritanceReady"
          :loading="saving"
          @click="handleSubmit"
          >{{ t("common.confirmAction") }}</a-button
        ><a-button
          :disabled="saving"
          @click="router.push('/semantic-candidates')"
          >{{ t("common.cancel") }}</a-button
        ></template
      >
    </DmAppFormPageShell>
  </main>
</template>
<style scoped>
.candidate-dataset-create {
  height: 100%;
}
.cdc-muted {
  color: var(--dm-text-3);
}
.candidate-dataset-create :deep(.annotation-inheritance) {
  width: 400px;
  max-width: 100%;
}
</style>
