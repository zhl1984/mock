<script setup lang="ts">
import { computed } from "vue";
import { PlusOutlined } from "@ant-design/icons-vue";
import { Modal } from "ant-design-vue";
import { useI18n } from "vue-i18n";
import DmAppTable from "@/components/Table/index.vue";
import type { DmTableColumn, DmTableQuery } from "@/components/Table/types";
import type { ModelRecord } from "@/views/model-config/types";
const props = defineProps<{ loading?: boolean; models: ModelRecord[]; pageNo: number; pageSize: number; total: number }>();
const emit = defineEmits<{ (event: "create"): void; (event: "delete", model: ModelRecord): void; (event: "edit", model: ModelRecord): void; (event: "view", model: ModelRecord): void; (event: "paginationChange", page: number, size: number): void }>();
const { t } = useI18n();
const columns = computed<DmTableColumn<ModelRecord>[]>(() => [
  { title: t("modelConfig.connectModal.name"), dataIndex: "name", key: "name", className: "table-bold-cell", fixed: "left", width: 240 },
  { title: t("modelConfig.connectModal.purpose"), dataIndex: "description", key: "description", width: 220 },
  { title: t("modelConfig.modelList.selfIterationStatus"), dataIndex: "status", key: "iteration", width: 180 },
  { title: t("modelConfig.modelList.accessTime"), dataIndex: "updatedAt", key: "updatedAt", width: 200 },
  { title: t("modelConfig.modelList.confidence"), dataIndex: "confidence", key: "confidence", width: 160 },
  { title: t("modelConfig.modelList.actions"), key: "actions", className: "table-actions-cell", fixed: "right", width: 180 },
]);
/** 通知页面层按统一 Table 的服务端分页参数重新请求。 */
function handleTableFilter(query: DmTableQuery): void { emit("paginationChange", query.pagination.current, query.pagination.pageSize); }
/** 打开删除确认并通知页面层执行删除。 */
function handleDeleteModel(model: ModelRecord): void { Modal.confirm({ title: t("modelConfig.deleteModal.title"), content: t("modelConfig.deleteModal.description", { name: model.name }), okText: t("modelConfig.deleteModal.confirm"), cancelText: t("modelConfig.connectModal.cancel"), okButtonProps: { danger: true }, centered: true, onOk: () => emit("delete", model) }); }
</script>
<template>
  <a-card :bordered="false" class="model-list-table-card">
    <DmAppTable row-key="key" :table-title="t('modelConfig.modelList.title')" :columns="columns" :data-source="props.models" :loading="props.loading" mode="service" :pagination="{ current: props.pageNo, pageSize: props.pageSize, total: props.total, showSizeChanger: true, pageSizeOptions: ['5', '10', '20', '50', '100'] }" :scroll="{ x: 1280 }" @filter="handleTableFilter">
      <template #titleTool>
        <a-button type="primary" size="large" @click="emit('create')">
          <template #icon><PlusOutlined /></template>
          {{ t("modelConfig.addModel") }}
        </a-button>
      </template>
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'description'"><span class="model-purpose">{{ record.description || "-" }}</span></template>
        <template v-else-if="column.key === 'iteration'"><a-tag :class="['model-status', record.status]">{{ t(`modelConfig.modelList.status.${record.status}`) }}</a-tag></template>
        <template v-else-if="column.key === 'actions'"><div class="table-actions"><a-button type="link" @click="emit('view', record as ModelRecord)">{{ t("modelConfig.modelList.view") }}</a-button><a-button type="link" @click="emit('edit', record as ModelRecord)">{{ t("modelConfig.modelList.edit") }}</a-button><a-button type="link" danger @click="handleDeleteModel(record as ModelRecord)">{{ t("modelConfig.modelList.delete") }}</a-button></div></template>
      </template>
    </DmAppTable>
  </a-card>
</template>
<style scoped lang="less">
.model-list-table-card { height: 100%; min-height: 0; border-radius: 12px; background: var(--dm-bg-container); }
.model-list-table-card :deep(.ant-card-body) { height: 100%; min-height: 0; padding: 20px; }
.model-purpose { display: block; overflow: hidden; color: var(--dm-text-2); text-overflow: ellipsis; white-space: nowrap; }
.model-status { margin: 0; border: 0; }
.model-status.ready { background: var(--dm-success-bg); color: var(--dm-success); }
.model-status.notReady { background: var(--dm-warning-bg); color: var(--dm-warning); }
.model-status.unsupported { background: var(--dm-fill-3); color: var(--dm-text-3); }
</style>
