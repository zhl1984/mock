<script setup lang="ts">
import { computed, reactive, ref, onMounted } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import { Modal, message } from "ant-design-vue";
import { PlusOutlined, SearchOutlined } from "@ant-design/icons-vue";
import DmAppTable from "@/components/Table/index.vue";
import type { DmFilterOption, DmTableColumn } from "@/components/Table/types";
import { formatDateTime } from "@/utils/format";
import { DATE_TIME_MINUTE_FORMAT } from "@/constants/date";
import {
  deleteMemberApi,
  resetMemberPasswordApi,
  type MemberRecordDto,
} from "@/api/member-management";
import { useMemberStore } from "@/stores/member";

const { t } = useI18n();
const router = useRouter();
const store = useMemberStore();
const loading = computed(() => store.status === "loading");
const keyword = ref("");
/** 在本地列表基于姓名及账号搜索，分页由表格完成。 */
const data = computed(() => {
  const value = keyword.value.trim().toLowerCase();
  return store.members.filter(({ userName, loginName }) =>
    [userName, loginName].some((field) => field.toLowerCase().includes(value)),
  );
});
const pagination = reactive({ current: 1, pageSize: 10, total: 0 });

/** 「角色」列筛选选项：值为后端 roleId，标签取角色中英文。 */
const roleFilterOptions = computed<DmFilterOption[]>(() => [
  { label: t("memberManagement.roles.admin.name"), value: 1 },
  { label: t("memberManagement.roles.manager.name"), value: 2 },
  { label: t("memberManagement.roles.annotator.name"), value: 3 },
  { label: t("memberManagement.roles.reviewer.name"), value: 4 },
]);

/** 「所属分组」列筛选选项，动态加载自工作分组接口。 */

/** 当前生效的角色 / 分组筛选值，和服务端排序一样由后端处理。 */

const columns = computed<DmTableColumn<MemberRecordDto>[]>(() => [
  {
    title: t("memberManagement.columns.name"),
    dataIndex: "userName",
    key: "name",
    className: "font-bold",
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
    width: 160,
  },
  {
    title: t("memberManagement.columns.lastLogin"),
    dataIndex: "lastLoginAt",
    key: "lastLogin",
    width: 160,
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
    width: 190,
    fixed: "right",
  },
]);

/** 确保成员和分组集合已由共享 Store 加载。 */
async function load(): Promise<void> {
  await store.initialize();
}

onMounted(() => {
  void load();
});

/** 从共享 Store 生成分组筛选项，避免重复请求分组接口。 */
const groupFilterOptions = computed<DmFilterOption[]>(() =>
  store.groups.map((group) => ({ value: group.id, label: group.groupName })),
);

/** 搜索条件变化时回到第一页，由表格在前端完成分页。 */
function search(): void {
  pagination.current = 1;
}

/** 跳转新增成员二级页面。 */
function goCreate(): void {
  void router.push({ name: "member-management-create" });
}

/** 跳转编辑成员二级页面。 */
function goEdit(record: MemberRecordDto): void {
  void router.push({
    name: "member-management-edit",
    params: { id: record.id },
  });
}

/** 二次确认后重置本次会话中的演示密码。 */
function handleResetPassword(record: MemberRecordDto): void {
  Modal.confirm({
    title: t("memberManagement.reset.title"),
    content: t("memberManagement.reset.confirm", { name: record.userName }),
    okText: t("memberManagement.reset.okText"),
    cancelText: t("memberManagement.createPage.cancel"),
    onOk: async () => {
      await resetMemberPasswordApi(record.id);
      message.success(t("memberManagement.feedback.passwordReset"));
    },
  });
}

/** 确认删除成员后刷新列表和分组关联。 */
function handleDelete(record: MemberRecordDto): void {
  Modal.confirm({
    title: t("memberManagement.deleteConfirm.title"),
    content: t("memberManagement.deleteConfirm.content", {
      name: record.userName,
    }),
    okText: t("memberManagement.deleteConfirm.confirm"),
    cancelText: t("memberManagement.createPage.cancel"),
    okButtonProps: { danger: true },
    onOk: async () => {
      await deleteMemberApi(record.id);
      await store.refresh();
      message.success(t("memberManagement.feedback.memberDeleted"));
    },
  });
}
</script>

<template>
  <section class="member-management management-list-card">
    <DmAppTable
      mode="client"
      :table-title="t('memberManagement.title')"
      :columns="columns"
      :data-source="data"
      :loading="loading"
      row-key="id"
      :pagination="pagination"
      :scroll="{ x: 1200 }"
    >
      <template #titleTool>
        <a-input
          v-model:value="keyword"
          :placeholder="t('memberManagement.searchPlaceholder')"
          size="large"
          allow-clear
          class="member-management__search management-list-search"
          @press-enter="search"
          @clear="search"
          ><template #prefix> <SearchOutlined /> </template
        ></a-input>
        <a-button type="primary" size="large" @click="goCreate">
          <template #icon><PlusOutlined /></template>
          {{ t("memberManagement.addMember") }}
        </a-button>
      </template>
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'role'">
          {{ record.roleName }}
        </template>
        <template v-else-if="column.key === 'group'">
          <template v-if="record.workGroupName">
            {{ record.workGroupName }}
          </template>
          <span v-else class="member-muted">-</span>
        </template>
        <template v-else-if="column.key === 'remark'">
          <span class="member-muted">{{ record.jobDescription || "-" }}</span>
        </template>
        <template v-else-if="column.key === 'lastLogin'">
          <span class="member-muted">{{
            record.lastLoginAt
              ? formatDateTime(record.lastLoginAt, DATE_TIME_MINUTE_FORMAT)
              : "-"
          }}</span>
        </template>
        <template v-else-if="column.key === 'createTime'">
          <span class="member-muted">{{
            record.createdAt
              ? formatDateTime(record.createdAt, DATE_TIME_MINUTE_FORMAT)
              : "-"
          }}</span>
        </template>
        <template v-else-if="column.key === 'actions'">
          <div class="table-actions">
            <a-button type="link" size="small" @click="goEdit(record)">{{
              t("memberManagement.actions.edit")
            }}</a-button>
            <a-button
              type="link"
              size="small"
              @click="handleResetPassword(record)"
              >{{ t("memberManagement.actions.reset") }}</a-button
            >
            <a-button
              type="link"
              danger
              size="small"
              @click="handleDelete(record)"
              >{{ t("memberManagement.actions.delete") }}</a-button
            >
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
  background-color: var(--dm-bg-container);
  border-radius: 8px;
}

.member-management__tools {
  display: flex;
  align-items: center;
  gap: 12px;
}

.member-muted {
  color: var(--dm-text-3);
  overflow-wrap: anywhere;
}

@media (width <=768px) {
  .member-management__tools {
    align-items: stretch;
    flex-direction: column;
  }

  .member-management__search {
    width: 100%;
  }
}
</style>
