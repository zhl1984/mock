<script setup lang="ts">
import { computed, h, ref } from "vue";
import {
  DeleteOutlined,
  EditOutlined,
  ExclamationCircleFilled,
  PlusOutlined,
  SearchOutlined,
} from "@ant-design/icons-vue";
import { Modal } from "ant-design-vue";
import { useI18n } from "vue-i18n";
import { DEFAULT_EMPTY_TEXT } from "@/constants/format";
import type { ModelRecord } from "@/views/model-config/types";

const props = defineProps<{
  loading?: boolean;
  models: ModelRecord[];
  pageNo: number;
  pageSize: number;
  searchValue: string;
  total: number;
}>();
const emit = defineEmits<{
  (event: "create"): void;
  (event: "delete", model: ModelRecord): void;
  (event: "edit", model: ModelRecord): void;
  (event: "view", model: ModelRecord): void;
  (event: "filterChange", value: string): void;
  (event: "pageChange", page: number, size: number): void;
  (event: "search", value: string): void;
  (event: "update:searchValue", value: string): void;
}>();
const { t } = useI18n();
const filter = ref("all");
const filterOptions = computed(() => [
  { value: "all", label: t("modelConfig.modelList.filter.all") },
  { value: "true", label: t("modelConfig.modelList.filter.enabled") },
  { value: "false", label: t("modelConfig.modelList.filter.disabled") },
]);
const iterationStatusClass = {
  ready: "dm-tag-3",
  notReady: "dm-tag-5",
  unsupported: "dm-tag-5",
} as const;

/** 清空搜索词时立即恢复完整结果。 */
function handleSearchInput(value: string): void {
  emit("update:searchValue", value);
  if (value === "") emit("search", "");
}
/** 筛选交由页面请求服务端完整结果。 */
function handleFilterChange(value: string): void {
  filter.value = value;
  emit("filterChange", value);
}
/** 将分页变化交给页面加载对应数据。 */
function handlePageChange(page: number, size: number): void {
  emit("pageChange", page, size);
}
/** 删除前确认目标并使用危险操作样式。 */
function handleDeleteModel(model: ModelRecord): void {
  Modal.confirm({
    class: "app-delete-confirm",
    icon: h(ExclamationCircleFilled),
    okType: "primary",
    title: t("modelConfig.deleteModal.title"),
    content: t("modelConfig.deleteModal.description", { name: model.name }),
    okText: t("common.confirmAction"),
    cancelText: t("common.cancel"),
    okButtonProps: { danger: true },
    centered: true,
    onOk: () => emit("delete", model),
  });
}
/** 分页器展示服务端结果范围。 */
function showTotal(total: number, range: [number, number]): string {
  return t("modelConfig.modelList.paginationTotal", {
    start: range[0],
    end: range[1],
    total,
  });
}
</script>

