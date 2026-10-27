<script setup lang="ts">
import { computed, inject, onBeforeUnmount, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute } from "vue-router";
import {
  getProjectDetailOverviewApi,
  type ProjectDetailOverview,
} from "@/api/project";
import {
  MAIN_LAYOUT_BREADCRUMB,
  type MainLayoutBreadcrumbSetter,
} from "@/constants/inject";
import OverviewSection from "./components/OverviewSection.vue";
import type { OverviewSectionItem } from "./types";

/** 总览页单个卡片的展示模型：页面负责组装标题与字段，渲染交给子组件。 */
interface OverviewSectionData {
  key: string;
  index: number;
  title: string;
  items: OverviewSectionItem[];
}

const { t } = useI18n();
const route = useRoute();
const setLayoutPath = inject<MainLayoutBreadcrumbSetter>(
  MAIN_LAYOUT_BREADCRUMB,
);

/** 路由中的项目业务编码；当前 mock 不使用，接入真实接口后按编码查询。 */
const projectCode = computed(() => String(route.params.id ?? ""));

const overview = ref<ProjectDetailOverview | null>(null);
const loading = ref(false);
const failed = ref(false);

/** 将起止日期组装为设计稿约定的「开始 ～ 结束」区间文案。 */
function getDateRangeText(data: ProjectDetailOverview) {
  return t("projectManagement.overview.dateRangeValue", {
    start: data.basic.startDate,
    end: data.basic.endDate,
  });
}

/** 数据集展示为「名称 · 数量 样本」，数量保持接口原始整数。 */
function getDatasetText(data: ProjectDetailOverview) {
  return t("projectManagement.overview.datasetValue", {
    name: data.dataSource.datasetName,
    count: data.dataSource.sampleCount,
  });
}

/** 多成员字段以顿号连接，单成员时直接展示姓名。 */
function joinMembers(names: string[]) {
  return names.join(t("projectManagement.overview.memberSeparator"));
}

/** 生成标签模版值后的「匹配模型标签：是/否」次要说明。 */
function getMatchModelLabelNote(data: ProjectDetailOverview) {
  const value = data.labelTemplate.matchModelLabel
    ? t("projectManagement.overview.yes")
    : t("projectManagement.overview.no");
  return `${t("projectManagement.overview.matchModelLabel")}：${value}`;
}

/** 由详情数据与语言包组装六个卡片（基础配置、数据来源、标签模版、质检方案、团队成员、模型服务）。 */
const sections = computed<OverviewSectionData[]>(() => {
  const data = overview.value;
  // 数据未就绪时返回空数组，由外层 loading/失败态占位。
  if (!data) return [];
  return [
    {
      key: "basic",
      index: 1,
      title: t("projectManagement.overview.basic"),
      items: [
        {
          key: "projectName",
          label: t("projectManagement.overview.projectName"),
          text: data.basic.projectName,
        },
        {
          key: "sceneType",
          label: t("projectManagement.overview.sceneType"),
          text: data.basic.sceneTypeName,
        },
        {
          key: "projectType",
          label: t("projectManagement.overview.projectType"),
          text: data.basic.projectTypeName,
        },
        {
          key: "dateRange",
          label: t("projectManagement.overview.dateRange"),
          text: getDateRangeText(data),
        },
        {
          key: "description",
          label: t("projectManagement.overview.description"),
          text: data.basic.description,
        },
      ],
    },
    {
      key: "dataSource",
      index: 2,
      title: t("projectManagement.overview.dataSource"),
      items: [
        {
          key: "dataset",
          label: t("projectManagement.overview.dataset"),
          text: getDatasetText(data),
        },
        {
          key: "batchSize",
          label: t("projectManagement.overview.batchSize"),
          text: String(data.dataSource.batchSize),
        },
      ],
    },
    {
      key: "labelTemplate",
      index: 3,
      title: t("projectManagement.overview.labelTemplate"),
      items: [
        {
          key: "labelTemplateSelect",
          label: t("projectManagement.overview.labelTemplateSelect"),
          text: data.labelTemplate.templateName,
          note: getMatchModelLabelNote(data),
        },
      ],
    },
    {
      key: "qualityPlan",
      index: 4,
      title: t("projectManagement.overview.qualityPlan"),
      items: [
        {
          key: "qualityPlanSelect",
          label: t("projectManagement.overview.qualityPlanSelect"),
          text: data.qualityPlan.planName,
        },
      ],
    },
    {
      key: "members",
      index: 5,
      title: t("projectManagement.overview.members"),
      items: [
        {
          key: "annotator",
          label: t("projectManagement.overview.annotator"),
          text: joinMembers(data.members.annotators),
        },
        {
          key: "firstReviewer",
          label: t("projectManagement.overview.firstReviewer"),
          text: joinMembers(data.members.firstReviewers),
        },
      ],
    },
    {
      key: "modelService",
      index: 6,
      title: t("projectManagement.overview.modelService"),
      items: [
        {
          key: "modelPreLabel",
          label: t("projectManagement.overview.modelPreLabel"),
          enabled: data.modelService.modelPreLabelEnabled,
        },
        {
          key: "saltSelfLearning",
          label: t("projectManagement.overview.saltSelfLearning"),
          enabled: data.modelService.saltSelfLearningEnabled,
        },
        {
          key: "targetAccuracy",
          label: t("projectManagement.overview.targetAccuracy"),
          text: String(data.modelService.targetAccuracy),
        },
        {
          key: "maxRounds",
          label: t("projectManagement.overview.maxRounds"),
          text: String(data.modelService.maxRounds),
        },
      ],
    },
  ];
});

