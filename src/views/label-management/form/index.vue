<script setup lang="ts">
import { computed, inject, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";

import {
  MAIN_LAYOUT_BREADCRUMB,
  type MainLayoutBreadcrumbSetter,
} from "@/constants/inject";
import { PROJECT_TYPE_CATEGORIES } from "@/views/project-management/project-type-options";
import { getLabelTemplateMock } from "../mock-data";
import LabelTemplateEditor from "../components/LabelTemplateEditor.vue";

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const setLayoutPath = inject<MainLayoutBreadcrumbSetter>(
  MAIN_LAYOUT_BREADCRUMB,
);

const mode = computed(() => {
  if (route.name === "label-management-edit") return "edit";
  return "view";
});
const pageTitleKey = computed(
  () => `labelManagement.templateForm.title.${mode.value}`,
);
const template = computed(() =>
  getLabelTemplateMock(String(route.params.id ?? "")),
);
const categoryName = computed(() => {
  const category = template.value?.category;
  return (
    PROJECT_TYPE_CATEGORIES.find((item) => item.value === category)?.label ??
    t("labelManagement.templateForm.pending")
  );
});

function handleBack(): void {
  void router.push({ name: "label-management" });
}

watch(
  () => route.fullPath,
  () => {
    setLayoutPath?.(() => [
      {
        path: "/label-management",
        title: t("navigation.menus.labelManagement"),
      },
      { path: route.fullPath, title: t(pageTitleKey.value) },
    ]);
  },
  { immediate: true },
);
</script>

<template>
  <LabelTemplateEditor
    v-if="mode === 'edit'"
    :key="String(route.params.id ?? '')"
    :template-id="String(route.params.id ?? '')"
    @close="handleBack"
  />
  <main v-else class="label-template-form-page">
    <a-card :bordered="false" class="label-template-form-card">
      <header class="label-template-form-header">
        <h1>{{ t(pageTitleKey) }}</h1>
        <a-button @click="handleBack">{{ t("common.backToList") }}</a-button>
      </header>

      <section class="label-template-form-section">
        <h2>{{ t("labelManagement.templateForm.basicInfo") }}</h2>
        <dl class="label-template-form-grid">
          <div>
            <dt>{{ t("labelManagement.templateList.columns.id") }}</dt>
            <dd>
              {{ template?.id ?? t("labelManagement.templateForm.pending") }}
            </dd>
          </div>
          <div>
            <dt>{{ t("labelManagement.templateList.columns.name") }}</dt>
            <dd>
              {{ template?.name ?? t("labelManagement.templateForm.pending") }}
            </dd>
          </div>
          <div>
            <dt>{{ t("labelManagement.templateList.columns.category") }}</dt>
            <dd>{{ categoryName }}</dd>
          </div>
          <div>
            <dt>{{ t("labelManagement.templateList.columns.createdBy") }}</dt>
            <dd>
              {{
                template?.createdBy ?? t("labelManagement.templateForm.pending")
              }}
            </dd>
          </div>
          <div class="label-template-form-grid-wide">
            <dt>{{ t("labelManagement.templateList.columns.description") }}</dt>
            <dd>
              {{
                template?.description ??
                t("labelManagement.templateForm.pending")
              }}
            </dd>
          </div>
        </dl>
      </section>

      <section class="label-template-building">
        <h2>{{ t("labelManagement.templateForm.building") }}</h2>
      </section>
    </a-card>
  </main>
</template>

<style scoped lang="less">
.label-template-form-page {
  width: 100%;
  min-width: 0;
  height: 100%;
  overflow: auto;
}

.label-template-form-card {
  min-height: 100%;
  border: 0;
  border-radius: 8px;
  box-shadow: none;
}

.label-template-form-card :deep(.ant-card-body) {
  padding: 28px 32px 32px;
}

.label-template-form-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 28px;
}

.label-template-form-header h1,
.label-template-form-section h2,
.label-template-building h2 {
  margin: 0;
  color: var(--dm-text);
}

.label-template-form-header h1 {
  font-size: 20px;
}

.label-template-form-section h2 {
  margin-bottom: 20px;
  font-size: 16px;
}

.label-template-form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 24px 48px;
  margin: 0;
}

.label-template-form-grid > div {
  min-width: 0;
}

.label-template-form-grid-wide {
  grid-column: 1 / -1;
}

.label-template-form-grid dt {
  margin-bottom: 8px;
  color: var(--dm-text-3);
}

.label-template-form-grid dd {
  margin: 0;
  color: var(--dm-text);
}

.label-template-building {
  display: grid;
  min-height: 240px;
  margin-top: 32px;
  place-items: center;
  border-top: 1px solid var(--dm-border-2);
}

.label-template-building h2 {
  color: var(--dm-text-3);
  font-size: 18px;
  font-weight: 500;
}

@media (width <= 768px) {
  .label-template-form-card :deep(.ant-card-body) {
    padding: 20px;
  }

  .label-template-form-grid {
    grid-template-columns: 1fr;
  }
}
</style>
