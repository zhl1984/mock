<script setup lang="ts">
import { computed, ref } from "vue";
import { PlusOutlined, SearchOutlined } from "@ant-design/icons-vue";
import { message, Modal } from "ant-design-vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";

import DmAppTable from "@/components/Table/index.vue";
import type { DmTableColumn } from "@/components/Table/types";
import { PROJECT_TYPE_CATEGORIES } from "@/views/project-management/project-type-options";
import {
  copyLabelTemplateMock,
  createLabelTemplateMock,
  deleteLabelTemplateMock,
  getLabelTemplateMocks,
  type CreateLabelTemplateMockInput,
  type LabelTemplateMock,
} from "./mock-data";
import LabelTemplateCreateModal from "./components/LabelTemplateCreateModal.vue";

const { t } = useI18n();
const router = useRouter();
const keyword = ref("");
const templates = ref(getLabelTemplateMocks());
const createModalOpen = ref(false);

const categoryOptions = PROJECT_TYPE_CATEGORIES.map((category) => ({
  label: category.label,
  value: category.value,
}));
const categoryLabels = new Map(
  PROJECT_TYPE_CATEGORIES.map((category) => [category.value, category.label]),
);
const modelMatchOptions = computed(() => [
  {
    label: t("labelManagement.templateList.modelMatch.yes"),
    value: "yes",
  },
  {
    label: t("labelManagement.templateList.modelMatch.no"),
    value: "no",
  },
]);

const filteredTemplates = computed(() => {
  const normalizedKeyword = keyword.value.trim().toLowerCase();
  if (!normalizedKeyword) return templates.value;
  return templates.value.filter(
    (item) =>
      item.id.toLowerCase().includes(normalizedKeyword) ||
      item.name.toLowerCase().includes(normalizedKeyword),
  );
});

const columns = computed<DmTableColumn<LabelTemplateMock>[]>(() => [
  {
    title: t("labelManagement.templateList.columns.id"),
    dataIndex: "id",
    key: "id",
    width: 140,
  },
  {
    title: t("labelManagement.templateList.columns.name"),
    dataIndex: "name",
    key: "name",
    className: "table-bold-cell",
    width: 280,
  },
  {
    title: t("labelManagement.templateList.columns.category"),
    dataIndex: "category",
    key: "category",
    width: 160,
    dmFilter: { type: "enum", options: categoryOptions },
  },
  {
    title: t("labelManagement.templateList.columns.modelMatched"),
    dataIndex: "modelMatch",
    key: "modelMatched",
    width: 140,
    dmFilter: {
      type: "enum",
      multiple: false,
      options: modelMatchOptions.value,
    },
  },
  {
    title: t("labelManagement.templateList.columns.createdBy"),
    dataIndex: "createdBy",
    key: "createdBy",
    width: 160,
  },
  {
    title: t("labelManagement.templateList.columns.description"),
    dataIndex: "description",
    key: "description",
    width: 260,
    ellipsis: true,
  },
  {
    title: t("labelManagement.templateList.columns.actions"),
    key: "actions",
    className: "table-actions-cell",
    fixed: "right",
    width: 260,
  },
]);

function getCategoryText(record: LabelTemplateMock): string {
  return categoryLabels.get(record.category) ?? record.category;
}

function goCreate(): void {
  createModalOpen.value = true;
}

function goView(record: LabelTemplateMock): void {
  void router.push({
    name: "label-management-detail",
    params: { id: record.id },
  });
}

function goEdit(record: LabelTemplateMock): void {
  void router.push({
    name: "label-management-edit",
    params: { id: record.id },
  });
}

function handleCopy(record: LabelTemplateMock): void {
  const copy = copyLabelTemplateMock(record.id);
  if (!copy) return;
  templates.value = getLabelTemplateMocks();
  goEdit(copy);
}

function handleCreated(input: CreateLabelTemplateMockInput): void {
  createLabelTemplateMock(input);
  templates.value = getLabelTemplateMocks();
  createModalOpen.value = false;
}

function handleDelete(record: LabelTemplateMock): void {
  Modal.confirm({
    title: t("labelManagement.templateList.delete.title"),
    content: t("labelManagement.templateList.delete.confirm", {
      name: record.name,
    }),
    okType: "danger",
    okText: t("labelManagement.templateList.delete.submit"),
    cancelText: t("common.cancel"),
    centered: true,
    onOk: () => {
      if (!deleteLabelTemplateMock(record.id)) return;
      templates.value = getLabelTemplateMocks();
      message.success(t("labelManagement.templateList.delete.success"));
    },
  });
}
</script>

<template>
  <section class="label-template-management">
    <DmAppTable
      :table-title="t('labelManagement.templateList.title')"
      :columns="columns"
      :data-source="filteredTemplates"
      row-key="id"
      mode="client"
    >
      <template #titleTool>
        <div class="label-template-management__tools">
          <a-input
            v-model:value="keyword"
            :placeholder="t('labelManagement.templateList.searchPlaceholder')"
            size="large"
            allow-clear
            class="label-template-management__search"
          >
            <template #prefix><SearchOutlined /></template>
          </a-input>
          <a-button type="primary" size="large" @click="goCreate">
            <template #icon><PlusOutlined /></template>
            {{ t("labelManagement.templateList.actions.create") }}
          </a-button>
        </div>
      </template>
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'name'">
          <div class="label-template-management__name">{{ record.name }}</div>
        </template>
        <template v-else-if="column.key === 'category'">
          {{ getCategoryText(record) }}
        </template>
        <template v-else-if="column.key === 'modelMatched'">
          {{
            t(
              record.modelMatch === "yes"
                ? "labelManagement.templateList.modelMatch.yes"
                : "labelManagement.templateList.modelMatch.no",
            )
          }}
        </template>
        <template v-else-if="column.key === 'description'">
          <span :title="record.description">{{ record.description }}</span>
        </template>
        <template v-else-if="column.key === 'actions'">
          <div class="table-actions">
            <a-button type="link" size="small" @click="goView(record)">
              {{ t("labelManagement.templateList.actions.view") }}
            </a-button>
            <a-button type="link" size="small" @click="goEdit(record)">
              {{ t("labelManagement.templateList.actions.edit") }}
            </a-button>
            <a-button type="link" size="small" @click="handleCopy(record)">
              {{ t("labelManagement.templateList.actions.copy") }}
            </a-button>
            <a-button
              type="link"
              danger
              size="small"
              @click="handleDelete(record)"
            >
              {{ t("labelManagement.templateList.actions.delete") }}
            </a-button>
          </div>
        </template>
      </template>
      <template #emptyText>
        <a-empty :description="t('labelManagement.templateList.empty')" />
      </template>
    </DmAppTable>
    <LabelTemplateCreateModal
      v-model:open="createModalOpen"
      @created="handleCreated"
    />
  </section>
</template>

<style scoped lang="less">
.label-template-management {
  min-width: 0;
  height: 100%;
  padding: 20px;
  border-radius: 8px;
  background-color: var(--dm-bg-container);
}

.label-template-management__tools {
  display: flex;
  align-items: center;
  gap: 12px;
}

.label-template-management__search {
  width: min(384px, 100%);
}

.label-template-management__name {
  overflow-wrap: anywhere;
  color: var(--dm-text);
  font-weight: 600;
}

@media (width <= 768px) {
  .label-template-management__tools {
    align-items: stretch;
    flex-direction: column;
  }

  .label-template-management__search {
    width: 100%;
  }
}
</style>
