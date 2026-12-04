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
  applyPilotWorkflow,
  pilotWorkflowId,
  pilotWorkflowEnabled,
  workflowExecutionEnabled,
} from "@/api/ops-workflows";
import DmAppTable from "@/components/Table/index.vue";
import type { DmTableColumn } from "@/components/Table/types";
import { formatDateTime } from "@/utils/format";
import { publishProjectWorkflow } from "@/api/project-workflow";
import { useUserStore } from "@/stores/user";

type Workflow = Awaited<ReturnType<typeof listWorkflows>>[number];
type WorkflowRow = Workflow & { createdAtDisplay: string };

const { t } = useI18n();
const router = useRouter();
const userStore = useUserStore();
const canPublishProject = computed(
  () => workflowExecutionEnabled && userStore.user?.roleCode === "R0",
);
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
  ...(pilotWorkflowEnabled
    ? [
        {
          title: t("opsWorkflows.pilotVersion"),
          key: "pilotVersion",
          width: 125,
        },
      ]
    : []),
  {
    title: t("opsWorkflows.actions"),
    key: "actions",
    fixed: "right",
    className: "table-actions-cell",
    width: pilotWorkflowEnabled ? 300 : 210,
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

/** 确认影响范围后再切换生效指针，执行错误留给管理员处理。 */
function handlePilot(record: Workflow, action: "publish" | "rollback") {
  const label = t(
    action === "publish"
      ? "opsWorkflows.publishPilot"
      : "opsWorkflows.rollbackPilot",
  );
  Modal.confirm({
    title: label,
    content: t("opsWorkflows.pilotConfirm", { scene: record.pilot?.sceneId }),
    okText: label,
    cancelText: t("common.cancel"),
    centered: true,
    async onOk() {
      updating.value = true;
      try {
        await applyPilotWorkflow(action, record);
        await load();
      } catch (cause) {
        message.error(
          cause instanceof Error
            ? cause.message
            : t("opsWorkflows.toggleFailed"),
        );
        throw cause;
      } finally {
        updating.value = false;
      }
    },
  });
}

/** 发布项目入口只接受已有草稿，失败时保留可编辑的节点配置。 */
function handlePublishProject(record: Workflow) {
  const title = t("opsWorkflows.platform.projectPublish");
  Modal.confirm({
    title,
    content: t("opsWorkflows.platform.projectPublishContent"),
    okText: title,
    cancelText: t("common.cancel"),
    centered: true,
    async onOk() {
      updating.value = true;
      try {
        const { version } = await publishProjectWorkflow(record);
        message.success(
          t("opsWorkflows.platform.projectPublished", { version }),
        );
      } catch (cause) {
        message.error(
          cause instanceof Error ? cause.message : t("opsWorkflows.saveFailed"),
        );
        throw cause;
      } finally {
        updating.value = false;
      }
    },
  });
}

/** The project trigger declares which drafts can be submitted to the project adapter. */
function isProjectWorkflow(record: Workflow) {
  return record.graph.nodes.some(({ type }) => type === "WorkflowProject");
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
        <span v-if="column.key === 'pilotVersion' && record.pilot">
          {{
            record.pilot.activeVersion === null
              ? t("opsWorkflows.pilotUnbound")
              : `v${record.pilot.activeVersion}`
          }}
        </span>
        <div v-if="column.key === 'actions'" class="table-actions">
          <a-button type="link" size="small" @click="handleOpen(record.id)">{{
            t("opsWorkflows.edit")
          }}</a-button>
          <template v-if="record.pilot">
            <a-button
              type="link"
              size="small"
              :disabled="updating"
              @click="handlePilot(record, 'publish')"
            >
              {{ t("opsWorkflows.publishPilot") }}
            </a-button>
            <a-button
              type="link"
              size="small"
              :disabled="updating || !record.pilot.canRollback"
              @click="handlePilot(record, 'rollback')"
            >
              {{ t("opsWorkflows.rollbackPilot") }}
            </a-button>
          </template>
          <template v-else-if="isProjectWorkflow(record) && canPublishProject">
            <a-button
              type="link"
              size="small"
              :disabled="updating"
              @click="handlePublishProject(record)"
            >
              {{ t("opsWorkflows.platform.projectPublish") }}
            </a-button>
          </template>
          <template v-else-if="record.id !== pilotWorkflowId">
            <a-button
              v-if="workflowExecutionEnabled"
              type="link"
              size="small"
              :disabled="updating"
              @click="handleToggle(record)"
              >{{
                t(
                  record.enabled
                    ? "opsWorkflows.disable"
                    : "opsWorkflows.enable",
                )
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
          </template>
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
