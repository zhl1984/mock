<script setup lang="ts">
import {
  computed,
  inject,
  onBeforeUnmount,
  reactive,
  ref,
  shallowRef,
  watch,
} from "vue";
import { useRoute, useRouter } from "vue-router";
import { message, Modal } from "ant-design-vue";
import { SearchOutlined, PlusOutlined } from "@ant-design/icons-vue";
import { useI18n } from "vue-i18n";
import DmAppTable from "@/components/Table/index.vue";
import type { DmTableColumn, DmTableQuery } from "@/components/Table/types";
import {
  deleteMerchantApi,
  getMerchantListApi,
  resetMerchantPasswordApi,
  type Merchant,
  type MerchantListQuery,
} from "@/api/merchant";
import utils from "@/utils";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
import { TABLE_PAGE_SIZE } from "@/constants/table";

interface MerchantRow extends Merchant {
  expireDateDisplay: string;
}
const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const setBreadcrumb = inject(MAIN_LAYOUT_BREADCRUMB);
const loading = ref(false);
const keyword = ref("");
const data = shallowRef<MerchantRow[]>([]);
const error = ref("");
const total = ref(0);
const query = reactive<MerchantListQuery>({
  pageNo: 1,
  pageSize: TABLE_PAGE_SIZE,
});
let requestVersion = 0;
const pendingIds = reactive(new Set<number>());
// 弹窗引用只用于卸载时清理，避免确认按钮在模块离开后继续执行请求。
const confirmations = new Set<ReturnType<typeof Modal.confirm>>();

/** 保留父列表实例，在二级页面返回后复用全部查询条件。 */
const isList = computed(() => route.name === "merchant-management");
const pagination = computed(() => ({
  current: query.pageNo,
  pageSize: query.pageSize,
  total: total.value,
}));
/** 列依赖语言变化，日期展示不覆盖 API 原始字段。 */
const columns = computed<DmTableColumn<MerchantRow>[]>(() => [
  {
    title: t("merchantManagement.table.name"),
    dataIndex: "merchantName",
    key: "merchantName",
    fixed: "left",
    className: "font-bold",
    width: 220,
    ellipsis: true,
  },
  {
    title: t("merchantManagement.table.contact"),
    dataIndex: "contact",
    key: "contact",
    width: 160,
    ellipsis: true,
  },
  {
    title: t("merchantManagement.table.contactWay"),
    dataIndex: "contactWay",
    key: "contactWay",
    width: 160,
  },
  {
    title: t("merchantManagement.table.expireDate"),
    dataIndex: "expireDate",
    key: "expireDate",
    width: 180,
    sorter: true,
    customRender: ({ record }) => record.expireDateDisplay,
  },
  {
    title: t("merchantManagement.table.actions"),
    key: "actions",
    className: "table-actions-cell",
    width: 200,
    fixed: "right",
  },
]);

/** 请求完成仅应用最新查询；删除使页码失效时回退并重新查询有效页。 */
async function load(): Promise<void> {
  const version = ++requestVersion;
  loading.value = true;
  error.value = "";
  try {
    const result = await getMerchantListApi({ ...query });
    if (version !== requestVersion) return;
    const lastPage = Math.max(1, Math.ceil(result.total / query.pageSize));
    if (query.pageNo > lastPage) {
      query.pageNo = lastPage;
      await load();
      return;
    }
    data.value = result.list.map((item) => ({
      ...item,
      expireDateDisplay: utils.formatDate(item.expireDate),
    }));
    total.value = result.total;
  } catch (cause) {
    if (version !== requestVersion) return;
    // 不把上一次查询结果冒充为当前搜索或分页的结果。
    data.value = [];
    total.value = 0;
    error.value =
      cause instanceof Error
        ? cause.message
        : t("merchantManagement.feedback.loadFailed");
  } finally {
    if (version === requestVersion) loading.value = false;
  }
}

/** 搜索与清空都提交当前关键词并从第一页开始。 */
function handleSearch(): void {
  query.keyword = keyword.value.trim() || undefined;
  query.pageNo = 1;
  void load();
}

/** 映射内置排序和分页参数；排序或每页条数变化时从第一页请求。 */
function handleFilter(payload: DmTableQuery): void {
  const sortOrder =
    payload.sorter?.field === "expireDate" ? payload.sorter.order : undefined;
  const ascSort = sortOrder ? sortOrder === "ascend" : undefined;
  const sortChanged = ascSort !== query.ascSort;
  // 无排序方向时清空两个参数，由接口恢复默认列表顺序。
  query.sortField = sortOrder ? "expireDate" : undefined;
  query.ascSort = ascSort;
  query.pageNo =
    !sortChanged && query.pageSize === payload.pagination.pageSize
      ? payload.pagination.current
      : 1;
  query.pageSize = payload.pagination.pageSize;
  void load();
}

/** 在已有商户模块内打开新增页，保留父列表状态。 */
function handleCreate(): void {
  void router.push({ name: "merchant-create" });
}
/** 编辑指定记录，不携带详情密码。 */
function handleEdit(record: Merchant): void {
  void router.push({ name: "merchant-edit", params: { id: record.id } });
}

