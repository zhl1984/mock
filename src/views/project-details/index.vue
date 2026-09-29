<script setup lang="ts">
import { computed, inject, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import { message } from "ant-design-vue";

import { getProjectDetailApi, type ProjectDetail } from "@/api/project";
import {
  MAIN_LAYOUT_BREADCRUMB,
  type MainLayoutBreadcrumbSetter,
} from "@/constants/inject";
import ProjectFormSection from "@/views/project-management/components/ProjectFormSection.vue";
import { getLocalProjectDetail } from "@/views/project-management/project-detail-mock";
import { PROJECT_TYPE_CATEGORIES } from "@/views/project-management/project-type-options";

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const setLayoutPath = inject<MainLayoutBreadcrumbSetter>(
  MAIN_LAYOUT_BREADCRUMB,
);
const projectCode = computed(() => String(route.params.id ?? ""));
const detail = ref<ProjectDetail | null>(null);
const loading = ref(true);
const failed = ref(false);

const emptyText = computed(() =>
  t("projectManagement.modal.scene.detailEmpty"),
);
const memberIds = computed(() => {
  const project = detail.value;
  if (!project) return [];
  return Array.from(
    new Set([
      ...(project.annotatorUserIds ?? []),
      ...Object.values(project.qualityUserIds ?? {}).flat(),
    ]),
  );
});
const annotationTypeLabels = new Map(
  PROJECT_TYPE_CATEGORIES.map((category, index) => [index + 1, category.label]),
);

/** 加载项目详情；页面不再请求任务列表或模型迭代记录。 */
async function loadDetail() {
  loading.value = true;
  failed.value = false;
  try {
    detail.value = import.meta.env.DEV
      ? getLocalProjectDetail(projectCode.value)
      : await getProjectDetailApi(projectCode.value);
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
function displayMembers(): string {
  return memberIds.value.length
    ? memberIds.value.map((id) => `#${id}`).join("、")
    : emptyText.value;
}

/** 返回项目列表。 */
function handleBack() {
  void router.push({ name: "project-management" });
}

onMounted(() => {
  const path = `/project-management/${projectCode.value}`;
  setLayoutPath?.(() => [
    {
      path: "/project-management",
      title: t("navigation.menus.projectManagement"),
    },
    { path, title: t("navigation.pages.projectDetail") },
  ]);
  void loadDetail();
});
watch(projectCode, () => void loadDetail());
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
          <ProjectFormSection :title="t('projectManagement.createPage.basic')">
            <dl class="pdp-grid">
              <div>
                <dt>{{ t("projectManagement.modal.basic.name") }}</dt>
                <dd>{{ displayValue(detail.projectName) }}</dd>
              </div>
              <div>
                <dt>{{ t("projectManagement.table.projectCode") }}</dt>
                <dd>{{ displayValue(detail.projectCode) }}</dd>
              </div>
              <div>
                <dt>{{ t("projectManagement.createPage.projectType") }}</dt>
                <dd>
                  {{
                    annotationTypeLabels.get(detail.annotationTypeId) ??
                    `#${detail.annotationTypeId}`
                  }}
                </dd>
              </div>
              <div>
                <dt>{{ t("projectManagement.modal.basic.owner") }}</dt>
                <dd>{{ displayValue(detail.ownerUserName) }}</dd>
              </div>
              <div>
                <dt>{{ t("projectManagement.createPage.sceneType") }}</dt>
                <dd>{{ displayValue(detail.sceneName) }}</dd>
              </div>
              <div>
                <dt>{{ t("projectManagement.createPage.dateRange") }}</dt>
                <dd>{{ displayValue(detail.deadline) }}</dd>
              </div>
              <div class="pdp-grid-wide">
                <dt>{{ t("projectManagement.createPage.description") }}</dt>
                <dd>{{ displayValue(detail.projectDesc) }}</dd>
              </div>
            </dl>
          </ProjectFormSection>

          <ProjectFormSection
            :title="t('projectManagement.createPage.dataSource')"
          >
            <dl class="pdp-grid">
              <div>
                <dt>{{ t("projectManagement.modal.dataSource.dataset") }}</dt>
                <dd>
                  {{ detail.datasetId ? `#${detail.datasetId}` : emptyText }}
                </dd>
              </div>
              <div>
                <dt>{{ t("projectManagement.modal.dataSource.dataType") }}</dt>
                <dd>{{ displayValue(detail.dataType) }}</dd>
              </div>
              <div>
                <dt>{{ t("projectManagement.modal.dataSource.batchSize") }}</dt>
                <dd>{{ displayValue(detail.batchSize) }}</dd>
              </div>
            </dl>
          </ProjectFormSection>

          <ProjectFormSection
            :title="t('projectManagement.createPage.labelTemplate')"
          >
            <p class="pdp-empty">{{ emptyText }}</p>
          </ProjectFormSection>

          <ProjectFormSection
            :title="t('projectManagement.createPage.members')"
          >
            <dl class="pdp-grid">
              <div class="pdp-grid-wide">
                <dt>{{ t("projectManagement.createPage.memberList") }}</dt>
                <dd>{{ displayMembers() }}</dd>
              </div>
            </dl>
          </ProjectFormSection>

          <ProjectFormSection
            :title="t('projectManagement.createPage.qualityPlan')"
          >
            <p class="pdp-empty">{{ emptyText }}</p>
          </ProjectFormSection>

          <ProjectFormSection
            :title="t('projectManagement.createPage.iteration')"
          >
            <dl class="pdp-grid">
              <div>
                <dt>{{ t("projectManagement.createPage.preAnnotation") }}</dt>
                <dd>{{ t("projectManagement.iteration.disabled") }}</dd>
              </div>
              <div>
                <dt>{{ t("projectManagement.createPage.modelIteration") }}</dt>
                <dd>
                  {{
                    t(
                      detail.iterationEnabled
                        ? "projectManagement.iteration.enabled"
                        : "projectManagement.iteration.disabled",
                    )
                  }}
                </dd>
              </div>
              <div>
                <dt>{{ t("projectManagement.createPage.accuracy") }}</dt>
                <dd>
                  {{ displayValue(detail.iterationConfig?.targetAccuracy) }}
                </dd>
              </div>
              <div>
                <dt>{{ t("projectManagement.modal.dataSource.rounds") }}</dt>
                <dd>{{ displayValue(detail.iterationConfig?.maxRounds) }}</dd>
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

.pdp-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 24px 40px;
  margin: 0;
}

.pdp-grid-wide {
  grid-column: 1 / -1;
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

.pdp-empty {
  margin: 0;
  color: var(--dm-text-3);
}

@media (width <= 640px) {
  .pdp-grid {
    grid-template-columns: 1fr;
  }

  .pdp-grid-wide {
    grid-column: auto;
  }
}
</style>
