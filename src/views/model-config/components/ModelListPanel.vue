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
const props = defineProps<{ models: ModelRecord[] }>();
const emit = defineEmits<{
  (event: "delete", model: ModelRecord): void;
  (event: "edit", model: ModelRecord): void;
}>();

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
    <div class="model-grid">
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
              ><ClockCircleOutlined />{{ t("modelConfig.modelList.updatedAt")
              }}<em>{{ t("modelConfig.modelList.protocol") }}</em></span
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
          <a-button type="default">{{
            t("modelConfig.modelList.versionHistory")
          }}</a-button>
        </div>
        <div class="model-card__labels">
          <span>{{ t("modelConfig.modelList.outputLabels") }}</span>
          <div v-if="model.labels.length">
            <a-tag v-for="label in model.labels" :key="label">{{
              label
            }}</a-tag>
          </div>
          <a-tag v-else>{{ t("modelConfig.modelList.unconfigured") }}</a-tag>
        </div>
      </a-card>
    </div>
  </section>
</template>

<style scoped lang="less">
/* 列表标题保持与 GPU 区域之间的轻量信息分隔。 */
.model-list-section {
  display: grid;
  gap: 14px;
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
/* 模型卡片使用两列栅格，窄屏自动切换为单列。 */
.model-grid {
  display: grid;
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
</style>
