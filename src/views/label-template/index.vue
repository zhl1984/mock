<script setup lang="ts">
import { computed, h, onMounted, ref, shallowRef, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import { message, Modal } from "ant-design-vue";
import { PlusOutlined, SearchOutlined } from "@ant-design/icons-vue";
import DmAppTable from "@/components/Table/index.vue";
import type { DmTableColumn } from "@/components/Table/types";
import {
  getLabelTemplateTypesApi,
  copyLabelTemplateApi,
  deleteLabelTemplateApi,
  type LabelTemplateRecord,
  type LabelTemplateTypeGroup,
} from "@/api/label-template";
import { useTemplateList } from "./useTemplateList";

const { t } = useI18n();
const router = useRouter();
const route = useRoute();
const {
  keyword,
  rows,
  loading,
  errorMessage,
  pagination,
  loadList,
  handleSearch,
  handleTableFilter,
} = useTemplateList();
const groups = shallowRef<LabelTemplateTypeGroup[]>([]);
const typeError = ref("");
const typesLoading = ref(true);
const busyId = ref("");
/** 子路由保留列表实例及公共表格的查询和字段管理状态。 */
const isChildPage = computed(
  () =>
    route.name === "label-template-edit" ||
    route.name === "label-template-create",
);
/** 类型候选与列表独立返回；候选就绪后补充分类展示，不改写业务原始字段。 */
const tableData = computed(() =>
  rows.value.map((row) => ({
    ...row,
    categoryNameDisplay:
      groups.value.find((group) =>
        group.types.some((type) => type.id === row.typeId),
      )?.name ?? row.categoryName,
    modelMatchedDisplay: t(
      row.modelMatched ? "labelTemplate.matched" : "labelTemplate.unmatched",
    ),
  })),
);
/** 仅配置业务列，分页、筛选浮层及字段管理完全复用项目列表组件。 */
const columns = computed<DmTableColumn<(typeof tableData.value)[number]>[]>(
  () => [
    {
      title: t("labelTemplate.table.id"),
      key: "id",
      dataIndex: "id",
      width: 100,
    },
    {
      title: t("labelTemplate.table.name"),
      key: "name",
      dataIndex: "name",
      width: 220,
      className: "font-bold",
      ellipsis: true,
    },
    {
      title: t("labelTemplate.table.category"),
      key: "categoryId",
      dataIndex: "categoryId",
      width: 140,
      customRender: ({ record }) => record.categoryNameDisplay,
      // 直接复用表格原生复选筛选，确认后一次提交全部选中的类型。
      filterMultiple: true,
      filters: groups.value.map((group) => ({
        text: group.name,
        value: group.id,
      })),
    },
    {
      title: t("labelTemplate.table.modelMatched"),
      key: "modelMatched",
      dataIndex: "modelMatched",
      width: 120,
      customRender: ({ record }) => record.modelMatchedDisplay,
      filterMultiple: true,
      filters: [
        { text: t("labelTemplate.matched"), value: "true" },
        { text: t("labelTemplate.unmatched"), value: "false" },
      ],
    },
    {
      title: t("labelTemplate.table.creator"),
      key: "creatorName",
      dataIndex: "creatorName",
      width: 130,
      ellipsis: true,
    },
    {
      title: t("labelTemplate.table.description"),
      key: "description",
      dataIndex: "description",
      width: 260,
      ellipsis: true,
      // 描述允许留空，用节点保留空白，避免公共表格补充默认占位符。
      customRender: ({ record }) => h("span", record.description),
    },
    {
      title: t("labelTemplate.table.actions"),
      key: "actions",
      className: "table-actions-cell",
      width: 190,
      fixed: "right",
    },
  ],
);

/** 未知异常统一回退模块提示，不展示内部对象。 */
function errorText(error: unknown, key: string) {
  return error instanceof Error ? error.message : t(key);
}
/** 浮层挂到本页根节点，使宽度覆盖仅作用于模板列表且避开表体滚动裁切。 */
function getFilterPopupContainer(trigger: HTMLElement): HTMLElement {
  return trigger.closest<HTMLElement>(".label-template-page") ?? document.body;
}
/** 分类仅从类型接口加载，失败可独立重试，不阻断列表加载。 */
async function loadTypes() {
  // 字段管理器保留首次列配置，待候选加载结束再挂载，避免捕获空筛选选项。
  // 重试会重建表格，同步清除查询筛选，避免控件已清空而请求仍携带隐藏条件。
  handleTableFilter({
    filters: {},
    pagination: { current: 1, pageSize: pagination.pageSize },
  });
  typesLoading.value = true;
  typeError.value = "";
  try {
    groups.value = await getLabelTemplateTypesApi();
  } catch (error) {
    typeError.value = errorText(error, "labelTemplate.feedback.loadFailed");
    message.error(typeError.value);
  } finally {
    typesLoading.value = false;
  }
}
/** 创建成功刷新第一页，保留用户现有筛选条件。 */
function handleCreated() {
  pagination.current = 1;
}
/** 新增页通过子路由独立承载表单，保留父列表状态。 */
function handleCreate() {
  void router.push({ name: "label-template-create" });
}
/** 列表仅在后端明确授权时允许编辑，入口防止绕过按钮禁用状态。 */
function handleEdit(record: LabelTemplateRecord) {
  if (busyId.value || record.modifiable !== true) return;
  void router.push({ name: "label-template-edit", params: { id: record.id } });
}
/** 复制成功进入独立副本，忙碌时防止重复创建。 */
async function handleCopy(record: LabelTemplateRecord) {
  if (busyId.value) return;
  busyId.value = record.id;
  try {
    const copy = await copyLabelTemplateApi(record.id);
    // 副本不继承原模板引用状态，详情没有列表授权字段，直接打开新副本。
    void router.push({ name: "label-template-edit", params: { id: copy.id } });
  } catch (error) {
    message.error(errorText(error, "labelTemplate.feedback.copyFailed"));
  } finally {
    busyId.value = "";
  }
}
/** 删除二次确认，失败保留确认框和原记录，成功刷新有效分页。 */
function handleDelete(record: LabelTemplateRecord) {
  if (busyId.value || record.modifiable !== true) return;
  Modal.confirm({
    class: "app-delete-confirm",
    okButtonProps: { danger: true, size: "middle" },
    cancelButtonProps: { size: "middle" },
    okType: "primary",
    title: t("labelTemplate.actions.delete"),
    content: t("labelTemplate.deleteConfirm", { name: record.name }),
    okText: t("common.confirmAction"),
    cancelText: t("common.cancel"),
    async onOk() {
      // 确认框期间列表可能刷新；只采用当前记录，服务端仍负责最终并发校验。
      if (
        busyId.value ||
        rows.value.find((row) => row.id === record.id)?.modifiable !== true
      ) {
        return;
      }
      busyId.value = record.id;
      try {
        await deleteLabelTemplateApi(record.id);
        await loadList();
        message.success(t("labelTemplate.feedback.deleteSuccess"));
      } catch (error) {
        message.error(errorText(error, "labelTemplate.feedback.deleteFailed"));
        throw error;
      } finally {
        busyId.value = "";
      }
    },
  });
}
/** 首次直达子页不请求隐藏列表，返回后再加载。 */
onMounted(() => {
  void loadTypes();
  if (!isChildPage.value) void loadList();
});
/** 返回列表时刷新副本；监听随组件实例自动销毁。 */
watch(isChildPage, (editing, previous) => {
  if (!editing && previous) void loadList();
});
</script>

<template>
  <div class="label-template-page">
    <section v-show="!isChildPage" class="lt-list flex-column gap-16 pd-20">
      <DmAppTable
        v-if="!typesLoading"
        row-key="id"
        :table-title="t('labelTemplate.title')"
        :columns="columns"
        :data-source="tableData"
        mode="service"
        :get-popup-container="getFilterPopupContainer"
        :loading="loading"
        :scroll="{ x: 1160 }"
        :pagination="pagination"
        @filter="handleTableFilter"
      >
        <template #titleTool>
          <a-button v-if="typeError" @click="loadTypes">{{
            t("labelTemplate.actions.retry")
          }}</a-button>
          <DmInput
            v-model:value="keyword"
            class="lt-keyword"
            :maxlength="50"
            :placeholder="t('labelTemplate.searchPlaceholder')"
            size="large"
            allow-clear
            @clear="handleSearch"
            @press-enter="handleSearch"
            ><template #prefix><SearchOutlined /></template
          ></DmInput>
          <a-button type="primary" size="large" @click="handleCreate"
            ><PlusOutlined />{{ t("labelTemplate.actions.create") }}</a-button
          >
        </template>
        <template #emptyText
          ><a-empty :description="t('labelTemplate.empty')"
            ><a-button v-if="errorMessage" @click="loadList">{{
              t("labelTemplate.actions.retry")
            }}</a-button></a-empty
          ></template
        >
        <template #bodyCell="{ column, record }">
          <div v-if="column.key === 'actions'" class="table-actions">
            <a-button
              type="link"
              size="small"
              :disabled="!!busyId || record.modifiable !== true"
              @click="handleEdit(record)"
              >{{ t("labelTemplate.actions.edit") }}</a-button
            >
            <a-button
              type="link"
              size="small"
              :disabled="!!busyId"
              @click="handleCopy(record)"
              >{{ t("labelTemplate.actions.copy") }}</a-button
            >
            <a-button
              type="link"
              size="small"
              danger
              :disabled="!!busyId || record.modifiable !== true"
              @click="handleDelete(record)"
              >{{ t("labelTemplate.actions.delete") }}</a-button
            >
          </div>
        </template>
      </DmAppTable>
      <a-spin v-else class="flex-center flex-1" />
    </section>
    <router-view @created="handleCreated" />
  </div>
</template>

<style scoped>
.label-template-page {
  position: relative;
  width: 100%;
  height: 100%;
  min-height: 0;
}
/* 原生浮层默认 120px；按本页设计扩为两倍，保留复选与确认/重置布局。 */
.label-template-page :deep(.ant-table-filter-dropdown) {
  min-width: 240px;
}
.lt-list {
  overflow: hidden;
  height: 100%;
  background: var(--dm-bg-container);
  border-radius: 8px;
}
.lt-keyword {
  width: min(240px, 100%);
  max-width: 400px;
}
</style>
