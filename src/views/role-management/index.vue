<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { PlusOutlined, SearchOutlined } from "@ant-design/icons-vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import { Modal, message } from "ant-design-vue";
import DmAppTable from "@/components/Table/index.vue";
import type { DmTableColumn } from "@/components/Table/types";
import type { RoleRow } from "./data";
import { formatDateTime } from "@/utils/format";
import { DATE_TIME_MINUTE_FORMAT } from "@/constants/date";
import {
  deleteRoleApi,
  getRoleListApi,
  type RoleDto,
} from "@/api/member-management";

const { t } = useI18n();
const router = useRouter();

/** 将接口角色映射为表格行，缺失字段使用空值回退展示。 */
function mapRole(role: RoleDto): RoleRow {
  return {
    id: role.id,
    name: role.roleName,
    accountCount: role.userCount ?? 0,
    remark: role.description ?? "",
    createTime: role.createdAt
      ? formatDateTime(role.createdAt, DATE_TIME_MINUTE_FORMAT)
      : "",
  };
}

const keyword = ref("");
const loading = ref(false);
const roles = ref<RoleRow[]>([]);
const pagination = { current: 1, pageSize: 10 };

/** 按角色名称或备注对角色做客户端过滤，角色数量较少，与分组管理保持一致。 */
const filteredRoles = computed(() => {
  const word = keyword.value.trim().toLowerCase();
  if (!word) return roles.value;
  return roles.value.filter(
    (role) =>
      role.name.toLowerCase().includes(word) ||
      role.remark.toLowerCase().includes(word),
  );
});

const columns = computed<DmTableColumn<RoleRow>[]>(() => [
  {
    title: t("roleManagement.columns.name"),
    dataIndex: "name",
    key: "name",
    className: "font-bold",
    width: 180,
  },
  {
    title: t("roleManagement.columns.accountCount"),
    dataIndex: "accountCount",
    key: "accountCount",
    width: 140,
    sorter: (a, b) => a.accountCount - b.accountCount,
  },
  {
    title: t("roleManagement.columns.remark"),
    dataIndex: "remark",
    key: "remark",
    width: 180,
  },
  {
    title: t("roleManagement.columns.createTime"),
    dataIndex: "createTime",
    key: "createTime",
    width: 200,
    sorter: (a, b) => a.createTime.localeCompare(b.createTime),
  },
  {
    title: t("roleManagement.columns.actions"),
    dataIndex: "actions",
    key: "actions",
    className: "table-actions-cell",
    width: 130,
  },
]);

/** 加载角色列表。 */
async function loadRoles(): Promise<void> {
  loading.value = true;
  try {
    roles.value = (await getRoleListApi()).map(mapRole);
  } finally {
    loading.value = false;
  }
}

onMounted(loadRoles);

/** 跳转编辑角色二级页面。 */
function goEdit(role: RoleRow): void {
  void router.push({ name: "role-management-edit", params: { id: role.id } });
}

/** 确认后删除未被分配的角色，并更新角色列表。 */
function handleDelete(role: RoleRow): void {
  Modal.confirm({
    title: t("roleManagement.deleteConfirm.title"),
    content: t("roleManagement.deleteConfirm.content", { name: role.name }),
    okText: t("roleManagement.deleteConfirm.confirm"),
    cancelText: t("roleManagement.createPage.cancel"),
    okButtonProps: { danger: true },
    onOk: async () => {
      try {
        await deleteRoleApi(role.id);
        await loadRoles();
        message.success(t("roleManagement.feedback.deleted"));
      } catch (error) {
        message.error(
          error instanceof Error
            ? error.message
            : t("roleManagement.feedback.actionUnavailable"),
        );
        throw error;
      }
    },
  });
}

/** 跳转新增角色二级页面。 */
function goCreate(): void {
  void router.push({ name: "role-management-create" });
}
</script>

<template>
  <section class="role-management management-list-card">
    <DmAppTable
      :table-title="t('roleManagement.title')"
      :columns="columns"
      :data-source="filteredRoles"
      :loading="loading"
      row-key="id"
      :pagination="pagination"
      :scroll="{ x: 860 }"
    >
      <template #titleTool>
        <a-input
          v-model:value="keyword"
          :placeholder="t('roleManagement.searchPlaceholder')"
          size="large"
          allow-clear
          class="role-management__search management-list-search"
          ><template #prefix> <SearchOutlined /> </template
        ></a-input>
        <a-button type="primary" size="large" @click="goCreate">
          <template #icon><PlusOutlined /></template>
          {{ t("roleManagement.addRole") }}
        </a-button>
      </template>
      <template #emptyText>
        <a-empty
          :description="
            t(
              keyword.trim()
                ? 'roleManagement.empty.search'
                : 'roleManagement.empty.default',
            )
          "
        />
      </template>
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'createTime'">
          <span class="role-create-time">{{ record.createTime || "-" }}</span>
        </template>
        <template v-else-if="column.key === 'actions'">
          <div class="table-actions">
            <a-button
              type="link"
              size="small"
              :disabled="record.id === 1"
              @click="goEdit(record)"
              >{{ t("roleManagement.actions.edit") }}</a-button
            >
            <a-button
              type="link"
              danger
              size="small"
              :disabled="record.id === 1"
              @click="handleDelete(record)"
              >{{ t("roleManagement.actions.delete") }}</a-button
            >
          </div>
        </template>
      </template>
    </DmAppTable>
  </section>
</template>

<style scoped lang="less">
.role-management {
  min-width: 0;
  height: 100%;
  padding: 20px;
  background-color: var(--dm-bg-container);
  border-radius: 8px;
}

.role-management__tools {
  display: flex;
  align-items: center;
  gap: 12px;
}

.role-create-time {
  color: var(--dm-text-3);
  overflow-wrap: anywhere;
}

@media (width <=768px) {
  .role-management__tools {
    align-items: stretch;
    flex-direction: column;
  }

  .role-management__search {
    width: 100%;
  }
}
</style>
