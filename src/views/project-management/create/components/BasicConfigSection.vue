<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useSceneTypeStore } from "@/stores/scene-type";
import DmProjectTypeSelector from "@/components/ProjectTypeSelector/index.vue";

const { t } = useI18n();
const sceneTypeStore = useSceneTypeStore();

// 表单状态经 defineModel 提升到页面草稿：提交流程统一校验与聚合，模块内不再自存副本。
const projectName = defineModel<string>("projectName", { default: "" });
// 场景类型表单值为后端编码（code），默认为空；候选加载完成后按编码回显名称。
const sceneType = defineModel<string | undefined>("sceneCode");
// 项目类型（标注设计器）id；接口为单值，本页使用组件的单选模式。
const annotationTypeId = defineModel<number | undefined>("annotationTypeId");
const dateRange = defineModel<[string, string] | undefined>("dateRange");
const description = defineModel<string>("description", { default: "" });

// 场景类型候选加载失败标记：仅控制本模块内的错误提示与重试入口。
const sceneTypeError = ref(false);
let disposed = false;

// 场景类型下拉候选：编码为值、名称为文案，经全局缓存 store 一次加载。
const sceneTypeOptions = computed(() =>
  sceneTypeStore.data.map((item) => ({ value: item.code, label: item.name })),
);

// 场景类型候选加载中状态，直接映射全局 store 的加载阶段。
const isLoading = computed(() => sceneTypeStore.status === "loading");

/** 选择场景类型；非字符串值（如清空）收敛为 undefined，交由必填校验兜底。 */
function handleSceneTypeChange(value: unknown): void {
  sceneType.value = typeof value === "string" ? value : undefined;
}

/** 等待场景类型 Store 初始化；失败时在本模块展示提示，支持手动重试。 */
async function loadSceneTypes(): Promise<void> {
  sceneTypeError.value = false;
  try {
    await sceneTypeStore.initialize();
  } catch {
    // 组件已卸载时不再回写状态，避免过期提示。
    if (!disposed) sceneTypeError.value = true;
  }
}

// 首次进入页面时加载场景类型候选；store 内含缓存与并发请求合并，成功后不再调用接口。
onMounted(() => {
  void loadSceneTypes();
});
onBeforeUnmount(() => {
  disposed = true;
});
</script>

<template>
  <a-form class="basic-config-section" layout="vertical">
    <!-- 场景类型候选加载失败时不阻断表单其他字段，提供重试入口。 -->
    <a-alert
      v-if="sceneTypeError"
      class="m-b-16"
      type="error"
      show-icon
      :message="t('projectManagement.create.sceneTypeLoadFailed')"
    >
      <template #action>
        <a-button size="small" @click="loadSceneTypes">{{
          t("projectManagement.create.retry")
        }}</a-button>
      </template>
    </a-alert>
    <div class="bcs-row">
      <a-form-item :label="t('projectManagement.create.fields.name')" required>
        <a-input
          v-model:value="projectName"
          size="middle"
          :placeholder="t('projectManagement.create.placeholders.name')"
        />
      </a-form-item>
      <!-- 场景类型为必填项；必填校验在页面提交流程统一执行。 -->
      <a-form-item
        :label="t('projectManagement.create.fields.sceneType')"
        required
      >
        <a-select
          :value="sceneType"
          size="middle"
          :options="sceneTypeOptions"
          :loading="isLoading"
          :placeholder="t('projectManagement.create.placeholders.sceneType')"
          @update:value="handleSceneTypeChange"
        />
      </a-form-item>
    </div>
    <!-- 项目类型为必填项（接口 annotationTypeId）；本页使用组件单选模式，点选卡片即输出 id。 -->
    <a-form-item
      class="secondary-form-field--double"
      :label="t('projectManagement.create.fields.projectType')"
      required
    >
      <DmProjectTypeSelector v-model="annotationTypeId" />
    </a-form-item>
    <a-form-item :label="t('projectManagement.create.fields.dateRange')">
      <a-range-picker
        v-model:value="dateRange"
        size="middle"
        class="bcs-date-range"
        value-format="YYYY-MM-DD"
      />
    </a-form-item>
    <a-form-item :label="t('projectManagement.create.fields.description')">
      <a-textarea
        v-model:value="description"
        size="middle"
        :rows="3"
        :placeholder="t('projectManagement.create.placeholders.description')"
      />
    </a-form-item>
  </a-form>
</template>

<style scoped>
/* 基础配置表单：项目名称与场景类型同排两列，其余字段整行展示。 */
.bcs-row {
  display: grid;
  width: min(816px, 100%);
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 24px;
}

.basic-config-section :deep(.ant-form-item) {
  width: 400px;
  max-width: 100%;
}

.basic-config-section :deep(.ant-form-item.secondary-form-field--double) {
  width: 816px;
  max-width: 100%;
}

.basic-config-section :deep(.ant-form-item-control-input-content > *) {
  width: 100%;
}

/* 起止时间选择器占满整行，与文本框宽度一致。 */
.bcs-date-range {
  width: 100%;
}

/* 窄屏时名称与场景类型退化为单列；卡片固定宽度由公共组件流式布局自动换行。 */
@media (width <= 640px) {
  .bcs-row {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
