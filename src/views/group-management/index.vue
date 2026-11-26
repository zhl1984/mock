<script setup lang="ts">
import { DEFAULT_EMPTY_TEXT } from "@/constants/format";
import { computed, h, ref } from "vue";
import {
  ExclamationCircleFilled,
  PlusOutlined,
  SearchOutlined,
} from "@ant-design/icons-vue";
import { Modal, message } from "ant-design-vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import DmAppTable from "@/components/Table/index.vue";
import type { DmTableColumn } from "@/components/Table/types";
import { formatDateTime } from "@/utils/format";
import { DATE_TIME_MINUTE_FORMAT } from "@/constants/date";
import { deleteWorkGroupApi, type WorkGroupDto } from "@/api/member-management";
import { useMemberStore } from "@/stores/member";

const { t } = useI18n();
const router = useRouter();

/** 表格行在接口分组基础上补充稳定的 id 主键与列表展示字段。 */
type GroupRow = {
  description: string;
  id: number;
  name: string;
  createTime: string;
  memberCount: number;
};

/** 将接口分组映射为表格行。 */
function mapGroup(group: WorkGroupDto): GroupRow {
  return {
    id: group.id,
    name: group.groupName,
    description: group.description ?? "",
    createTime: group.createdAt
      ? formatDateTime(group.createdAt, DATE_TIME_MINUTE_FORMAT)
      : "",
    memberCount: group.memberCount,
  };
}

const keyword = ref("");
const store = useMemberStore();
const loading = computed(() => store.status === "loading");
const groups = computed<GroupRow[]>(() => store.groups.map(mapGroup));
const pagination = ref({ current: 1, pageSize: 10 });

/** 按名称对分组做客户端过滤，并保留原始集合供重名校验使用。 */
const filteredGroups = computed(() => {
  const word = keyword.value.trim().toLowerCase();
  if (!word) return groups.value;
  return groups.value.filter((group) =>
    group.name.toLowerCase().includes(word),
  );
});

const columns = computed<DmTableColumn<GroupRow>[]>(() => [
  {
    title: t("groupManagement.columns.name"),
    dataIndex: "name",
    key: "name",
    width: 220,
  },
  {
    title: t("groupManagement.columns.memberCount"),
    dataIndex: "memberCount",
    align: "right",
    key: "memberCount",
    width: 140,
    sorter: (a, b) => a.memberCount - b.memberCount,
  },
  {
    title: t("groupManagement.columns.createTime"),
    dataIndex: "createTime",
    key: "createTime",
    width: 200,
    sorter: (a, b) => a.createTime.localeCompare(b.createTime),
  },
  {
    title: t("groupManagement.columns.actions"),
    dataIndex: "actions",
    key: "actions",
    className: "table-actions-cell",
    width: 120,
    fixed: "right",
  },
]);

/** 加载工作分组列表。 */
async function loadGroups(): Promise<void> {
  await store.initialize();
}

void loadGroups();

/** 进入新增分组二级页。 */
function handleCreate(): void {
  void router.push({ name: "group-create" });
}

/** 进入编辑分组二级页，并以路由参数定位当前分组。 */
function handleEdit(group: GroupRow): void {
  void router.push({ name: "group-edit", params: { id: group.id } });
}

/** 删除前展示不可逆影响说明，确认后调用接口并刷新。 */
function handleDelete(group: GroupRow): void {
  Modal.confirm({
    class: "app-delete-confirm",
    okType: "primary",
    title: t("memberManagement.groupDeleteConfirm.title"),
    content: t("memberManagement.groupDeleteConfirm.content", {
      name: group.name,
    }),
    icon: h(ExclamationCircleFilled, {
      style: { color: "var(--dm-error)" },
    }),
    okText: t("common.confirmAction"),
    cancelText: t("common.cancel"),
    okButtonProps: { danger: true },
    centered: true,
    width: 600,
    onOk: async () => {
      try {
        await deleteWorkGroupApi(group.id);
        await store.refresh();
        message.success(t("memberManagement.feedback.groupDeleted"));
      } catch (error: unknown) {
        message.error(
          error instanceof Error
            ? error.message
            : t("memberManagement.feedback.operationFailed"),
        );
      }
    },
  });
}
</script>

<template>
  <section class="group-management">
    <DmAppTable
      :table-title="t('groupManagement.title')"
      :columns="columns"
      :data-source="filteredGroups"
      :loading="loading"
      row-key="id"
      :pagination="pagination"
      :scroll="{ x: 930 }"
    >
      <template #titleTool>
        <div class="group-management__tools">
          <a-input
            v-model:value="keyword"
            :placeholder="t('groupManagement.searchPlaceholder')"
            size="large"
            allow-clear
            class="group-management__search"
            ><template #prefix> <SearchOutlined /> </template
          ></a-input>
          <a-button type="primary" size="large" @click="handleCreate">
            <template #icon><PlusOutlined /></template>
            {{ t("groupManagement.addGroup") }}
          </a-button>
        </div>
      </template>
      <template #emptyText>
        <a-empty
          :description="
            t(
              keyword.trim()
                ? 'groupManagement.empty.search'
                : 'groupManagement.empty.default',
            )
          "
        />
      </template>
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'createTime'">
          <span class="group-create-time">{{
            record.createTime || DEFAULT_EMPTY_TEXT
          }}</span>
        </template>
        <template v-else-if="column.key === 'actions'">
          <div class="table-actions">
            <a-button type="link" size="small" @click="handleEdit(record)">{{
              t("groupManagement.edit")
            }}</a-button>
            <a-button
              type="link"
              size="small"
              danger
              @click="handleDelete(record)"
            >
              {{ t("groupManagement.delete") }}
            </a-button>
          </div>
        </template>
      </template>
    </DmAppTable>
  </section>
</template>

<style scoped lang="less">
.group-management {
  min-width: 0;
  height: 100%;
  padding: 20px;
  background-color: var(--dm-bg-container);
  border-radius: 8px;
}

.group-management__tools {
  display: flex;
  align-items: center;
  gap: 12px;
}

.group-management__search {
  width: min(384px, 100%);
}

.group-description,
.group-create-time {
  // color: var(--dm-text-3);
  overflow-wrap: anywhere;
}

@media (width <=768px) {
  .group-management__tools {
    align-items: stretch;
    flex-direction: column;
  }

  .group-management__search {
    width: 100%;
  }
}
</style>
