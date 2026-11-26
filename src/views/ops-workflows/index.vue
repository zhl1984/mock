<script setup lang="ts">
import { computed, onMounted, ref, shallowRef } from "vue";
import { PlusOutlined } from "@ant-design/icons-vue";
import { message, Modal } from "ant-design-vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import {
  deleteWorkflow,
  listWorkflows,
  setWorkflowEnabled,
} from "@/api/ops-workflows";
import DmAppTable from "@/components/Table/index.vue";
import type { DmTableColumn } from "@/components/Table/types";
import { formatDateTime } from "@/utils/format";

type Workflow = Awaited<ReturnType<typeof listWorkflows>>[number];
type WorkflowRow = Workflow & { createdAtDisplay: string };

const { t } = useI18n();
const router = useRouter();
const records = shallowRef<Workflow[]>([]);
const loading = ref(true);
const error = ref("");
const updating = ref(false);
const rows = computed<WorkflowRow[]>(() =>
  records.value.map((record) => ({
    ...record,
    createdAtDisplay: record.createdAt ? formatDateTime(record.createdAt) : "",
  })),
);
const columns = computed<DmTableColumn<WorkflowRow>[]>(() => [
  {
    title: t("opsWorkflows.id"),
    dataIndex: "id",
    key: "id",
    width: 160,
    ellipsis: true,
  },
  {
    title: t("opsWorkflows.name"),
    dataIndex: "name",
    key: "name",
    className: "table-bold-cell",
    ellipsis: true,
  },
  {
    title: t("opsWorkflows.description"),
    dataIndex: "description",
    key: "description",
    ellipsis: true,
  },
  {
    title: t("opsWorkflows.createdAt"),
    dataIndex: "createdAt",
    key: "createdAt",
    width: 180,
    customRender: ({ record }) => record.createdAtDisplay,
  },
  {
    title: t("opsWorkflows.creator"),
    dataIndex: "creator",
    key: "creator",
    width: 120,
    ellipsis: true,
  },
  {
    title: t("opsWorkflows.actions"),
    key: "actions",
    fixed: "right",
    className: "table-actions-cell",
    width: 210,
  },
]);

/** 全量读取后交给 DmAppTable 在客户端分页。 */
async function load() {
  error.value = "";
  loading.value = true;
  try {
    records.value = await listWorkflows();
  } catch (cause) {
    error.value =
      (cause instanceof Error && cause.message) || t("opsWorkflows.loadFailed");
  } finally {
    loading.value = false;
  }
}

/** 从列表进入新建或指定记录的编辑页。 */
function handleOpen(id?: string) {
  void router.push(
    id
      ? { name: "ops-workflows-edit", params: { id } }
      : { name: "ops-workflows-create" },
  );
}

/** 持久化完成后刷新，避免失败时显示错误的启停状态。 */
async function handleToggle(record: Workflow) {
  if (updating.value) return;
  updating.value = true;
  try {
    await setWorkflowEnabled(record.id, !record.enabled);
    message.success(
      t(record.enabled ? "opsWorkflows.disabled" : "opsWorkflows.enabled"),
    );
    await load();
  } catch (cause) {
    message.error(
      (cause instanceof Error && cause.message) ||
        t("opsWorkflows.toggleFailed"),
    );
  } finally {
    updating.value = false;
  }
}

/** 确认框显示场景名，删除失败时允许在原对话框重试。 */
function handleDelete(record: Workflow) {
  Modal.confirm({
    title: t("opsWorkflows.confirmDelete"),
    content: t("opsWorkflows.deleteContent", { name: record.name }),
    okText: t("opsWorkflows.delete"),
    okType: "danger",
    cancelText: t("common.cancel"),
    centered: true,
    async onOk() {
      updating.value = true;
      try {
        await deleteWorkflow(record.id);
        message.success(t("opsWorkflows.deleted"));
        await load();
      } catch (cause) {
        message.error(
          (cause instanceof Error && cause.message) ||
            t("opsWorkflows.deleteFailed"),
        );
        throw cause;
      } finally {
        updating.value = false;
      }
    },
  });
}

onMounted(load);
</script>

<template>
  <section class="ops-workflow-list management-list-card pd-20">
    <a-alert v-if="error" type="error" show-icon :message="error">
      <template #action
        ><a-button @click="load">{{
          t("common.mockReload")
        }}</a-button></template
      >
    </a-alert>
    <DmAppTable
      v-else
      row-key="id"
      mode="client"
      :table-title="t('opsWorkflows.title')"
      :columns="columns"
      :data-source="rows"
      :loading="loading"
      :scroll="{ x: 1080 }"
    >
      <template #titleTool>
        <a-button type="primary" size="large" @click="handleOpen()"
          ><template #icon><PlusOutlined /></template
          >{{ t("opsWorkflows.create") }}</a-button
        >
      </template>
      <template #bodyCell="{ column, record }">
        <div v-if="column.key === 'actions'" class="table-actions">
          <a-button type="link" size="small" @click="handleOpen(record.id)">{{
            t("opsWorkflows.edit")
          }}</a-button>
          <a-button
            type="link"
            size="small"
            :disabled="updating"
            @click="handleToggle(record)"
            >{{
              t(record.enabled ? "opsWorkflows.disable" : "opsWorkflows.enable")
            }}</a-button
          >
          <a-button
            type="link"
            size="small"
            danger
            :disabled="updating"
            @click="handleDelete(record)"
            >{{ t("opsWorkflows.delete") }}</a-button
          >
        </div>
      </template>
      <template #emptyText
        ><a-empty :description="t('opsWorkflows.empty')"
      /></template>
    </DmAppTable>
  </section>
</template>

<style scoped>
.ops-workflow-list {
  height: 100%;
  min-width: 0;
  border-radius: 8px;
  background: var(--dm-bg-container);
}
</style>
