<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { PlusOutlined, SearchOutlined } from "@ant-design/icons-vue";
import { Modal } from "ant-design-vue";
import { useI18n } from "vue-i18n";
import DmAppTable from "@/components/Table/index.vue";
import type { DmTableColumn, DmTableQuery } from "@/components/Table/types";
import type { ModelRecord } from "@/views/model-config/types";
import { isSearchModelId } from "../search-models";
const props = defineProps<{
  keyword?: string;
  loading?: boolean;
  models: ModelRecord[];
  pageNo: number;
  pageSize: number;
  pendingSearchModelKey?: string;
  selfIterationEnabled?: boolean;
  total: number;
}>();
const emit = defineEmits<{
  (event: "create"): void;
  (event: "delete", model: ModelRecord): void;
  (event: "edit", model: ModelRecord): void;
  (event: "iterationFilterChange", value: boolean | undefined): void;
  (event: "paginationChange", page: number, size: number): void;
  (event: "search", value: string): void;
  (event: "toggleSearchModel", model: ModelRecord): void;
  (event: "view", model: ModelRecord): void;
}>();
const { t } = useI18n();
const searchKeyword = ref(props.keyword ?? "");
watch(
  () => props.keyword,
  (value) => {
    searchKeyword.value = value ?? "";
  },
);
const columns = computed<DmTableColumn<ModelRecord>[]>(() => [
  {
    title: t("modelConfig.connectModal.name"),
    dataIndex: "name",
    key: "name",
    className: "table-bold-cell",
    fixed: "left",
    width: 240,
  },
  {
    title: t("modelConfig.modelList.selfIterationStatus"),
    dataIndex: "status",
    key: "iteration",
    width: 180,
    dmFilter: {
      type: "enum",
      options: [
        {
          label: t("modelConfig.modelList.iterationOptions.enabled"),
          value: "enabled",
        },
        {
          label: t("modelConfig.modelList.iterationOptions.disabled"),
          value: "disabled",
        },
      ],
    },
  },
  {
    title: t("modelConfig.modelList.accessTime"),
    dataIndex: "updatedAt",
    key: "updatedAt",
    width: 200,
  },
  {
    title: t("modelConfig.modelList.confidence"),
    dataIndex: "confidence",
    key: "confidence",
    width: 160,
  },
  {
    title: t("modelConfig.connectModal.pagePurpose"),
    dataIndex: "description",
    key: "description",
    width: 220,
  },
  {
    title: t("modelConfig.modelList.actions"),
    key: "actions",
    className: "table-actions-cell",
    fixed: "right",
    width: 180,
  },
]);
/** 提交去除首尾空格的模型名称关键词。 */
function handleSearch(): void {
  emit("search", searchKeyword.value.trim());
}
/** Ant Input 清空时通过 change 事件显式恢复无关键词查询。 */
function handleSearchInputChange(event: Event): void {
  const value = (event.target as HTMLInputElement | null)?.value;
  if (value !== "") return;
  searchKeyword.value = "";
  emit("search", "");
}
/** 将开关筛选映射为布尔值；全选或清空表示不限制开启状态。 */
function resolveIterationFilter(value: unknown): boolean | undefined {
  const values = Array.isArray(value) ? value.flat() : [value];
  if (values.length !== 1) return undefined;
  if (values[0] === "enabled" || values[0] === true) return true;
  if (values[0] === "disabled" || values[0] === false) return false;
  return undefined;
}

