<script setup lang="ts">
import { computed, onMounted, ref, shallowRef, watch } from "vue";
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
import { useUserStore } from "@/stores/user";
import CreateTemplateModal from "./components/CreateTemplateModal.vue";
import { useTemplateList } from "./useTemplateList";

const { t } = useI18n();
const router = useRouter();
const route = useRoute();
const userStore = useUserStore();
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
const creating = ref(false);
const busyId = ref("");
/** 子路由保留列表实例及公共表格的查询和字段管理状态。 */
const isEditing = computed(() => route.name === "label-template-edit");
/** 显示文案在业务层生成，不改写 API 原始布尔字段。 */
const tableData = computed(() =>
  rows.value.map((row) => ({
    ...row,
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
      customRender: ({ record }) => record.categoryName,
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
  } finally {
    typesLoading.value = false;
  }
}
/** 创建成功刷新第一页，保留用户现有筛选条件。 */
function handleCreated() {
  creating.value = false;
  pagination.current = 1;
  void loadList();
}
/** 阶段 2 仅进入基础信息占位页，完整编辑草稿留待阶段 3。 */
function handleEdit(record: LabelTemplateRecord) {
  // TODO：后台引用状态确定后，进行中项目引用的模板需禁用编辑按钮及入口。
  void router.push({ name: "label-template-edit", params: { id: record.id } });
}
/** 复制成功进入独立副本，忙碌时防止重复创建。 */
async function handleCopy(record: LabelTemplateRecord) {
  if (busyId.value) return;
  busyId.value = record.id;
  try {
    const copy = await copyLabelTemplateApi(
      record.id,
      userStore.user?.userName ?? "",
    );
    handleEdit(copy);
  } catch (error) {
    message.error(errorText(error, "labelTemplate.feedback.copyFailed"));
  } finally {
    busyId.value = "";
  }
}
/** 删除二次确认，失败保留确认框和原记录，成功刷新有效分页。 */
function handleDelete(record: LabelTemplateRecord) {
  if (busyId.value) return;
  // TODO：按后端进行中引用状态置灰，不从前端推算；复制不增加引用限制。
  Modal.confirm({
    title: t("labelTemplate.actions.delete"),
    content: t("labelTemplate.deleteConfirm", { name: record.name }),
    okType: "danger",
    okText: t("labelTemplate.actions.confirm"),
    cancelText: t("labelTemplate.actions.cancel"),
    async onOk() {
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
  if (!isEditing.value) void loadList();
});
/** 返回列表时刷新副本；监听随组件实例自动销毁。 */
watch(isEditing, (editing, previous) => {
  if (!editing && previous) void loadList();
});
</script>

<template>
  <div class="label-template-page">
    <section v-show="!isEditing" class="lt-list flex-column gap-16 pd-20">
      <a-alert v-if="typeError" type="error" show-icon :message="typeError">
        <template #action
          ><a-button size="small" @click="loadTypes">{{
            t("labelTemplate.actions.retry")
          }}</a-button></template
        >
      </a-alert>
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
          <a-button type="primary" size="large" @click="creating = true"
            ><PlusOutlined />{{ t("labelTemplate.actions.create") }}</a-button
          >
        </template>
        <template #emptyText
          ><a-empty :description="errorMessage || t('labelTemplate.empty')"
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
              :disabled="!!busyId"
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
              :disabled="!!busyId"
              @click="handleDelete(record)"
              >{{ t("labelTemplate.actions.delete") }}</a-button
            >
          </div>
        </template>
      </DmAppTable>
      <a-spin v-else class="flex-center flex-1" />
    </section>
    <CreateTemplateModal v-model:open="creating" @saved="handleCreated" />
    <router-view />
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
  width: max(20vw, 200px);
}
</style>
