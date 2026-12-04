<script setup lang="ts">
import { computed, ref, watch } from "vue";
import {
  DeleteOutlined,
  EditOutlined,
  PlusOutlined,
  SearchOutlined,
} from "@ant-design/icons-vue";
import { Modal } from "ant-design-vue";
import type { SelectValue } from "ant-design-vue/es/select";
import { useI18n } from "vue-i18n";
import type { ModelRecord } from "@/views/model-config/types";
import { isSearchModelId } from "../search-models";
const props = defineProps<{
  keyword?: string;
  loading?: boolean;
  models: ModelRecord[];
  pageNo: number;
  pageSize: number;
  paginationPending?: boolean;
  pendingModelKey?: ModelRecord["key"];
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
  (event: "toggleModel", model: ModelRecord, enabled: boolean): void;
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
const iterationOptions = computed(() =>
  ["all", "enabled", "disabled"].map((value) => ({
    label: t(`modelConfig.modelList.iterationOptions.${value}`),
    value,
  })),
);
const iterationFilter = computed(() => {
  if (props.selfIterationEnabled === undefined) return "all";
  return props.selfIterationEnabled ? "enabled" : "disabled";
});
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
/** 「全部自迭代状态」沿用原接口的不限状态查询。 */
function handleIterationFilter(value: SelectValue): void {
  if (typeof value !== "string") return;
  emit(
    "iterationFilterChange",
    value === "all" ? undefined : value === "enabled",
  );
}

/** 切换每页条数时回到第一页，与原模型列表一致。 */
function handlePagination(page: number, size: number): void {
  emit("paginationChange", size === props.pageSize ? page : 1, size);
}

/** 保留原列表分页统计的文案与口径。 */
function showTotal(total: number, [start, end]: [number, number]): string {
  return t("ruleCenter.pagination", { start, end, total });
}

/** 保留公共表格对空文本和旧占位值的显示规则。 */
function displayText(value: unknown): string {
  if (typeof value === "number") return String(value);
  if (typeof value !== "string") return "-";
  const trimmed = value.trim();
  return !trimmed || trimmed === "--" ? "-" : value;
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

/** 方向键可能重复发送同一状态，只在实际变化时保存。 */
function handleModelStatusChange(
  model: ModelRecord,
  checked: string | number | boolean,
): void {
  if (
    typeof checked === "boolean" &&
    model.enabled !== undefined &&
    checked !== model.enabled
  ) {
    emit("toggleModel", model, checked);
  }
}
</script>
<template>
  <section class="model-list-panel management-list-card">
    <header class="mlp-header">
      <h3 class="mlp-title font-xl">{{ t("modelConfig.modelList.title") }}</h3>
      <div class="mlp-tools">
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
        <a-select
          class="mlp-iteration-filter"
          :aria-label="t('modelConfig.modelList.selfIterationStatus')"
          :value="iterationFilter"
          :options="iterationOptions"
          size="large"
          @update:value="handleIterationFilter"
        />
        <a-button type="primary" size="large" @click="emit('create')">
          <template #icon><PlusOutlined /></template>
          {{ t("modelConfig.connectModel") }}
        </a-button>
      </div>
    </header>
    <div class="mlp-results" :aria-busy="!!props.loading">
      <div class="mlp-scroll" :inert="props.loading">
        <a-empty
          v-if="!props.loading && !props.models.length"
          :description="t('components.table.empty')"
        />
        <div v-else-if="props.models.length" class="mlp-grid">
          <a-card
            v-for="record in props.models"
            :key="record.key"
            class="mlp-card"
            @click="emit('view', record)"
          >
            <button
              type="button"
              class="mlp-view"
              :aria-label="
                t('modelConfig.modelList.viewModel', {
                  name: displayText(record.name),
                })
              "
            ></button>
            <header class="mlp-card-header">
              <h4 class="mlp-name font-md" :title="displayText(record.name)">
                {{ displayText(record.name) }}
              </h4>
              <div
                class="mlp-actions"
                role="group"
                :aria-label="t('modelConfig.modelList.actions')"
              >
                <a-tooltip :title="t('modelConfig.modelList.edit')">
                  <a-button
                    type="text"
                    size="small"
                    :aria-label="t('modelConfig.modelList.edit')"
                    @click.stop="emit('edit', record)"
                  >
                    <template #icon><EditOutlined /></template>
                  </a-button>
                </a-tooltip>
                <a-tooltip :title="t('modelConfig.modelList.delete')">
                  <a-button
                    type="text"
                    size="small"
                    danger
                    :aria-label="t('modelConfig.modelList.delete')"
                    @click.stop="handleDeleteModel(record)"
                  >
                    <template #icon><DeleteOutlined /></template>
                  </a-button>
                </a-tooltip>
              </div>
            </header>
            <dl class="mlp-details">
              <dt>{{ t("modelConfig.modelList.selfIterationStatus") }}</dt>
              <dd>
                <span v-if="isSearchModelId(record.key)">-</span>
                <a-tag v-else :class="['mlp-status', record.status]">
                  {{ t(`modelConfig.modelList.status.${record.status}`) }}
                </a-tag>
              </dd>
              <dt>{{ t("modelConfig.modelList.accessTime") }}</dt>
              <dd :title="displayText(record.updatedAt)">
                {{ displayText(record.updatedAt) }}
              </dd>
              <dt>{{ t("modelConfig.modelList.confidence") }}</dt>
              <dd :title="displayText(record.confidence)">
                {{ displayText(record.confidence) }}
              </dd>
              <dt>{{ t("modelConfig.connectModal.pagePurpose") }}</dt>
              <dd :title="displayText(record.description)">
                {{ displayText(record.description) }}
              </dd>
            </dl>
            <div class="mlp-service-state" @click.stop>
              <span>{{ t("modelConfig.modelList.serviceState") }}</span>
              <span v-if="record.enabled === undefined">-</span>
              <a-switch
                v-else
                :checked="record.enabled"
                :aria-label="t('modelConfig.modelList.serviceState')"
                :loading="record.key === props.pendingModelKey"
                :disabled="props.pendingModelKey !== undefined"
                @change="handleModelStatusChange(record, $event)"
              />
            </div>
          </a-card>
        </div>
      </div>
      <div v-if="props.loading" class="mlp-loading">
        <a-spin class="mlp-spinner" size="large" />
      </div>
    </div>
    <a-pagination
      v-if="!props.paginationPending && props.total > 0"
      class="mlp-pagination"
      :current="props.pageNo"
      :page-size="props.pageSize"
      :total="props.total"
      :show-total="showTotal"
      :page-size-options="['5', '10', '20', '50', '100']"
      show-size-changer
      @change="handlePagination"
    />
  </section>
</template>
<style scoped lang="less">
.model-list-panel {
  display: grid;
  flex: 1;
  /* 两端按内容占高，给卡片区预留可独立滚动的空间。 */
  grid-template-rows: auto minmax(0, 1fr) auto;
  min-height: 0;
  min-width: 0;
  border-radius: 12px;
  background: var(--dm-bg-container);
  padding: 20px;
}
.mlp-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px 16px;
  margin-bottom: 16px;
}
.mlp-title {
  margin: 0;
  font-weight: 600;
  line-height: 29px;
}
.mlp-tools {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 12px;
  margin-left: auto;
  min-width: 0;
}
.mlp-tools .management-list-search {
  flex: 0 1 240px;
  width: 240px;
  max-width: 100%;
  min-width: 0;
}
.mlp-iteration-filter {
  width: 164px;
}
.mlp-results {
  position: relative;
}
.mlp-scroll {
  container-type: inline-size;
  height: 100%;
  overflow: auto;
}
.mlp-loading {
  /* 加载层以可视区域定位，避免随卡片内容高度或滚动位置移动。 */
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  background: color-mix(in srgb, var(--dm-bg-container) 75%, transparent);
  z-index: 1;
}
.mlp-loading .mlp-spinner {
  display: flex;
}
.mlp-grid {
  display: grid;
  grid-auto-rows: 1fr;
  grid-template-columns: repeat(
    auto-fill,
    minmax(min(100%, var(--dm-management-card-width)), 1fr)
  );
  gap: var(--dm-management-card-gap);
}
.mlp-card {
  position: relative;
  min-width: 0;
  min-height: var(--dm-management-card-min-height);
  border: 1px solid var(--dm-border-2);
  border-radius: 8px;
  cursor: pointer;
}
.mlp-card:hover {
  border-color: var(--dm-primary-border);
}
.mlp-view {
  /* 鼠标点击由卡片接收，原生按钮为整张卡片提供键盘入口。 */
  position: absolute;
  inset: 0;
  padding: 0;
  border: 0;
  border-radius: inherit;
  background: transparent;
  pointer-events: none;
}
.mlp-view:focus-visible {
  outline: 2px solid var(--dm-primary);
  outline-offset: -2px;
}
.mlp-card > :deep(.ant-card-body) {
  padding: 16px;
}
.mlp-card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 12px;
}
.mlp-name,
.mlp-details dd {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.mlp-name {
  margin: 0;
  font-weight: 600;
}
.mlp-details {
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
  align-items: center;
  gap: 8px 12px;
  margin: 0;
}
.mlp-details dt {
  color: var(--dm-text-3);
}
.mlp-details dd {
  margin: 0;
  color: var(--dm-text-2);
}
.mlp-status {
  margin: 0;
  border: 0;
}
.mlp-status.ready {
  background: var(--dm-success-bg);
  color: var(--dm-success);
}
.mlp-status.notReady {
  background: var(--dm-warning-bg);
  color: var(--dm-warning);
}
.mlp-actions {
  display: flex;
  flex: none;
  gap: 8px;
}
.mlp-service-state {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 8px;
  color: var(--dm-text-3);
}
.mlp-pagination {
  margin-top: 16px;
  text-align: right;
}
</style>
