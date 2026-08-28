<script setup lang="ts">
import {
  ApiOutlined,
  ClockCircleOutlined,
  DeleteOutlined,
  EditOutlined,
  LinkOutlined,
} from "@ant-design/icons-vue";
import { useI18n } from "vue-i18n";
import { Modal } from "ant-design-vue";
import type { ModelRecord } from "@/views/model-config/types";

const { t } = useI18n();
const props = defineProps<{
  loading?: boolean;
  models: ModelRecord[];
  pageNo: number;
  pageSize: number;
  total: number;
}>();
const emit = defineEmits<{
  (event: "delete", model: ModelRecord): void;
  (event: "edit", model: ModelRecord): void;
  (event: "paginationChange", page: number, size: number): void;
}>();
const pageSizeOptions = [5, 10, 20, 50, 100].map(String);

/** 使用与成员管理一致的分页事件更新页码和每页条数。 */
function handlePaginationChange(page: number, size: number): void {
  emit("paginationChange", page, size);
}

/** 使用 Ant Design 分页范围生成统一的中文总数文案。 */
function renderPaginationTotal(total: number, range: [number, number]): string {
  return t("modelConfig.modelList.paginationTotal", {
    end: range[1],
    start: range[0],
    total,
  });
}

/** 将当前模型交给页面层打开编辑弹窗。 */
function handleEditModel(model: ModelRecord): void {
  emit("edit", model);
}

/** 使用 Ant Design 确认弹窗提示删除影响，确认后通知页面移除模型。 */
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
  <!-- 模型列表标题解释卡片与场景配置的关联关系。 -->
  <section class="model-list-section">
    <div class="model-list-heading">
      <span class="model-list-heading__icon"><ApiOutlined /></span
      ><strong>{{ t("modelConfig.modelList.title") }}</strong
      ><span>{{ t("modelConfig.modelList.description") }}</span>
    </div>
    <a-spin :spinning="props.loading">
      <div v-if="props.models.length" class="model-grid">
        <a-card
          v-for="model in props.models"
          :key="model.key"
          :bordered="false"
          class="model-card"
        >
          <div class="model-card__head">
            <div class="model-card__title">
              <div>
                <span class="model-card__icon"><ApiOutlined /></span
                ><strong>{{ model.name }}</strong
                ><a-tag :class="['model-status', model.status]">{{
                  t(`modelConfig.modelList.status.${model.status}`)
                }}</a-tag>
              </div>
              <span class="model-card__meta"
                ><ClockCircleOutlined />{{ model.updatedAt
                }}<em>{{ model.protocol }}</em></span
              >
            </div>
            <div class="model-card__actions">
              <a-button
                type="text"
                :aria-label="t('modelConfig.modelList.edit')"
                @click="handleEditModel(model)"
                ><EditOutlined /></a-button
              ><a-button
                type="text"
                :aria-label="t('modelConfig.modelList.delete')"
                @click="handleDeleteModel(model)"
                ><DeleteOutlined
              /></a-button>
            </div>
          </div>
          <p class="model-card__description">{{ model.description }}</p>
          <div class="model-card__endpoint">
            <LinkOutlined />{{ model.endpoint }}
          </div>
          <a-divider />
          <div class="model-card__stats">
            <div>
              <span>{{ t("modelConfig.modelList.currentVersion") }}</span
              ><strong>{{ model.version }}</strong>
            </div>
            <div>
              <span>{{ t("modelConfig.modelList.confidence") }}</span
              ><strong>{{ model.confidence }}</strong>
            </div>
          </div>
          <div class="model-card__labels">
            <span>{{ t("modelConfig.modelList.outputLabels") }}</span>
            <div v-if="model.labels.length">
              <a-tag
                v-for="label in model.labels"
                :key="`${label.platformLabelId}-${label.outputLabelName}`"
                >{{ label.outputLabelName }}</a-tag
              >
            </div>
            <a-tag v-else>{{ t("modelConfig.modelList.unconfigured") }}</a-tag>
          </div>
        </a-card>
      </div>
      <a-empty
        v-else-if="!props.loading"
        :description="t('modelConfig.modelList.empty')"
      />
    </a-spin>
    <div class="model-list-footer">
      <a-pagination
        :current="props.pageNo"
        :page-size="props.pageSize"
        :total="props.total"
        :page-size-options="pageSizeOptions"
        show-size-changer
        :show-total="renderPaginationTotal"
        size="small"
        @change="handlePaginationChange"
      />
    </div>
  </section>
