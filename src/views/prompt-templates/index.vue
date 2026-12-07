<script setup lang="ts">
import { computed, onMounted, ref, shallowRef } from "vue";
import { PlusOutlined, SearchOutlined } from "@ant-design/icons-vue";
import { message, Modal } from "ant-design-vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import DmAppTable from "@/components/Table/index.vue";
import type { DmTableColumn } from "@/components/Table/types";
import {
  copyPromptTemplate,
  deletePromptTemplate,
  listPromptTemplates,
  promptTemplateTypes,
  type PromptTemplate,
} from "@/api/prompt-templates";
import { formatDateTime } from "@/utils/format";

type PromptTemplateRow = PromptTemplate & {
  createdAtDisplay: string;
  typesDisplay: string;
};

const { t } = useI18n();
const router = useRouter();
const templates = shallowRef<PromptTemplate[]>([]);
const keyword = ref("");
const loading = ref(true);
const failed = ref(false);
const copyingId = ref<string>();
const filtered = computed(() => {
  const name = keyword.value.trim().toLowerCase();
  return templates.value
    .filter((item) => item.name.toLowerCase().includes(name))
    .map((item) => ({
      ...item,
      createdAtDisplay: item.createdAt ? formatDateTime(item.createdAt) : "-",
      typesDisplay:
        item.types
          ?.map((type) => t(`promptTemplates.types.${type}`))
          .join("、") ?? "",
    }));
});
const columns = computed<DmTableColumn<PromptTemplateRow>[]>(() => [
  {
    title: t("promptTemplates.id"),
    dataIndex: "id",
    key: "id",
    width: 180,
    ellipsis: true,
  },
  {
    title: t("promptTemplates.name"),
    dataIndex: "name",
    key: "name",
    className: "table-bold-cell",
  },
  {
    title: t("promptTemplates.type"),
    dataIndex: "types",
    key: "types",
    width: 220,
    ellipsis: true,
    customRender: ({ record }) => record.typesDisplay,
    dmFilter: {
      type: "enum",
      options: promptTemplateTypes.map((value) => ({
        value,
        label: t(`promptTemplates.types.${value}`),
      })),
    },
  },
  {
    title: t("promptTemplates.description"),
    dataIndex: "description",
    key: "description",
    ellipsis: true,
  },
  {
    title: t("promptTemplates.createdAt"),
    dataIndex: "createdAt",
    key: "createdAt",
    width: 180,
    customRender: ({ record }) => record.createdAtDisplay,
  },
  {
    title: t("promptTemplates.createdBy"),
    dataIndex: "createdBy",
    key: "createdBy",
    width: 120,
    ellipsis: true,
  },
  {
    title: t("promptTemplates.actions"),
    key: "actions",
    fixed: "right",
    className: "table-actions-cell",
    width: 248,
  },
]);

/** Keep storage read errors distinct from an empty list. */
async function load(): Promise<void> {
  loading.value = true;
  failed.value = false;
  try {
    templates.value = await listPromptTemplates();
  } catch {
    failed.value = true;
  } finally {
    loading.value = false;
  }
}

/** Navigate to the named template form mode. */
function openForm(mode: "create" | "detail" | "edit", id?: string): void {
  void router.push({
    name: `prompt-templates-${mode}`,
    params: id ? { id } : {},
  });
}

/** Save a separate template before adding it to the list. */
async function handleCopy(id: string): Promise<void> {
  // Serialize copies so repeated clicks cannot race over the same name.
  if (copyingId.value) return;
  copyingId.value = id;
  try {
    const copy = await copyPromptTemplate(id);
    templates.value = [copy, ...templates.value];
    message.success(t("promptTemplates.copied"));
  } catch (error) {
    message.error(
      error instanceof Error ? error.message : t("common.mockSaveFailed"),
    );
  } finally {
    copyingId.value = undefined;
  }
}

/** Remove the template only after the user confirms its name. */
function confirmDelete(record: PromptTemplate): void {
  Modal.confirm({
    title: t("promptTemplates.deleteTitle"),
    content: t("promptTemplates.deleteContent", { name: record.name }),
    centered: true,
    okType: "danger",
    okText: t("promptTemplates.delete"),
    cancelText: t("common.cancel"),
    async onOk() {
      try {
        await deletePromptTemplate(record.id);
        await load();
        message.success(t("promptTemplates.deleted"));
      } catch (error) {
        message.error(
          error instanceof Error ? error.message : t("common.mockSaveFailed"),
        );
        throw error;
      }
    },
  });
}
onMounted(load);
</script>

<template>
  <section class="prompt-template-list management-list-card pd-20">
    <a-alert
      v-if="failed"
      type="error"
      show-icon
      :message="t('common.mockLoadFailed')"
    >
      <template #action>
        <a-button @click="load">{{ t("common.mockReload") }}</a-button>
      </template>
    </a-alert>
    <DmAppTable
      v-else
      row-key="id"
      mode="client"
      :table-title="t('promptTemplates.title')"
      :columns="columns"
      :data-source="filtered"
      :pagination-reset-key="keyword"
      :loading="loading"
    >
      <template #titleTool>
        <a-input
          v-model:value="keyword"
          class="management-list-search"
          size="large"
          allow-clear
          :placeholder="t('promptTemplates.search')"
          :aria-label="t('promptTemplates.search')"
        >
          <template #prefix><SearchOutlined /></template>
        </a-input>
        <a-button type="primary" size="large" @click="openForm('create')">
          <template #icon><PlusOutlined /></template>
          {{ t("promptTemplates.createButton") }}
        </a-button>
      </template>
      <template #bodyCell="{ column, record }">
        <div v-if="column.key === 'actions'" class="table-actions">
          <a-button
            type="link"
            size="small"
            @click="openForm('detail', record.id)"
          >
            {{ t("promptTemplates.view") }}
          </a-button>
          <a-button
            type="link"
            size="small"
            @click="openForm('edit', record.id)"
          >
            {{ t("promptTemplates.edit") }}
          </a-button>
          <a-button
            type="link"
            size="small"
            :loading="copyingId === record.id"
            :disabled="!!copyingId"
            @click="handleCopy(record.id)"
          >
            {{ t("promptTemplates.copy") }}
          </a-button>
          <a-button
            type="link"
            size="small"
            danger
            @click="confirmDelete(record)"
          >
            {{ t("promptTemplates.delete") }}
          </a-button>
        </div>
      </template>
      <template #emptyText
        ><a-empty :description="t('promptTemplates.empty')"
      /></template>
    </DmAppTable>
  </section>
</template>

<style scoped>
.prompt-template-list {
  min-width: 0;
  height: 100%;
  border-radius: 8px;
  background: var(--dm-bg-container);
}

/* 下拉层挂在分页选项内，向上定位可避免占用列表滚动空间。 */
.prompt-template-list :deep(.ant-pagination-options) {
  position: relative;
}

.prompt-template-list :deep(.ant-pagination-options .ant-select-dropdown) {
  top: -4px !important;
  translate: 0 -100%;
}
</style>