<template>
  <a-card :bordered="false" class="model-list-table-card">
    <div class="mlp-header">
      <h2 class="mlp-title font-xl">{{ t("modelConfig.modelList.title") }}</h2>
      <div class="mlp-tools">
        <a-input
          :value="props.searchValue"
          class="mlp-search"
          :placeholder="t('modelConfig.modelList.searchPlaceholder')"
          allow-clear
          size="large"
          @update:value="handleSearchInput"
          @press-enter="emit('search', props.searchValue)"
        >
          <template #prefix><SearchOutlined /></template>
        </a-input>
        <a-select
          :value="filter"
          class="mlp-filter"
          size="large"
          :options="filterOptions"
          @change="handleFilterChange"
        />
        <a-button type="primary" size="large" @click="emit('create')">
          <template #icon><PlusOutlined /></template
          >{{ t("modelConfig.connectModel") }}
        </a-button>
      </div>
    </div>
    <a-spin :spinning="props.loading" wrapper-class-name="mlp-content">
      <div v-if="props.models.length" class="mlp-grid">
        <article
          v-for="model in props.models"
          :key="model.key"
          class="mlp-card"
        >
          <div class="mlp-card-header">
            <a-tooltip :title="model.name"
              ><button
                type="button"
                class="mlp-name font-md"
                @click="emit('view', model)"
              >
                {{ model.name }}
              </button></a-tooltip
            >
            <div class="mlp-actions">
              <a-tooltip :title="t('modelConfig.modelList.edit')"
                ><a-button
                  class="icon-btn"
                  type="text"
                  :aria-label="t('modelConfig.modelList.edit')"
                  @click="emit('edit', model)"
                  ><template #icon><EditOutlined /></template></a-button
              ></a-tooltip>
              <a-tooltip :title="t('modelConfig.modelList.delete')"
                ><a-button
                  class="icon-btn"
                  type="text"
                  danger
                  :aria-label="t('modelConfig.modelList.delete')"
                  @click="handleDeleteModel(model)"
                  ><template #icon><DeleteOutlined /></template></a-button
              ></a-tooltip>
            </div>
          </div>
          <dl class="mlp-fields">
            <div class="mlp-field">
              <dt>{{ t("modelConfig.modelList.selfIterationStatus") }}</dt>
              <dd>
                <a-tag :class="iterationStatusClass[model.status]">{{
                  t(`modelConfig.modelList.status.${model.status}`)
                }}</a-tag>
              </dd>
            </div>
            <div class="mlp-field">
              <dt>{{ t("modelConfig.modelList.accessTime") }}</dt>
              <dd :title="model.updatedAt">{{ model.updatedAt }}</dd>
            </div>
            <div class="mlp-field">
              <dt>{{ t("modelConfig.modelList.description") }}</dt>
              <dd :title="model.description">
                {{ model.description || DEFAULT_EMPTY_TEXT }}
              </dd>
            </div>
            <div class="mlp-field">
              <dt>{{ t("modelConfig.modelList.modelStatus") }}</dt>
              <dd class="mlp-switch">
                <a-tooltip :title="t('modelConfig.modelList.statusUnavailable')"
                  ><a-switch
                    v-if="model.modelEnabled !== null"
                    :checked="model.modelEnabled"
                    disabled
                    :aria-label="t('modelConfig.modelList.modelStatus')"
                  /><span v-else>{{ DEFAULT_EMPTY_TEXT }}</span></a-tooltip
                >
              </dd>
            </div>
          </dl>
        </article>
      </div>
      <a-empty v-else :description="t('modelConfig.modelList.empty')" />
    </a-spin>
    <a-pagination
      class="mlp-pagination"
      :current="props.pageNo"
      :page-size="props.pageSize"
      :total="props.total"
      :show-total="showTotal"
      show-size-changer
      :page-size-options="['5', '10', '20', '50', '100']"
      @change="handlePageChange"
    />
  </a-card>
</template>

<style scoped lang="less">
.model-list-table-card {
  height: 100%;
  min-height: 0;
  border-radius: 8px;
  background: var(--dm-bg-container);
}
.model-list-table-card :deep(.ant-card-body) {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  padding: 20px;
}
.mlp-header,
.mlp-tools,
.mlp-card-header,
.mlp-actions {
  display: flex;
  align-items: center;
}
.mlp-header {
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 16px;
  margin-bottom: 20px;
}
.mlp-title {
  margin: 0;
  color: var(--dm-text);
  font-weight: 600;
}
.mlp-tools {
  flex-wrap: wrap;
  gap: 12px;
}
.mlp-search {
  width: 240px;
}
.mlp-filter {
  width: 164px;
}
.model-list-table-card :deep(.mlp-content) {
  flex: 1 1 0;
  min-height: 0;
  overflow: auto;
}
.mlp-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 16px;
  min-width: 440px;
}
.mlp-card {
  min-width: 0;
  min-height: 215px;
  padding: 16px;
  border: 1px solid var(--dm-border);
  border-radius: 8px;
}
.mlp-card:hover {
  border-color: var(--dm-link);
}
.mlp-card-header {
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 16px;
}
.mlp-name {
  min-width: 0;
  overflow: hidden;
  padding: 0;
  border: 0;
  background: none;
  color: var(--dm-text);
  font-weight: 600;
  text-align: left;
  text-overflow: ellipsis;
  white-space: nowrap;
  cursor: pointer;
}
.mlp-actions {
  flex-shrink: 0;
  gap: 4px;
}
.mlp-fields {
  display: grid;
  gap: 12px;
  margin: 0;
}
.mlp-field {
  display: grid;
  grid-template-columns: 82px minmax(0, 1fr);
  align-items: center;
  gap: 8px;
}
.mlp-field dt {
  color: var(--dm-text-3);
}
.mlp-field dd {
  min-width: 0;
  overflow: hidden;
  margin: 0;
  color: var(--dm-text-2);
  text-overflow: ellipsis;
  white-space: nowrap;
}
.mlp-switch {
  text-align: right;
}
.mlp-pagination {
  align-self: flex-end;
  flex-shrink: 0;
  margin-top: 20px;
}
@media (max-width: 1500px) {
  .mlp-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
@media (max-width: 1100px) {
  .mlp-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 600px) {
  .mlp-tools {
    width: 100%;
  }
  .mlp-search {
    flex: 1;
    min-width: 160px;
  }
}
</style>
