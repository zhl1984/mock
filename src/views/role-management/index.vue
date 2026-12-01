<script setup lang="ts">
import { DEFAULT_EMPTY_TEXT } from "@/constants/format";
import { computed, h, onMounted, ref } from "vue";
import {
  ExclamationCircleFilled,
  PlusOutlined,
  SearchOutlined,
} from "@ant-design/icons-vue";
import { Modal, message } from "ant-design-vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";

import { deleteRoleApi, type RoleDto } from "@/api/member-management";
import DmAppTable from "@/components/Table/index.vue";
import type { DmTableColumn } from "@/components/Table/types";
import { DATE_TIME_MINUTE_FORMAT } from "@/constants/date";
import { MemberRoleCode } from "@/constants/member";
import { useMemberStore } from "@/stores/member";
import { formatDateTime } from "@/utils/format";
import type { RoleRow } from "./data";

const { t } = useI18n();
const router = useRouter();
const memberStore = useMemberStore();
const keyword = ref("");
const loading = computed(() => memberStore.status === "loading");
const roles = computed<RoleRow[]>(() =>
  memberStore.roles
    .map(mapRole)
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt)),
);
const pagination = ref({ current: 1, pageSize: 10 });

/** 将接口角色映射为表格行，并保留原始时间供稳定排序。 */
function mapRole(role: RoleDto): RoleRow {
  return {
    id: role.id,
    name: role.roleName,
    roleCode: role.roleCode,
    accountCount: role.userCount ?? 0,
    description: role.description ?? "",
    createdAt: role.createdAt ?? "",
    createTime: role.createdAt
      ? formatDateTime(role.createdAt, DATE_TIME_MINUTE_FORMAT)
      : "",
  };
}

/** 平台系统默认管理员角色不允许编辑或删除。 */
function isSystemAdmin(role: RoleRow): boolean {
  return role.roleCode === MemberRoleCode.SystemAdministrator;
}

/** 按角色名称筛选，搜索条件变化后由表格组件自动重置分页。 */
const filteredRoles = computed(() => {
  const word = keyword.value.trim().toLowerCase();
  if (!word) return roles.value;
  return roles.value.filter((role) => role.name.toLowerCase().includes(word));
});

const columns = computed<DmTableColumn<RoleRow>[]>(() => [
  {
    title: t("roleManagement.columns.name"),
    dataIndex: "name",
    key: "name",
    width: 220,
  },
  {
    title: t("roleManagement.columns.accountCount"),
    dataIndex: "accountCount",
    align: "right",
    key: "accountCount",
    width: 150,
    sorter: (a, b) => a.accountCount - b.accountCount,
  },
  {
    title: t("roleManagement.columns.remark"),
    dataIndex: "description",
    key: "description",
    width: 260,
  },
  {
    title: t("roleManagement.columns.createTime"),
    dataIndex: "createdAt",
    key: "createTime",
    width: 200,
    defaultSortOrder: "descend",
    sorter: (a, b) => a.createdAt.localeCompare(b.createdAt),
  },
  {
    title: t("roleManagement.columns.actions"),
    dataIndex: "actions",
    key: "actions",
    className: "table-actions-cell",
    width: 120,
    fixed: "right",
  },
]);

/** 通过共享 Store 初始化角色列表，合并页面间的并发请求。 */
async function loadRoles(): Promise<void> {
  try {
    await memberStore.initialize();
  } catch (error: unknown) {
    message.error(
      error instanceof Error
        ? error.message
        : t("roleManagement.feedback.operationFailed"),
    );
  }
}

/** 进入新增角色二级页。 */
function handleCreate(): void {
  void router.push({ name: "role-create" });
}

/** 进入编辑角色二级页，并通过路由参数定位角色。 */
function handleEdit(role: RoleRow): void {
  if (!isSystemAdmin(role)) {
    void router.push({ name: "role-edit", params: { id: role.id } });
  }
}

/** 删除角色；有关联账号时仅提示解除关联，不发起删除请求。 */
function handleDelete(role: RoleRow): void {
  if (isSystemAdmin(role)) return;
  if (role.accountCount > 0) {
    Modal.warning({
      title: t("roleManagement.deleteBlocked.title"),
      content: t("roleManagement.deleteBlocked.content"),
      centered: true,
    });
    return;
  }

  Modal.confirm({
    class: "app-delete-confirm",
    okType: "primary",
    title: t("roleManagement.deleteConfirm.title"),
    content: t("roleManagement.deleteConfirm.content", { name: role.name }),
    icon: h(ExclamationCircleFilled, {
      style: { color: "var(--dm-error)" },
    }),
    okText: t("common.confirmAction"),
    cancelText: t("common.cancel"),
    okButtonProps: { danger: true },
    centered: true,
    onOk: async () => {
      try {
        await deleteRoleApi(role.id);
        await memberStore.refresh();
        message.success(t("roleManagement.feedback.deleted"));
      } catch (error: unknown) {
        message.error(
          error instanceof Error
            ? error.message
            : t("roleManagement.feedback.operationFailed"),
        );
      }
    },
  });
}

onMounted(() => void loadRoles());
</script>

<template>
  <section class="role-management">
    <DmAppTable
      :table-title="t('roleManagement.title')"
      :columns="columns"
      :data-source="filteredRoles"
      :loading="loading"
      row-key="id"
      :pagination="pagination"
      :scroll="{ x: 1050 }"
    >
      <template #titleTool>
        <div class="role-management__tools">
          <a-input
            v-model:value="keyword"
            :placeholder="t('roleManagement.searchPlaceholder')"
            size="large"
            allow-clear
            class="role-management__search"
          >
            <template #prefix><SearchOutlined /></template>
          </a-input>
          <a-button type="primary" size="large" @click="handleCreate">
            <template #icon><PlusOutlined /></template>
            {{ t("roleManagement.addRole") }}
          </a-button>
        </div>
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
        <template v-if="column.key === 'description'">
          {{ record.description || DEFAULT_EMPTY_TEXT }}
        </template>
        <template v-else-if="column.key === 'createTime'">
          <span class="role-create-time">{{
            record.createTime || DEFAULT_EMPTY_TEXT
          }}</span>
        </template>
        <template v-else-if="column.key === 'actions'">
          <div class="table-actions">
            <a-button
              type="link"
              size="small"
              :disabled="isSystemAdmin(record)"
              @click="handleEdit(record)"
            >
              {{ t("roleManagement.edit") }}
            </a-button>
            <a-button
              type="link"
              size="small"
              danger
              :disabled="isSystemAdmin(record)"
              @click="handleDelete(record)"
            >
              {{ t("roleManagement.delete") }}
            </a-button>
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

.role-management__search {
  width: min(384px, 100%);
}

.role-create-time {
  // color: var(--dm-text-3);
  overflow-wrap: anywhere;
}

@media (width <= 768px) {
  .role-management__tools {
    align-items: stretch;
    flex-direction: column;
  }

  .role-management__search {
    width: 100%;
  }
}
</style>
