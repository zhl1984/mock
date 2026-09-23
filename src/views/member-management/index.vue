<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";
import { message, Modal } from "ant-design-vue";
import { PlusOutlined, SearchOutlined } from "@ant-design/icons-vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";

import {
  deleteMemberApi,
  resetMemberPasswordApi,
  type MemberRecordDto,
} from "@/api/member-management";
import DmAppTable from "@/components/Table/index.vue";
import type { DmFilterOption, DmTableColumn } from "@/components/Table/types";
import { DATE_TIME_MINUTE_FORMAT } from "@/constants/date";
import { MemberRoleCode } from "@/constants/member";
import { useMemberStore } from "@/stores/member";
import { formatDateTime } from "@/utils/format";
import type { RoleKey } from "./data";

const { t } = useI18n();
const router = useRouter();
const store = useMemberStore();
const loading = computed(() => store.status === "loading");
const keyword = ref("");
const activeKeyword = ref("");
const resettingMemberId = ref<number>();
const deletingMemberId = ref<number>();
const pagination = reactive({ current: 1, pageSize: 10, total: 0 });

/** 商户管理员不允许执行成员写操作。 */
function isMerchantAdmin(record: MemberRecordDto): boolean {
  return record.roleCode === MemberRoleCode.MerchantAdministrator;
}

/** 将接口角色 ID 转为稳定样式键。 */
function roleKey(roleId: number): RoleKey {
  const roleKeyMap: Record<number, RoleKey> = {
    1: "admin",
    2: "manager",
    3: "annotator",
    4: "reviewer",
  };
  return roleKeyMap[roleId] ?? "admin";
}

const roleFilterOptions = computed<DmFilterOption[]>(() => [
  { label: t("memberManagement.roles.admin.name"), value: 1 },
  { label: t("memberManagement.roles.manager.name"), value: 2 },
  { label: t("memberManagement.roles.annotator.name"), value: 3 },
  { label: t("memberManagement.roles.reviewer.name"), value: 4 },
]);
const groupFilterOptions = computed<DmFilterOption[]>(() =>
  store.groups.map((group) => ({ value: group.id, label: group.groupName })),
);
/** 搜索仅覆盖成员姓名和登录账号。 */
const data = computed(() => {
  const normalizedKeyword = activeKeyword.value.trim().toLowerCase();
  if (!normalizedKeyword) return store.members;
  return store.members.filter((member) =>
    [member.userName, member.loginName].some((value) =>
      value.toLowerCase().includes(normalizedKeyword),
    ),
  );
});

const columns = computed<DmTableColumn<MemberRecordDto>[]>(() => [
  {
    title: t("memberManagement.columns.name"),
    dataIndex: "userName",
    key: "name",
    width: 140,
  },
  {
    title: t("memberManagement.columns.account"),
    dataIndex: "loginName",
    key: "account",
    width: 160,
  },
  {
    title: t("memberManagement.columns.role"),
    dataIndex: "roleId",
    key: "role",
    width: 120,
    dmFilter: {
      type: "enum",
      multiple: false,
      options: roleFilterOptions.value,
    },
  },
  {
    title: t("memberManagement.columns.group"),
    dataIndex: "workGroupId",
    key: "group",
    width: 160,
    dmFilter: {
      type: "enum",
      multiple: false,
      options: groupFilterOptions.value,
    },
  },
  {
    title: t("memberManagement.columns.remark"),
    dataIndex: "jobDescription",
    key: "remark",
    width: 180,
  },
  {
    title: t("memberManagement.columns.lastLogin"),
    dataIndex: "lastLoginAt",
    key: "lastLogin",
    width: 170,
    sorter: (a, b) => (a.lastLoginAt ?? "").localeCompare(b.lastLoginAt ?? ""),
  },
  {
    title: t("memberManagement.columns.createTime"),
    dataIndex: "createdAt",
    key: "createTime",
    width: 180,
    sorter: (a, b) => (a.createdAt ?? "").localeCompare(b.createdAt ?? ""),
  },
  {
    title: t("memberManagement.columns.actions"),
    key: "actions",
    className: "table-actions-cell",
    width: 286,
    fixed: "right",
  },
]);

/** 确保成员与分组集合由共享 Store 加载。 */
async function load(): Promise<void> {
  try {
    await store.initialize();
  } catch {
    message.error(t("memberManagement.feedback.operationFailed"));
  }
}

/** 应用搜索词并回到第一页。 */
function handleSearch(): void {
  activeKeyword.value = keyword.value;
  pagination.current = 1;
}

/** 搜索框清空时立即恢复完整列表。 */
function handleSearchClear(): void {
  keyword.value = "";
  handleSearch();
}

/** 进入新增成员二级页面。 */
function handleCreate(): void {
  void router.push({ name: "member-create" });
}

/** 进入指定成员的编辑二级页面。 */
function handleEdit(record: MemberRecordDto): void {
  if (isMerchantAdmin(record)) return;
  void router.push({ name: "member-edit", params: { id: record.id } });
}

