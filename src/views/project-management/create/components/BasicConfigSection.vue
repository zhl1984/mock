<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import {
  getProjectTypeOptionsApi,
  type ProjectTypeCategory,
} from "@/api/project";
import DmProjectTypeSelector from "@/components/ProjectTypeSelector/index.vue";

const { t } = useI18n();

// 基础配置表单状态；v0.8 各模块设计完成后再统一聚合为页面草稿。
const projectName = ref("");
const sceneType = ref<string>();
const dateRange = ref<[string, string]>();
const description = ref("");
// 项目类型选中卡片 id，由公共组件 DmProjectTypeSelector 输出。
const selectedProjectType = ref<number>(8);

// 项目类型分类候选（UI 设计分支 mock 接口），驱动公共组件的页签与卡片渲染。
const projectTypeCategories = ref<ProjectTypeCategory[]>([]);
const projectTypeLoading = ref(false);
const projectTypeFailed = ref(false);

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

/** 加载项目类型候选；失败仅提示，不阻断其余基础配置字段填写。 */
async function loadProjectTypes(): Promise<void> {
  projectTypeLoading.value = true;
  projectTypeFailed.value = false;
  try {
    projectTypeCategories.value = await getProjectTypeOptionsApi();
    console.log("projectTypeCategories", projectTypeCategories.value);
  } catch {
    // mock 阶段不会抛错；保留失败分支供接入真实接口后兜底。
    projectTypeFailed.value = true;
  } finally {
    projectTypeLoading.value = false;
  }
}

onMounted(() => {
  void loadProjectTypes();
});
</script>

<template>
  <a-form class="basic-config-section" layout="vertical">
    <div class="bcs-row">
      <a-form-item :label="t('projectManagement.create.fields.name')" required>
        <a-input
          v-model:value="projectName"
          :placeholder="t('projectManagement.create.placeholders.name')"
        />
      </a-form-item>
      <a-form-item :label="t('projectManagement.create.fields.sceneType')">
        <a-select
          v-model:value="sceneType"
          :options="sceneTypeOptions"
          :placeholder="t('projectManagement.create.placeholders.sceneType')"
        />
      </a-form-item>
    </div>
    <a-form-item :label="t('projectManagement.create.fields.projectType')">
      <!-- 项目类型选择复用公共组件 DmProjectTypeSelector：输入回显选中卡片、输出选中卡片 id。 -->
      <a-spin :spinning="projectTypeLoading">
        <DmProjectTypeSelector
          v-model="selectedProjectType"
          :categories="projectTypeCategories"
        />
        <!-- 候选加载失败时仅提示，不阻断其他字段填写。 -->
        <p v-if="projectTypeFailed" class="bcs-type-error font-sm">
          {{ t("projectManagement.create.projectTypeFailed") }}
        </p>
      </a-spin>
    </a-form-item>
    <a-form-item :label="t('projectManagement.create.fields.dateRange')">
      <a-range-picker
        v-model:value="dateRange"
        class="bcs-date-range"
        value-format="YYYY-MM-DD"
      />
    </a-form-item>
    <a-form-item :label="t('projectManagement.create.fields.description')">
      <a-textarea
        v-model:value="description"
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
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 24px;
}

/* 起止时间选择器占满整行，与文本框宽度一致。 */
.bcs-date-range {
  width: 100%;
}

/* 项目类型候选加载失败时的错误提示。 */
.bcs-type-error {
  margin: 8px 0 0;
  color: var(--dm-error);
}

/* 窄屏时名称与场景类型退化为单列；卡片固定宽度由公共组件流式布局自动换行。 */
@media (width <= 640px) {
  .bcs-row {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
