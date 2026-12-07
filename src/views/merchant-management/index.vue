<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";
import { message, Modal } from "ant-design-vue";
import { SearchOutlined, PlusOutlined } from "@ant-design/icons-vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import DmAppTable from "@/components/Table/index.vue";
import type { DmTableColumn } from "@/components/Table/types";
import {
  deleteMerchantApi,
  getMerchantListApi,
  updateMerchantApi,
  type Merchant,
} from "@/api/merchant";
const { t } = useI18n();
const router = useRouter();
const loading = ref(false);
const keyword = ref("");
const data = ref<Merchant[]>([]);
const pagination = reactive({ current: 1, pageSize: 10, total: 0 });
let latestLoad = 0;
const columns = computed<DmTableColumn<Merchant>[]>(() => [
  {
    title: t("merchantManagement.table.name"),
    dataIndex: "merchantName",
    key: "merchantName",
    fixed: "left",
    className: "font-bold",
    width: 200,
  },
  {
    title: t("merchantManagement.table.contact"),
    dataIndex: "contact",
    key: "contact",
    width: 200,
  },
  {
    title: t("merchantManagement.table.contactWay"),
    dataIndex: "contactWay",
    key: "contactWay",
    width: 120,
  },
  {
    title: t("merchantManagement.table.expireDate"),
    dataIndex: "expireDate",
    key: "expireDate",
    width: 120,
  },
  {
    title: t("merchantManagement.table.actions"),
    key: "actions",
    className: "table-actions-cell",
    width: 190,
    fixed: "right",
  },
]);
/** 按搜索、排序和分页条件加载商户。 */
async function load() {
  const request = ++latestLoad;
  const query = {
    keyword: keyword.value || undefined,
    pageNo: pagination.current,
    pageSize: pagination.pageSize,
  };
  loading.value = true;
  try {
    let result = await getMerchantListApi(query);
    if (request !== latestLoad) return;
    const lastPage = Math.max(1, Math.ceil(result.total / query.pageSize));
    const page = Math.min(query.pageNo, lastPage);
    // 末页为空时先查询有效页，再一起更新页码与记录。
    if (page !== query.pageNo) {
      result = await getMerchantListApi({ ...query, pageNo: page });
      if (request !== latestLoad) return;
    }
    pagination.current = page;
    data.value = result.list;
    pagination.total = result.total;
  } catch (e) {
    if (request !== latestLoad) return;
    message.error(
      e instanceof Error
        ? e.message
        : t("merchantManagement.feedback.loadFailed"),
    );
  } finally {
    if (request === latestLoad) loading.value = false;
  }
}
function search() {
  pagination.current = 1;
  void load();
}
function handleFilter(payload: {
  action?: string;
  pagination?: { current?: number; pageSize?: number };
}) {
  if (payload.pagination) {
    pagination.current = payload.pagination.current ?? 1;
    pagination.pageSize = payload.pagination.pageSize ?? 10;
    void load();
  }
}
/** 跳转编辑商户二级页面。 */
function goEdit(record: Merchant) {
  void router.push({
    name: "merchant-management-edit",
    params: { id: record.id },
  });
}

/** 重置密码使用的默认值；设计稿为 123456，复杂度策略需与后端确认后调整。 */
const RESET_PASSWORD_DEFAULT = "123456";

/** 弹出二次确认后重置商户密码为默认值。 */
function resetPassword(record: Merchant) {
  Modal.confirm({
    title: t("merchantManagement.reset.title"),
    content: t("merchantManagement.reset.confirm", {
      name: record.merchantName,
    }),
    okText: t("merchantManagement.reset.okText"),
    cancelText: t("merchantManagement.formPage.cancel"),
    onOk: async () => {
      await updateMerchantApi(record.id, {
        merchantName: record.merchantName,
        expireDate: record.expireDate,
        contact: record.contact,
        contactWay: record.contactWay,
        loginName: record.loginName,
        loginPassword: RESET_PASSWORD_DEFAULT,
      });
      message.success(t("merchantManagement.reset.success"));
    },
  });
}
/** 跳转新增商户二级页面。 */
function goCreate() {
  void router.push({ name: "merchant-management-create" });
}
function remove(record: Merchant) {
  Modal.confirm({
    title: t("merchantManagement.delete.title"),
    content: t("merchantManagement.delete.confirm", {
      name: record.merchantName,
    }),
    okType: "danger",
    onOk: async () => {
      await deleteMerchantApi(record.id);
      await load();
      message.success(t("merchantManagement.feedback.deleteSuccess"));
    },
  });
}
onMounted(load);
</script>
<template>
  <main class="merchant-management-page">
    <a-card
      class="merchant-management-data management-list-card"
      :bordered="false"
    >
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
            class="mm-search management-list-search"
            :placeholder="t('merchantManagement.searchPlaceholder')"
            allow-clear
            size="large"
            @press-enter="search"
            @clear="search"
          >
            <template #prefix> <SearchOutlined /> </template> </DmInput
          ><a-button type="primary" size="large" @click="goCreate">
            <PlusOutlined />
            {{ t("merchantManagement.actions.create") }}
          </a-button> </template
        ><template #bodyCell="{ column, record }"
          ><template v-if="column.key === 'actions'">
            <div class="table-actions">
              <a-button type="link" size="small" @click="goEdit(record)">{{
                t("merchantManagement.actions.edit")
              }}</a-button
              ><a-button
                type="link"
                size="small"
                @click="resetPassword(record)"
                >{{ t("merchantManagement.actions.reset") }}</a-button
              ><a-button
                type="link"
                danger
                size="small"
                @click="remove(record)"
                >{{ t("merchantManagement.actions.delete") }}</a-button
              >
            </div>
          </template></template
        ></DmAppTable
      >
    </a-card>
  </main>
</template>
<style scoped>
.merchant-management-page {
  height: 100%;
  color: var(--dm-text);
}

.merchant-management-data {
  height: 100%;
  background: var(--dm-bg-container);
}

.merchant-management-data :deep(.ant-card-body) {
  height: 100%;
}
</style>