/** 删除确认由 Promise 驱动 Loading；失败保留确认框，成功再刷新列表。 */
function handleDelete(record: Merchant): void {
  if (pendingIds.has(record.id)) return;
  const dialog = Modal.confirm({
    class: "app-delete-confirm",
    okButtonProps: { danger: true },
    okType: "primary",
    title: t("merchantManagement.delete.title"),
    content: t("merchantManagement.delete.confirm", {
      name: record.merchantName,
    }),
    okText: t("common.confirmAction"),
    cancelText: t("common.cancel"),
    async onOk() {
      if (pendingIds.has(record.id)) return;
      pendingIds.add(record.id);
      try {
        await deleteMerchantApi(record.id);
        message.success(t("merchantManagement.feedback.deleteSuccess"));
        await load();
      } catch (cause) {
        message.error(
          cause instanceof Error
            ? cause.message
            : t("merchantManagement.feedback.deleteFailed"),
        );
        throw cause;
      } finally {
        pendingIds.delete(record.id);
      }
    },
    afterClose: () => confirmations.delete(dialog),
  });
  confirmations.add(dialog);
}

/** 重置确认驱动真实接口请求；失败保留确认框，成功提示结果。 */
function handleResetPassword(record: Merchant): void {
  // 接口明确禁止重置系统商户；同一商户请求中避免再次打开确认框。
  if (record.id === 1 || pendingIds.has(record.id)) return;
  const dialog = Modal.confirm({
    title: t("merchantManagement.reset.title"),
    content: t("merchantManagement.reset.confirm", {
      name: record.merchantName,
    }),
    okText: t("common.confirm"),
    cancelText: t("common.cancel"),
    async onOk() {
      // 确认时再次检查，避免多个确认框对同一商户重复提交。
      if (pendingIds.has(record.id)) return;
      pendingIds.add(record.id);
      try {
        await resetMerchantPasswordApi(record.id);
        message.success(t("merchantManagement.feedback.resetSuccess"));
      } catch (cause) {
        message.error(
          cause instanceof Error
            ? cause.message
            : t("merchantManagement.feedback.resetFailed"),
        );
        throw cause;
      } finally {
        pendingIds.delete(record.id);
      }
    },
    afterClose: () => confirmations.delete(dialog),
  });
  confirmations.add(dialog);
}

/** 首次进入与二级页返回时加载列表；watch 随组件卸载自动释放。 */
watch(
  isList,
  (visible) => {
    if (visible) {
      setBreadcrumb?.(() => [
        {
          path: "/merchant-management",
          title: t("merchantManagement.table.title"),
        },
      ]);
      void load();
    }
  },
  { immediate: true },
);
// 失效未完成查询并销毁本页面的确认框，避免离开后操作旧记录。
onBeforeUnmount(() => {
  requestVersion += 1;
  confirmations.forEach((dialog) => dialog.destroy());
});
</script>

<template>
  <main class="merchant-management-page">
    <section v-show="isList" class="mm-list flex-column gap-16">
      <a-alert v-if="error" type="error" show-icon :message="error">
        <template #action
          ><a-button @click="load">{{
            t("merchantManagement.actions.retry")
          }}</a-button></template
        >
      </a-alert>
      <a-card class="mm-data flex-1" :bordered="false">
        <DmAppTable
          row-key="id"
          mode="service"
          :table-title="t('merchantManagement.table.title')"
          :columns="columns"
          :data-source="data"
          :loading="loading"
          :pagination="pagination"
          @filter="handleFilter"
        >
          <template #titleTool>
            <DmInput
              v-model:value="keyword"
              class="mm-search"
              :placeholder="t('merchantManagement.searchPlaceholder')"
              allow-clear
              size="large"
              @press-enter="handleSearch"
              @clear="handleSearch"
            >
              <template #prefix><SearchOutlined /></template>
            </DmInput>
            <a-button type="primary" size="large" @click="handleCreate"
              ><PlusOutlined />{{
                t("merchantManagement.actions.create")
              }}</a-button
            >
          </template>
          <template #bodyCell="{ column, record }">
            <div v-if="column.key === 'actions'" class="table-actions">
              <a-button
                type="link"
                size="small"
                :disabled="pendingIds.has(record.id)"
                @click="handleEdit(record)"
                >{{ t("merchantManagement.actions.edit") }}</a-button
              >
              <a-button
                type="link"
                size="small"
                :disabled="record.id === 1 || pendingIds.has(record.id)"
                @click="handleResetPassword(record)"
                >{{ t("merchantManagement.actions.resetPassword") }}</a-button
              >
              <a-button
                type="link"
                danger
                size="small"
                :disabled="pendingIds.has(record.id)"
                @click="handleDelete(record)"
                >{{ t("merchantManagement.actions.delete") }}</a-button
              >
            </div>
          </template>
        </DmAppTable>
      </a-card>
    </section>
    <router-view />
  </main>
</template>

<style scoped>
.merchant-management-page {
  height: 100%;
  min-height: 0;
  color: var(--dm-text);
}
.mm-list {
  height: 100%;
  min-height: 0;
}
.mm-data {
  min-height: 0;
  border-radius: 8px;
  background: var(--dm-bg-container);
}
.mm-data :deep(.ant-card-body) {
  height: 100%;
  /* 卡片内容由 Ant Design Vue 生成，统一设置标题、表格与分页的留白。 */
  padding: 20px;
}
.mm-search {
  width: max(15vw, 240px);
}
</style>
