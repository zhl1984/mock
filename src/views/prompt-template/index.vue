<script setup lang="ts">
import { computed, h, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import { message, Modal } from "ant-design-vue";
import {
  ExclamationCircleFilled,
  PlusOutlined,
  SearchOutlined,
} from "@ant-design/icons-vue";
import DmAppTable from "@/components/Table/index.vue";
import type { DmTableColumn } from "@/components/Table/types";
import {
  copyPromptTemplateApi,
  deletePromptTemplateApi,
  type PromptTemplateRecord,
  PROMPT_TEMPLATE_TYPES,
} from "@/api/prompt-template";
import { usePromptTemplateStore } from "@/stores/prompt-template";
import { DEFAULT_EMPTY_TEXT } from "@/constants/format";
import utils from "@/utils";

const { t } = useI18n();
const store = usePromptTemplateStore();
const keyword = ref("");
const pagination = { pageSize: 20 };
const route = useRoute();
const router = useRouter();
const actionLoading = ref(false);
const isChildPage = computed(() => route.name !== "prompt-template");
// 展示字段只存在于当前页面，其他业务仍读取 store 内原始值。
const filteredRows = computed(() => {
  const search = keyword.value.trim().toLocaleLowerCase();
  return store.list
    .filter((row) => row.name.toLocaleLowerCase().includes(search))
    .map((row) => ({
      ...row,
      typesDisplay:
        row.types.map((type) => t(`promptTemplate.types.${type}`)).join("、") ||
        DEFAULT_EMPTY_TEXT,
      createdAtDisplay: utils.formatDateTime(row.createdAt),
    }));
});
const columns = computed<DmTableColumn<(typeof filteredRows.value)[number]>[]>(
  () => [
    {
      title: t("promptTemplate.table.id"),
      key: "id",
      dataIndex: "id",
      width: 80,
      fixed: "left",
    },
    {
      title: t("promptTemplate.table.name"),
      key: "name",
      dataIndex: "name",
      width: 260,
      ellipsis: true,
      className: "font-bold",
    },
    {
      title: t("promptTemplate.table.types"),
      key: "types",
      dataIndex: "types",
      width: 220,
      ellipsis: true,
      customRender: ({ record }) => record.typesDisplay,
      dmFilter: {
        type: "enum",
        options: PROMPT_TEMPLATE_TYPES.map((value) => ({
          value,
          label: t(`promptTemplate.types.${value}`),
        })),
      },
    },
    {
      title: t("promptTemplate.table.description"),
      key: "description",
      dataIndex: "description",
      width: 280,
      ellipsis: true,
    },
    {
      title: t("promptTemplate.table.createdAt"),
      key: "createdAt",
      dataIndex: "createdAt",
      width: 190,
      customRender: ({ record }) => record.createdAtDisplay,
    },
    {
      title: t("promptTemplate.table.creatorName"),
      key: "creatorName",
      dataIndex: "creatorName",
      width: 150,
      ellipsis: true,
    },
    {
      title: t("promptTemplate.table.actions"),
      key: "actions",
      width: 180,
      fixed: "right",
      align: "left",
      className: "table-actions-cell",
    },
  ],
);

/** 打开新建二级页，父列表保留搜索及分页状态。 */
function handleCreate() {
  void router.push({ name: "prompt-template-create" });
}
/** 按行打开查看或编辑页，ID 始终来自当前原始记录。 */
function handleOpen(record: PromptTemplateRecord, mode: "view" | "edit") {
  void router.push({
    name: `prompt-template-${mode}`,
    params: { id: record.id },
  });
}
/** 先调用复制接口获得独立 ID，再进入副本；同步刷新共享集合。 */
async function handleCopy(record: PromptTemplateRecord) {
  if (actionLoading.value) return;
  actionLoading.value = true;
  try {
    const copy = await copyPromptTemplateApi(record.id);
    await store.refresh();
    await router.push({
      name: "prompt-template-edit",
      params: { id: copy.id },
    });
  } catch (error) {
    message.error(
      error instanceof Error ? error.message : t("promptTemplate.copyFailed"),
    );
  } finally {
    actionLoading.value = false;
  }
}
/** 删除必须二次确认；取消无副作用，确认期间禁止重复请求。 */
function handleDelete(record: PromptTemplateRecord) {
  if (actionLoading.value) return;
  Modal.confirm({
    class: "app-delete-confirm",
    icon: h(ExclamationCircleFilled, { style: { color: "var(--dm-error)" } }),
    title: t("promptTemplate.actions.delete"),
    content: t("promptTemplate.deleteConfirm", { name: record.name }),
    okType: "primary",
    okButtonProps: { danger: true, size: "middle" },
    cancelButtonProps: { size: "middle" },
    okText: t("common.confirmAction"),
    cancelText: t("common.cancel"),
    async onOk() {
      if (actionLoading.value) return;
      actionLoading.value = true;
      try {
        await deletePromptTemplateApi(record.id);
        await store.refresh();
        message.success(t("promptTemplate.deleteSuccess"));
      } catch (error) {
        message.error(
          error instanceof Error
            ? error.message
            : t("promptTemplate.deleteFailed"),
        );
        // 拒绝关闭确认框，允许用户再次确认或取消。
        throw error;
      } finally {
        actionLoading.value = false;
      }
    },
  });
}
</script>

<template>
  <div class="prompt-template-root">
    <section
      v-show="!isChildPage"
      class="prompt-template-page flex-column gap-16 pd-20"
    >
      <DmAppTable
        row-key="id"
        mode="client"
        :table-title="t('promptTemplate.title')"
        :columns="columns"
        :data-source="filteredRows"
        :loading="store.loading || actionLoading"
        :pagination="pagination"
        :scroll="{ x: 1452 }"
      >
        <template #titleTool>
          <DmInput
            v-model:value="keyword"
            class="pt-keyword"
            :maxlength="100"
            :placeholder="t('promptTemplate.searchPlaceholder')"
            :aria-label="t('promptTemplate.searchPlaceholder')"
            size="large"
            allow-clear
          >
            <template #prefix><SearchOutlined /></template>
          </DmInput>
          <a-button type="primary" size="large" @click="handleCreate"
            ><PlusOutlined />{{ t("promptTemplate.actions.create") }}</a-button
          >
        </template>
        <template #emptyText
          ><a-empty :description="t('promptTemplate.empty')"
        /></template>
        <template #bodyCell="{ column, record }">
          <div v-if="column.key === 'actions'" class="table-actions">
            <a-button
              type="link"
              size="small"
              @click="handleOpen(record, 'view')"
              >{{ t("promptTemplate.actions.view") }}</a-button
            >
            <a-button
              type="link"
              size="small"
              @click="handleOpen(record, 'edit')"
              >{{ t("promptTemplate.actions.edit") }}</a-button
            >
            <a-button type="link" size="small" @click="handleCopy(record)">{{
              t("promptTemplate.actions.copy")
            }}</a-button>
            <a-button
              type="link"
              size="small"
              danger
              @click="handleDelete(record)"
              >{{ t("promptTemplate.actions.delete") }}</a-button
            >
          </div>
        </template>
      </DmAppTable>
    </section>
    <router-view />
  </div>
</template>

<style scoped>
.prompt-template-root {
  height: 100%;
  min-height: 0;
}
.prompt-template-page {
  height: 100%;
  min-height: 0;
  overflow: hidden;
  background: var(--dm-bg-container);
  border-radius: 8px;
}
.pt-keyword {
  width: min(240px, 100%);
}
</style>
