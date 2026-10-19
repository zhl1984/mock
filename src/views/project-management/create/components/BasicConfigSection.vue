<script setup lang="ts">
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import DmProjectTypeSelector from "@/components/ProjectTypeSelector/index.vue";

const { t } = useI18n();

// 基础配置表单状态；v0.8 各模块设计完成后再统一聚合为页面草稿。
const projectName = ref("");
const sceneType = ref<string>();
const dateRange = ref<[string, string]>();
const description = ref("");
// 项目类型选中卡片 id 集合（多选），由公共组件 DmProjectTypeSelector 输出。
const selectedProjectTypeIds = ref<number[]>([]);

/** 场景类型下拉选项：v0.8 设计稿固定候选、不走接口，文案统一走语言包。 */
const sceneTypeOptions = computed(() => [
  {
    value: "autoDriving",
    label: t("projectManagement.create.sceneTypeOptions.autoDriving"),
  },
  {
    value: "medicalImaging",
    label: t("projectManagement.create.sceneTypeOptions.medicalImaging"),
  },
  {
    value: "embodiedIntelligence",
    label: t("projectManagement.create.sceneTypeOptions.embodiedIntelligence"),
  },
  {
    value: "intelligentManufacturing",
    label: t(
      "projectManagement.create.sceneTypeOptions.intelligentManufacturing",
    ),
  },
  {
    value: "integratedCircuit",
    label: t("projectManagement.create.sceneTypeOptions.integratedCircuit"),
  },
  {
    value: "lifeScience",
    label: t("projectManagement.create.sceneTypeOptions.lifeScience"),
  },
  {
    value: "remoteSensing",
    label: t("projectManagement.create.sceneTypeOptions.remoteSensing"),
  },
  {
    value: "railTransit",
    label: t("projectManagement.create.sceneTypeOptions.railTransit"),
  },
]);
</script>

<template>
  <a-form class="basic-config-section" layout="vertical">
    <div class="bcs-row">
      <a-form-item :label="t('projectManagement.create.fields.name')" required>
        <a-input
          v-model:value="projectName"
          size="middle"
          :placeholder="t('projectManagement.create.placeholders.name')"
        />
      </a-form-item>
      <a-form-item :label="t('projectManagement.create.fields.sceneType')">
        <a-select
          v-model:value="sceneType"
          size="middle"
          :options="sceneTypeOptions"
          :placeholder="t('projectManagement.create.placeholders.sceneType')"
        />
      </a-form-item>
    </div>
    <a-form-item
      class="secondary-form-field--double"
      :label="t('projectManagement.create.fields.projectType')"
    >
      <!-- 项目类型选择复用公共组件 DmProjectTypeSelector：不传 data 时自动从全局 store 加载缓存候选，多选。 -->
      <DmProjectTypeSelector v-model="selectedProjectTypeIds" multiple />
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