/** 确认后将成员密码重置为平台默认密码。 */
function handleResetPassword(record: MemberRecordDto): void {
  if (isMerchantAdmin(record)) return;
  Modal.confirm({
    title: t("memberManagement.resetConfirm.title"),
    content: t("memberManagement.resetConfirm.content", {
      name: record.userName,
    }),
    okText: t("memberManagement.resetConfirm.confirm"),
    cancelText: t("memberManagement.resetConfirm.cancel"),
    async onOk() {
      resettingMemberId.value = record.id;
      try {
        await resetMemberPasswordApi(record.id);
        message.success(t("memberManagement.feedback.passwordReset"));
      } catch (error: unknown) {
        message.error(
          error instanceof Error
            ? error.message
            : t("memberManagement.feedback.operationFailed"),
        );
        throw error;
      } finally {
        resettingMemberId.value = undefined;
      }
    },
  });
}

/** 确认后删除成员，并整体刷新共享数据。 */
function handleDelete(record: MemberRecordDto): void {
  if (isMerchantAdmin(record)) return;
  Modal.confirm({
    title: t("memberManagement.deleteConfirm.title"),
    content: t("memberManagement.deleteConfirm.content", {
      name: record.userName,
    }),
    okText: t("memberManagement.deleteConfirm.confirm"),
    okButtonProps: { danger: true },
    cancelText: t("memberManagement.deleteConfirm.cancel"),
    async onOk() {
      deletingMemberId.value = record.id;
      try {
        await deleteMemberApi(record.id);
        await store.refresh();
        message.success(t("memberManagement.feedback.memberDeleted"));
      } catch (error: unknown) {
        message.error(
          error instanceof Error
            ? error.message
            : t("memberManagement.feedback.operationFailed"),
        );
        throw error;
      } finally {
        deletingMemberId.value = undefined;
      }
    },
  });
}

onMounted(() => void load());
</script>

<template>
  <section class="member-management">
    <DmAppTable
      mode="client"
      :table-title="t('memberManagement.title')"
      :columns="columns"
      :data-source="data"
      :loading="loading"
      row-key="id"
      :pagination="pagination"
      :scroll="{ x: 1500 }"
      :column-manager="false"
    >
      <template #titleTool>
        <div class="member-management__tools">
          <a-input
            v-model:value="keyword"
            :placeholder="t('memberManagement.searchPlaceholder')"
            size="large"
            allow-clear
            class="member-management__search"
            @press-enter="handleSearch"
            @clear="handleSearchClear"
          >
            <template #prefix><SearchOutlined /></template>
          </a-input>
          <a-button type="primary" size="large" @click="handleCreate">
            <template #icon><PlusOutlined /></template>
            {{ t("memberManagement.addMember") }}
          </a-button>
        </div>
      </template>
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'role'">
          <a-tag :class="['member-role-tag', roleKey(record.roleId)]">
            {{ record.roleName }}
          </a-tag>
        </template>
        <template v-else-if="column.key === 'group'">
          <a-tag v-if="record.workGroupName" class="member-group-tag">
            {{ record.workGroupName }}
          </a-tag>
          <span v-else class="member-muted">-</span>
        </template>
        <template v-else-if="column.key === 'remark'">
          <span class="member-muted">{{ record.jobDescription || "-" }}</span>
        </template>
        <template v-else-if="column.key === 'lastLogin'">
          <span class="member-muted">
            {{
              record.lastLoginAt
                ? formatDateTime(record.lastLoginAt, DATE_TIME_MINUTE_FORMAT)
                : "-"
            }}
          </span>
        </template>
        <template v-else-if="column.key === 'createTime'">
          <span class="member-muted">
            {{
              record.createdAt
                ? formatDateTime(record.createdAt, DATE_TIME_MINUTE_FORMAT)
                : "-"
            }}
          </span>
        </template>
        <template v-else-if="column.key === 'actions'">
          <div class="table-actions">
            <a-button
              type="link"
              size="small"
              :disabled="isMerchantAdmin(record)"
              @click="handleEdit(record)"
            >
              {{ t("memberManagement.actions.edit") }}
            </a-button>
            <a-button
              type="link"
              size="small"
              :disabled="isMerchantAdmin(record)"
              :loading="resettingMemberId === record.id"
              @click="handleResetPassword(record)"
            >
              {{ t("memberManagement.actions.resetPassword") }}
            </a-button>
            <a-button
              type="link"
              size="small"
              danger
              :disabled="isMerchantAdmin(record)"
              :loading="deletingMemberId === record.id"
              @click="handleDelete(record)"
            >
              {{ t("memberManagement.actions.delete") }}
            </a-button>
          </div>
        </template>
      </template>
    </DmAppTable>
  </section>
</template>

<style scoped lang="less">
.member-management {
  min-width: 0;
  height: 100%;
  padding: 20px;
  border-radius: 8px;
  background-color: var(--dm-bg-container);
}

.member-management__tools {
  display: flex;
  align-items: center;
  gap: 12px;
}

.member-management__search {
  width: min(384px, 100%);
}

.member-muted {
  color: var(--dm-text-3);
  overflow-wrap: anywhere;
}

.member-role-tag,
.member-group-tag {
  margin: 0;
  border: 0;
}

.member-group-tag,
.member-role-tag.admin {
  color: #4f6fe2;
  background: #edf3ff;
}

.member-role-tag.manager {
  color: #d88a2d;
  background: #fff5e7;
}

.member-role-tag.annotator {
  color: #2f8f67;
  background: #edf8f1;
}

.member-role-tag.reviewer {
  color: #d66574;
  background: #fff0f1;
}

@media (width <= 768px) {
  .member-management__tools {
    align-items: stretch;
    flex-direction: column;
  }

  .member-management__search {
    width: 100%;
  }
}
</style>