</template>

<style scoped lang="less">
/* 列表标题保持与 GPU 区域之间的轻量信息分隔。 */
.model-list-section {
  display: grid;
  grid-template-rows: 32px minmax(0, 1fr) 64px;
  gap: 14px;
  min-height: 0;
}
.model-list-heading {
  display: flex;
  gap: 8px;
  align-items: center;
  color: var(--dm-text-2);
}
.model-list-heading strong {
  color: var(--dm-text);
}
.model-list-heading__icon {
  display: grid;
  width: 20px;
  height: 20px;
  place-items: center;
  border-radius: 0.04rem;
  background: var(--dm-primary-bg);
  color: var(--dm-link);
}
.model-list-heading > span:last-child {
  font-size: 0.13rem;
}
.model-list-section > .ant-spin-nested-loading,
.model-list-section > .ant-spin-nested-loading :deep(.ant-spin-container) {
  min-height: 0;
  height: 100%;
}
/* 模型卡片使用两列栅格，窄屏自动切换为单列。 */
.model-grid {
  min-height: 0;
  height: 100%;
  overflow-y: auto;
  display: grid;
  align-content: start;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}
.model-card {
  min-height: 332px;
  border-radius: 0.12rem;
  background: var(--dm-bg-container);
  box-shadow: 0 1px 4px rgb(15 23 42 / 3%);
}
.model-card :deep(.ant-card-body) {
  display: grid;
  gap: 16px;
  padding: 20px;
}
.model-card__head {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  align-items: flex-start;
}
.model-card__title {
  min-width: 0;
}
.model-card__title > div {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}
.model-card__icon {
  display: inline-grid;
  width: 28px;
  height: 28px;
  place-items: center;
  border-radius: 0.06rem;
  background: var(--dm-success-bg);
  color: #56a783;
}
.model-card__title strong {
  font-size: 0.16rem;
}
.model-status {
  margin: 0;
  border: 0;
}
.model-status.notReady,
.model-status.unsupported {
  background: var(--dm-fill-3);
  color: var(--dm-text-3);
}
.model-status.ready {
  background: var(--dm-success-bg);
  color: #4f9a77;
}
.model-card__meta {
  display: flex;
  gap: 10px;
  align-items: center;
  margin-top: 8px;
  color: var(--dm-text-3);
  font-size: 0.12rem;
}
.model-card__meta em {
  font-style: normal;
}
.model-card__actions {
  display: flex;
  gap: 2px;
}
.model-card__actions .ant-btn {
  width: 26px;
  height: 26px;
  padding: 0;
  color: var(--dm-text-3);
}
.model-card__description {
  min-height: 38px;
  margin: 0;
  color: var(--dm-text-2);
  font-size: 0.13rem;
}
.model-card__endpoint {
  display: flex;
  gap: 8px;
  align-items: center;
  overflow: hidden;
  color: var(--dm-text-3);
  font-size: 0.12rem;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.model-card :deep(.ant-divider) {
  margin: 0;
}
.model-card__stats {
  display: grid;
  grid-template-columns: 1fr 1fr auto;
  gap: 14px;
  align-items: center;
}
.model-card__stats div {
  display: grid;
  gap: 6px;
}
.model-card__stats span,
.model-card__labels > span {
  color: var(--dm-text-3);
  font-size: 0.12rem;
}
.model-card__stats strong {
  font-size: 0.16rem;
}
.model-card__stats .ant-btn {
  color: var(--dm-link);
}
.model-card__labels {
  display: grid;
  gap: 8px;
}
.model-card__labels > div {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.model-card__labels .ant-tag {
  margin: 0;
  border: 0;
  background: var(--dm-fill-3);
  color: var(--dm-text-2);
}
.model-card__labels > .ant-tag {
  width: fit-content;
}
@media (max-width: 900px) {
  .model-grid {
    grid-template-columns: 1fr;
  }
}
.model-card:hover {
  box-shadow: 0 8px 20px rgb(15 23 42 / 8%);
}
/* 分页器布局与成员管理列表保持一致。 */
.model-list-footer {
  display: flex;
  justify-content: flex-end;
  align-items: center;
  height: 64px;
  padding: 0 20px;
  border-radius: 0.12rem;
  background: var(--dm-bg-container);
  color: var(--dm-text-2);
  font-size: 0.12rem;
}
.model-list-footer :deep(.ant-pagination) {
  margin: 0;
}
</style>