/** 表头筛选变化重置到第一页，普通分页只更新当前页。 */
function handleTableFilter(query: DmTableQuery): void {
  const hasIterationFilter = Object.prototype.hasOwnProperty.call(
    query.filters,
    "iteration",
  );
  const nextValue = hasIterationFilter
    ? resolveIterationFilter(query.filters.iteration)
    : props.selfIterationEnabled;
  if (nextValue !== props.selfIterationEnabled) {
    emit("iterationFilterChange", nextValue);
    return;
  }
  emit("paginationChange", query.pagination.current, query.pagination.pageSize);
}
/** 打开删除确认并通知页面层执行删除。 */
function handleDeleteModel(model: ModelRecord): void {
  Modal.confirm({
    title: t("modelConfig.deleteModal.title"),
    content: t("modelConfig.deleteModal.description", { name: model.name }),
    okText: t("modelConfig.deleteModal.confirm"),
    cancelText: t("modelConfig.connectModal.cancel"),
    okButtonProps: { danger: true },
    centered: true,
    onOk: () => emit("delete", model),
  });
}
</script>
<template>
  <a-card :bordered="false" class="model-list-table-card management-list-card">
    <DmAppTable
      row-key="key"
      :table-title="t('modelConfig.modelList.title')"
      :columns="columns"
      :data-source="props.models"
      :loading="props.loading"
      mode="service"
      :pagination="{
        current: props.pageNo,
        pageSize: props.pageSize,
        total: props.total,
        showSizeChanger: true,
        pageSizeOptions: ['5', '10', '20', '50', '100'],
      }"
      :scroll="{ x: 1280 }"
      @filter="handleTableFilter"
    >
      <template #titleTool>
        <a-input
          v-model:value="searchKeyword"
          class="model-list-search management-list-search"
          :placeholder="t('modelConfig.modelList.searchPlaceholder')"
          allow-clear
          size="large"
          @change="handleSearchInputChange"
          @press-enter="handleSearch"
        >
          <template #prefix><SearchOutlined /></template>
        </a-input>
        <a-button type="primary" size="large" @click="emit('create')">
          <template #icon><PlusOutlined /></template>
          {{ t("modelConfig.connectModel") }}
        </a-button>
      </template>
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'description'"
          ><span class="model-purpose">{{
            record.description || "-"
          }}</span></template
        >
        <template v-else-if="column.key === 'iteration'"
          ><span v-if="isSearchModelId(record.key)">-</span
          ><a-tag v-else :class="['model-status', record.status]">{{
            t(`modelConfig.modelList.status.${record.status}`)
          }}</a-tag></template
        >
        <template v-else-if="column.key === 'actions'"
          ><div class="table-actions">
            <a-button
              type="link"
              size="small"
              @click="emit('view', record as ModelRecord)"
              >{{ t("modelConfig.modelList.view") }}</a-button
            ><a-button
              type="link"
              size="small"
              @click="emit('edit', record as ModelRecord)"
              >{{ t("modelConfig.modelList.edit") }}</a-button
            ><a-button
              v-if="record.searchEnabled !== undefined"
              type="link"
              size="small"
              :loading="record.key === props.pendingSearchModelKey"
              :disabled="Boolean(props.pendingSearchModelKey)"
              @click="emit('toggleSearchModel', record as ModelRecord)"
              >{{
                t(
                  record.searchEnabled
                    ? "modelConfig.modelList.iterationOptions.disabled"
                    : "modelConfig.modelList.iterationOptions.enabled",
                )
              }}</a-button
            ><a-button
              v-else-if="!isSearchModelId(record.key)"
              type="link"
              size="small"
              danger
              @click="handleDeleteModel(record as ModelRecord)"
              >{{ t("modelConfig.modelList.delete") }}</a-button
            >
          </div></template
        >
      </template>
    </DmAppTable>
  </a-card>
</template>
<style scoped lang="less">
.model-list-table-card {
  height: 100%;
  min-height: 0;
  border-radius: 12px;
  background: var(--dm-bg-container);
}
.model-list-table-card :deep(.ant-card-body) {
  height: 100%;
  min-height: 0;
  padding: 20px;
}
.model-purpose {
  display: block;
  overflow: hidden;
  color: var(--dm-text-2);
  text-overflow: ellipsis;
  white-space: nowrap;
}
.model-status {
  margin: 0;
  border: 0;
  padding-inline: 0;
}
.model-status.ready {
  background: var(--dm-success-bg);
  color: var(--dm-success);
}
.model-status.notReady {
  background: var(--dm-warning-bg);
  color: var(--dm-warning);
}
.table-actions {
  display: flex;
  align-items: center;
  white-space: nowrap;
}
</style>
