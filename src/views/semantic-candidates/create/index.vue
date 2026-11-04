<script setup lang="ts">
import { computed, inject, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import { message } from "ant-design-vue";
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
/** 二级表单只负责所选成员的生成，不自动选择候选池全部图片。 */
async function handleSubmit() {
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
  void store.refresh().catch(() => message.error(tr("loadFailed")));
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
      <a-form class="app-form-page-form" layout="vertical">
        <a-form-item :label="tr('name')" required
          ><a-input
            v-model:value="name"
            :placeholder="tr('namePlaceholder')"
            :maxlength="255"
        /></a-form-item>
        <a-form-item :label="tr('targetScenes')" required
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
        <AnnotationInheritance v-model="inherit" :ids="ids" />
      </a-form>
      <h2 class="font-md m-t-24">{{ tr("preview") }}</h2>
      <a-tag color="blue">{{
        tr("generateCount", { count: ids.length })
      }}</a-tag
      ><a-tag>{{ tr("reuse") }}</a-tag>
      <template #actions
        ><a-button
          type="primary"
          :disabled="!ids.length"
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
  width: min(600px, 100%);
}
</style>
