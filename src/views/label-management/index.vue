<script setup lang="ts">
import { computed, ref, shallowRef } from "vue";
import { PlusOutlined, SearchOutlined } from "@ant-design/icons-vue";
import { message, Modal } from "ant-design-vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";

import DmAppTable from "@/components/Table/index.vue";
import type { DmTableColumn } from "@/components/Table/types";
import { PROJECT_TYPE_CATEGORIES } from "@/views/project-management/project-type-options";
import {
  copyLabelTemplateMock,
  deleteLabelTemplateMock,
  getLabelTemplateMocks,
  type LabelTemplateMock,
} from "./mock-data";

const { t } = useI18n();
const router = useRouter();
const keyword = ref("");
const templates = shallowRef<LabelTemplateMock[]>([]);
const loading = ref(false);
const loadFailed = ref(false);
/** 加载错误保留存储原值，阻止默认列表掩盖损坏数据。 */
async function handleReload(): Promise<void> {
  loading.value = true;
  try {
    templates.value = await getLabelTemplateMocks();
    loadFailed.value = false;
  } catch {
    loadFailed.value = true;
  } finally {
    loading.value = false;
  }
}
void handleReload();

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
    width: 220,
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

/** 进入独立新建页，避免在列表中保留未提交表单。 */
function goCreate(): void {
  void router.push({ name: "label-management-create" });
}

function goEdit(record: LabelTemplateMock): void {
  void router.push({
    name: "label-management-edit",
    params: { id: record.id },
  });
}

/** 复制成功后进入编辑；存储失败保留当前列表并提示重试。 */
async function handleCopy(record: LabelTemplateMock): Promise<void> {
  if (loading.value) return;
  loading.value = true;
  try {
    const copy = await copyLabelTemplateMock(record.id);
    if (!copy) return;
    templates.value = await getLabelTemplateMocks();
    goEdit(copy);
  } catch {
    message.error(t("common.mockSaveFailed"));
  } finally {
    loading.value = false;
  }
}

/** 确认后持久化删除结果，存储失败不移除当前列表记录。 */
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
    onOk: async () => {
      if (loading.value) return;
      loading.value = true;
      try {
        if (!(await deleteLabelTemplateMock(record.id))) return;
        templates.value = await getLabelTemplateMocks();
        message.success(t("labelManagement.templateList.delete.success"));
      } catch {
        message.error(t("common.mockSaveFailed"));
      } finally {
        loading.value = false;
      }
    },
  });
}
</script>

<template>
  <section class="label-template-management management-list-card">
    <template v-if="loadFailed">
      <p role="alert">{{ t("common.mockLoadFailed") }}</p>
      <a-button @click="handleReload">{{ t("common.mockReload") }}</a-button>
    </template>
    <DmAppTable
      v-else
      :table-title="t('labelManagement.templateList.title')"
      :columns="columns"
      :data-source="filteredTemplates"
      :pagination-reset-key="keyword"
      :loading="loading"
      row-key="id"
      mode="client"
    >
      <template #titleTool>
        <a-input
          v-model:value="keyword"
          :placeholder="t('labelManagement.templateList.searchPlaceholder')"
          size="large"
          allow-clear
          class="label-template-management__search management-list-search"
        >
          <template #prefix><SearchOutlined /></template>
        </a-input>
        <a-button type="primary" size="large" @click="goCreate">
          <template #icon><PlusOutlined /></template>
          {{ t("labelManagement.templateList.actions.create") }}
        </a-button>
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
