<script setup lang="ts">
import { inject, onMounted, reactive } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
import ProjectMemberStep from "../components/ProjectMemberStep.vue";
import { createEmptyProjectDraft } from "../utils";
import BasicConfigSection from "./components/BasicConfigSection.vue";
import DataSourceSection from "./components/DataSourceSection.vue";
import LabelTemplateSection from "./components/LabelTemplateSection.vue";
import ModelServiceSection from "./components/ModelServiceSection.vue";
import QualityPlanSection from "./components/QualityPlanSection.vue";

const { t } = useI18n();
const router = useRouter();
const setLayoutPath = inject(MAIN_LAYOUT_BREADCRUMB);

/** 旧版表单草稿；仅模块 5 临时回接旧版成员实现供对照，其余字段不参与当前页面。 */
const legacyDraft = reactive(createEmptyProjectDraft());

/** 取消返回项目列表；v0.8 改造期间无提交行为，可直接返回。 */
function handleCancel(): void {
  void router.push({ name: "project-management" });
}

/** 直达路由和从列表进入都生成一致面包屑，不依赖历史缓存。 */
onMounted(() => {
  setLayoutPath?.(() => [
    {
      path: "/project-management",
      title: t("navigation.menus.projectManagement"),
    },
    {
      path: "/project-management/create",
      title: t("projectManagement.create.title"),
    },
  ]);
});
</script>

<template>
  <div class="project-create-page secondary-form-page">
    <div class="pcp-scroll">
      <!-- 模块 1：基础配置（已完成 v0.8 设计）。 -->
      <section class="pcp-section secondary-form-body">
        <h2 class="pcp-title font-md m-b-24">
          <span class="pcp-index">1.</span
          >{{ t("projectManagement.create.sections.basic") }}
        </h2>
        <BasicConfigSection />
      </section>
      <!-- 模块 2：数据来源（已完成 v0.8 设计）。 -->
      <section class="pcp-section">
        <h2 class="pcp-title font-md m-b-24">
          <span class="pcp-index">2.</span
          >{{ t("projectManagement.create.sections.dataSource") }}
        </h2>
        <DataSourceSection />
      </section>
      <!-- 模块 3：标签模版（已完成 v0.8 设计）。 -->
      <section class="pcp-section">
        <h2 class="pcp-title font-md m-b-24">
          <span class="pcp-index">3.</span
          >{{ t("projectManagement.create.sections.labelTemplate") }}
        </h2>
        <LabelTemplateSection />
      </section>
      <!-- 模块 4：质检方案（已完成 v0.8 设计）。 -->
      <section class="pcp-section">
        <h2 class="pcp-title font-md m-b-24">
          <span class="pcp-index">4.</span
          >{{ t("projectManagement.create.sections.qualityPlan") }}
        </h2>
        <QualityPlanSection />
      </section>
      <!-- 模块 5：团队成员（v0.8 设计中，临时回接旧版实现供对照，样式与交互暂沿用旧版）。 -->
      <section class="pcp-section">
        <h2 class="pcp-title font-md m-b-24">
          <span class="pcp-index">5.</span
          >{{ t("projectManagement.create.sections.members") }}
        </h2>
        <ProjectMemberStep
          v-model="legacyDraft.members"
          v-model:owner-user-id="legacyDraft.basic.ownerUserId"
          mode="create"
          :draft="legacyDraft"
        />
      </section>
      <!-- 模块 6：模型服务（已完成 v0.8 设计）。 -->
      <section class="pcp-section">
        <h2 class="pcp-title font-md m-b-24">
          <span class="pcp-index">6.</span
          >{{ t("projectManagement.create.sections.modelService") }}
        </h2>
        <ModelServiceSection />
      </section>
    </div>
    <!-- v0.8 表单设计期间确认按钮禁用，全部模块完成后恢复提交。 -->
    <footer class="pcp-actions secondary-form-footer">
      <a-button type="primary" disabled>{{
        t("projectManagement.create.confirm")
      }}</a-button>
      <a-button @click="handleCancel">{{
        t("projectManagement.create.cancel")
      }}</a-button>
    </footer>
  </div>
</template>

<style scoped>
/* v0.8 新建页：灰色内容区上纵向堆叠白色模块卡片，底部固定操作栏。 */
.project-create-page {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-height: 0;
  overflow: hidden;
  background: var(--dm-bg-layout);
}

.pcp-scroll {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 0;
  min-height: 0;
  padding-bottom: 24px;
  overflow-y: auto;
  background: var(--dm-bg-container);
}

/* 模块卡片样式与新版项目详情页的总览卡片保持一致。 */
.pcp-section {
  box-sizing: border-box;
  flex: 0 0 auto;
  margin-right: 20px;
  margin-left: 20px;
  padding: 20px 4px;
  border-bottom: 1px solid #f0f0f0;
  background: var(--dm-bg-container);
}

.pcp-section:last-child {
  border-bottom: 0;
}

.pcp-title {
  color: var(--dm-text);
  font-weight: 600;
}

.pcp-index {
  margin-right: 4px;
}

.pcp-actions {
  display: flex;
  flex: 0 0 auto;
  gap: 12px;
  padding: 16px 24px;
  border-top: 1px solid #f0f0f0;
  border-radius: 0 0 8px 8px;
  background: var(--dm-bg-container);
}

.project-create-page :deep(.ant-form-item) {
  width: 400px;
  max-width: 100%;
}

.project-create-page :deep(.ant-form-item-control-input-content > *) {
  width: 100%;
}

.project-create-page :deep(.ant-form-item-label > label) {
  color: #1f1f1f;
  font-weight: 600;
}

.project-create-page :deep(.ant-select-selector),
.project-create-page :deep(.ant-picker),
.project-create-page :deep(.ant-input-number),
.project-create-page :deep(.ant-input),
.project-create-page :deep(.ant-input-affix-wrapper) {
  min-height: 32px;
}
</style>
