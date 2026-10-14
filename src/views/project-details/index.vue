<script setup lang="ts">
import { computed, inject, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import { message } from "ant-design-vue";
import { QuestionCircleOutlined } from "@ant-design/icons-vue";

import {
  MAIN_LAYOUT_BREADCRUMB,
  type MainLayoutBreadcrumbSetter,
} from "@/constants/inject";
import ProjectFormSection from "@/views/project-management/components/ProjectFormSection.vue";
import { getLocalProjectDetail } from "@/views/project-management/project-detail-mock";
import { PROJECT_TYPE_CATEGORIES } from "@/views/project-management/project-type-options";
import type { ProjectDetailDisplay } from "@/views/project-management/types";

/** 只读字段仍沿用新建页的文案，辅助说明只在有关联配置时展示。 */
interface DetailField {
  label: string;
  value: string;
  hint?: string;
  help?: string;
}

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const setLayoutPath = inject<MainLayoutBreadcrumbSetter>(
  MAIN_LAYOUT_BREADCRUMB,
);
const projectCode = computed(() => String(route.params.id ?? ""));
const detail = ref<ProjectDetailDisplay | null>(null);
const loading = ref(true);
const failed = ref(false);

const emptyText = computed(() =>
  t("projectManagement.modal.scene.detailEmpty"),
);
// 审核键按层级映射，避免对象属性顺序改变一审、二审的人员归属。
const reviewerKeys = [
  "first",
  "second",
  "third",
  "fourth",
  "fifth",
  "sixth",
  "seventh",
  "eighth",
  "ninth",
];
const reviewerLevelNames = [
  "一",
  "二",
  "三",
  "四",
  "五",
  "六",
  "七",
  "八",
  "九",
];

/** 按新建页六个区域组织只读数据，不再混用旧版项目运行概览字段。 */
const sections = computed(() => {
  const project = detail.value;
  if (!project) return [];
  const category =
    PROJECT_TYPE_CATEGORIES.find((item) =>
      item.options.some((option) => option.value === project.projectType),
    ) ??
    PROJECT_TYPE_CATEGORIES.find(
      (item) =>
        item.value === project.dataType?.toLowerCase().replaceAll("_", "-"),
    );
  const subtype = category?.options.find(
    (item) => item.value === project.projectType,
  );
  const typeDisplay = [category?.label, subtype?.label]
    .filter(Boolean)
    .join(" / ");
  const template = project.labelTemplate;
  // 至少保留一审；方案存在空节点时也展示该节点，避免漏掉未分配成员。
  const qualityMembers = project.qualityUserIds ?? {};
  const populatedLevelCount = Math.max(
    0,
    ...reviewerKeys.map((key, index) =>
      key in qualityMembers ? index + 1 : 0,
    ),
  );
  const reviewerCount = Math.max(
    1,
    project.qualityPlan?.levelCount ?? 0,
    populatedLevelCount,
  );
  const memberFields: DetailField[] = [
    {
      label: t("projectManagement.createPage.membersRoleAnnotator"),
      value: displayMembers(project.annotatorUserIds),
    },
    ...Array.from({ length: reviewerCount }, (_, index) => ({
      label: t("projectManagement.createPage.membersRoleReviewerWithIndex", {
        index: reviewerLevelNames[index] ?? index + 1,
      }),
      value: displayMembers(
        qualityMembers[reviewerKeys[index] ?? String(index + 1)],
      ),
    })),
  ];
  const modelFields: DetailField[] = [
    {
      label: t("projectManagement.createPage.preAnnotation"),
      value: displayEnabled(project.preAnnotationEnabled),
      help: t("projectManagement.createPage.preAnnotationHint"),
    },
    {
      label: t("projectManagement.createPage.modelIteration"),
      value: displayEnabled(project.iterationEnabled),
      help: t("projectManagement.createPage.modelIterationHint"),
    },
  ];
  // 与新建页一致，关闭模型迭代时不展示准确度和轮数的配置项。
  if (project.iterationEnabled) {
    modelFields.push(
      {
        label: t("projectManagement.createPage.accuracy"),
        value: displayValue(project.iterationConfig?.targetAccuracy),
      },
      {
        label: t("projectManagement.modal.dataSource.rounds"),
        value: displayValue(project.iterationConfig?.maxRounds),
      },
    );
  }
  return [
    {
      key: "basic",
      fields: [
        {
          label: t("projectManagement.modal.basic.name"),
          value: displayValue(project.projectName),
        },
        {
          label: t("projectManagement.createPage.sceneType"),
          value: displayValue(project.sceneName),
        },
        {
          label: t("projectManagement.createPage.projectType"),
          value: displayValue(typeDisplay),
        },
        {
          label: t("projectManagement.createPage.dateRange"),
          value: `${displayValue(project.startDate)} ～ ${displayValue(project.deadline)}`,
        },
        {
          label: t("projectManagement.createPage.description"),
          value: displayValue(project.projectDesc),
        },
      ],
    },
    {
      key: "dataSource",
      fields: [
        {
          label: t("projectManagement.modal.dataSource.dataset"),
          value: project.datasetName
            ? t("projectManagement.createPage.datasetOption", {
                name: project.datasetName,
                count: project.dataCount,
              })
            : displayValue(
                project.datasetId ? `#${project.datasetId}` : undefined,
              ),
        },
        {
          label: t("projectManagement.modal.dataSource.batchSize"),
          value: displayValue(project.batchSize),
        },
      ],
    },
    {
      key: "labelTemplate",
      fields: [
        {
          label: t("projectManagement.createPage.labelTemplateSelect"),
          value: displayValue(template?.name),
          hint: template
            ? t("projectManagement.createPage.labelTemplateModelMatch", {
                value: t(
                  `labelManagement.templateList.modelMatch.${template.modelMatch}`,
                ),
              })
            : undefined,
        },
      ],
    },
    {
      key: "qualityPlan",
      fields: [
        {
          label: t("projectManagement.createPage.qualityPlanSelect"),
          value: displayValue(project.qualityPlan?.name),
        },
      ],
    },
    { key: "members", fields: memberFields },
    { key: "iteration", fields: modelFields },
  ] satisfies Array<{ key: string; fields: DetailField[] }>;
});

/** 加载项目创建配置，只读详情不加载任务或 SALT 记录数据。 */
async function loadDetail() {
  loading.value = true;
  failed.value = false;
  try {
    // detail.value = import.meta.env.DEV
    //   ? getLocalProjectDetail(projectCode.value)
    //   : await getProjectDetailApi(projectCode.value);
    detail.value = getLocalProjectDetail(projectCode.value);
    if (!detail.value)
      throw new Error(t("projectManagement.feedback.detailFailed"));
  } catch (error) {
    detail.value = null;
    failed.value = true;
    message.error(
      error instanceof Error
        ? error.message
        : t("projectManagement.feedback.detailFailed"),
    );
  } finally {
    loading.value = false;
  }
}

/** 将空值统一显示为暂无，避免只读详情出现空白。 */
function displayValue(value: unknown): string {
  if (value === undefined || value === null || value === "") {
    return emptyText.value;
  }
  return String(value);
}

/** 将成员 ID 列表格式化为只读展示文本。 */
function displayMembers(ids: number[] = []): string {
  return ids.length
    ? ids.map((id) => detail.value?.memberNames?.[id] ?? `#${id}`).join("、")
    : emptyText.value;
}

/** 未提供的开关状态显示暂无，不能把数据缺失误报为关闭。 */
function displayEnabled(value: boolean | undefined): string {
  if (value === undefined) return emptyText.value;
  return t(
    value
      ? "projectManagement.iteration.enabled"
      : "projectManagement.iteration.disabled",
  );
}

/** 返回项目列表。 */
function handleBack() {
  void router.push({ name: "project-management" });
}

// 直接进入详情或切换项目时都显式构造父级面包屑。
watch(
  projectCode,
  () => {
    const path = `/project-management/${projectCode.value}`;
    setLayoutPath?.(() => [
      {
        path: "/project-management",
        title: t("navigation.menus.projectManagement"),
      },
      { path, title: t("navigation.pages.projectDetail") },
    ]);
    void loadDetail();
  },
  { immediate: true },
);
</script>

<template>
  <main class="project-detail-page">
    <a-result
      v-if="failed"
      status="404"
      :title="t('projectManagement.feedback.detailFailed')"
    >
      <template #extra>
        <a-button @click="handleBack">{{ t("common.backToList") }}</a-button>
      </template>
    </a-result>

    <a-spin v-else :spinning="loading">
      <template v-if="detail">
        <div class="pdp-sections">
          <ProjectFormSection
            v-for="section in sections"
            :key="section.key"
            class="pdp-card"
            :title="t(`projectManagement.createPage.${section.key}`)"
          >
            <dl
              class="pdp-grid"
              :class="{ 'pdp-grid--members': section.key === 'members' }"
            >
              <div v-for="field in section.fields" :key="field.label">
                <dt>
                  {{ field.label }}
                  <a-tooltip v-if="field.help" :title="field.help">
                    <QuestionCircleOutlined
                      class="pdp-help"
                      :aria-label="field.help"
                    />
                  </a-tooltip>
                </dt>
                <dd>
                  {{ field.value }}
                  <span v-if="field.hint" class="pdp-hint">{{
                    field.hint
                  }}</span>
                </dd>
              </div>
            </dl>
          </ProjectFormSection>
        </div>
      </template>
    </a-spin>
  </main>
</template>

<style scoped>
.project-detail-page {
  width: 100%;
  min-width: 0;
  height: 100%;
  overflow-y: auto;
}

.pdp-sections {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding-bottom: 24px;
}

.pdp-card {
  overflow: hidden;
  border-radius: 8px;
}

.pdp-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 18px;
  margin: 0;
  width: 40%;
}

.pdp-grid--members {
  width: 100%;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: 16px;
}

.pdp-grid dt {
  margin-bottom: 8px;
  color: var(--dm-text-3);
}

.pdp-grid dd {
  margin: 0;
  color: var(--dm-text);
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.pdp-help {
  color: var(--dm-text-3);
}

.pdp-hint {
  display: inline-block;
  margin-left: 12px;
  color: var(--dm-text-2);
}

@media (width <= 640px) {
  .pdp-grid {
    width: 100%;
    grid-template-columns: 1fr;
  }
}
</style>
