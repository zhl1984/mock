<script setup lang="ts">
import { ref } from "vue";
import { PlusOutlined } from "@ant-design/icons-vue";
import { useI18n } from "vue-i18n";
import GpuComputeResources from "./components/GpuComputeResources.vue";
import ModelListPanel from "./components/ModelListPanel.vue";
import ConnectModelModal from "./components/ConnectModelModal.vue";
import EditModelModal from "./components/EditModelModal.vue";
import type { ModelRecord } from "@/views/model-config/types";
import { initialModelRecords } from "@/views/model-config/data";

const { t } = useI18n();
const connectModalOpen = ref(false);
const editModalOpen = ref(false);
const editingModel = ref<ModelRecord | null>(null);
const modelRecords = ref<ModelRecord[]>([...initialModelRecords]);

function handleSubmitModel(): void {
  connectModalOpen.value = false;
}

/** 保存当前编辑模型并关闭弹窗，接口接入后在此同步列表数据。 */
function handleSaveModel(): void {
  editModalOpen.value = false;
}

/** 记录列表选中的模型并打开编辑弹窗。 */
function handleEditModel(model: ModelRecord): void {
  editingModel.value = model;
  editModalOpen.value = true;
}

/** 确认后从当前页面列表移除模型，接口接入后替换为删除请求。 */
function handleDeleteModel(model: ModelRecord): void {
  modelRecords.value = modelRecords.value.filter(
    (item) => item.key !== model.key,
  );
}
</script>

<template>
  <div class="model-config-page">
    <!-- 页面头部只承载模型配置的定位说明和主操作入口。 -->
    <a-card :bordered="false" class="model-hero">
      <div class="model-hero__copy">
        <div class="model-hero__eyebrow">{{ t("modelConfig.eyebrow") }}</div>
        <h1>{{ t("modelConfig.title") }}</h1>
        <p>{{ t("modelConfig.description") }}</p>
      </div>
      <a-button type="primary" size="large" @click="connectModalOpen = true">
        <template #icon><PlusOutlined /></template>
        {{ t("modelConfig.connectModel") }}
      </a-button>
    </a-card>

    <!-- GPU 资源区作为独立职责组件，后续可单独接入调度接口。 -->
    <GpuComputeResources />
    <ModelListPanel
      :models="modelRecords"
      @edit="handleEditModel"
      @delete="handleDeleteModel"
    />
    <ConnectModelModal
      v-model:open="connectModalOpen"
      @submit="handleSubmitModel"
    />
    <EditModelModal
      v-model:open="editModalOpen"
      :model="editingModel"
      @submit="handleSaveModel"
    />
  </div>
</template>

<style scoped lang="less">
/* 页面纵向编排与主布局的 24px 内容边距配合。 */
.model-config-page {
  display: grid;
  gap: 18px;
  color: var(--dm-text);
}

/* 标题卡使用与原型一致的水平主次布局。 */
.model-hero {
  border-radius: 0.12rem;
  background: var(--dm-bg-container);
  box-shadow: 0 1px 4px rgb(15 23 42 / 3%);
}
.model-hero :deep(.ant-card-body) {
  display: flex;
  justify-content: space-between;
  gap: 24px;
  align-items: center;
  height: 142px;
  padding: 24px 26px;
}
.model-hero :deep(.ant-card-body)::before,
.model-hero :deep(.ant-card-body)::after {
  display: none;
}
.model-hero__eyebrow {
  color: var(--dm-link);
  font-weight: 600;
}
.model-hero h1 {
  margin: 8px 0 0;
  font-size: 0.28rem;
  line-height: 1.2;
}
.model-hero p {
  margin: 10px 0 0;
  color: var(--dm-text-2);
}

/* 窄屏让主操作换行并铺满，防止说明文字被过度压缩。 */
@media (max-width: 720px) {
  .model-hero :deep(.ant-card-body) {
    align-items: flex-start;
    flex-direction: column;
    height: auto;
  }
  .model-hero .ant-btn {
    width: 100%;
  }
}
</style>