/** 加载项目详情总览；当前为设计 mock，接入真实接口后沿用该流程。 */
async function loadOverview(): Promise<void> {
  loading.value = true;
  failed.value = false;
  try {
    overview.value = await getProjectDetailOverviewApi(projectCode.value);
    // 数据就绪后将动态标题写为项目名称，优先于默认国际化标题展示。
    route.meta.title = overview.value?.basic.projectName;
  } catch {
    // 失败时清空数据并复位标题，避免残留上一项目的名称。
    overview.value = null;
    route.meta.title = undefined;
    failed.value = true;
  } finally {
    loading.value = false;
  }
}

/** 加载失败占位中的重试入口。 */
function handleRetry(): void {
  void loadOverview();
}

/** 直达路由和从列表进入都生成一致面包屑，不依赖历史缓存。 */
onMounted(() => {
  setLayoutPath?.(() => [
    {
      path: "/project-management",
      title: t("navigation.menus.projectManagement"),
    },
    { path: route.fullPath, title: t("navigation.pages.projectDetail") },
  ]);
  void loadOverview();
});

/** 离开详情页时清理共享路由元数据，避免动态标题污染后续页面。 */
onBeforeUnmount(() => {
  route.meta.title = undefined;
});
</script>

<template>
  <main class="project-overview-page">
    <a-result
      v-if="failed"
      status="warning"
      :title="t('projectManagement.feedback.detailFailed')"
      ><template #extra>
        <a-button @click="handleRetry">{{
          t("projectManagement.modal.retry")
        }}</a-button>
      </template></a-result
    >
    <div v-else-if="loading" class="pop-loading">
      <a-spin />
    </div>
    <template v-else>
      <OverviewSection
        v-for="section in sections"
        :key="section.key"
        :index="section.index"
        :title="section.title"
        :items="section.items"
      />
    </template>
  </main>
</template>

<style scoped>
/* 竖版详情页：六个卡片单列纵向排布，页面背景使用布局底色并由自身滚动。 */
.project-overview-page {
  display: flex;
  flex-direction: column;
  gap: 16px;
  width: 100%;
  min-width: 0;
  min-height: 0;
  overflow-y: auto;
  background: var(--dm-bg-layout);
}

/* 加载占位保持整页居中，避免数据到达时内容区跳动。 */
.pop-loading {
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: center;
  min-height: 240px;
}
</style>
