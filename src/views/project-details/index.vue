<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import { message } from "ant-design-vue";
import { getProjectDetailApi } from "@/api/project";
import { getProjectIterationsApi, type ProjectIteration } from "@/api/project";
import ModelIterationPanel from "./components/ModelIterationPanel.vue";

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const projectCode = computed(() => String(route.params.id ?? ""));
const iterations = ref<ProjectIteration[]>([]);
const loading = ref(true);
const failed = ref(false);
// Keep the atlas disabled until project details explicitly enable it.
const visualizationEnabled = ref(false);

/**
 * 加载项目详情与模型自迭代轮次。
 * 业务规则：项目关闭模型迭代（iterationEnabled 为 false）时不请求无效的迭代接口，
 * 面板按空数据展示统一空态。
 */
async function loadPage() {
  visualizationEnabled.value = false;
  loading.value = true;
  failed.value = false;
  try {
    const project = await getProjectDetailApi(projectCode.value);
    visualizationEnabled.value = project.visualizationEnabled === true;
    iterations.value = project.iterationEnabled
      ? await getProjectIterationsApi(projectCode.value)
      : [];
  } catch (error) {
    failed.value = true;
    message.error(
      error instanceof Error
        ? error.message
        : t("projectManagement.detail.feedback.loadFailed"),
    );
  } finally {
    loading.value = false;
  }
}

/** 加载失败时返回项目列表。 */
function handleBack() {
  void router.push({ name: "project-management" });
}
// 切换项目编码时重新加载，避免残留上一项目的迭代数据。
watch(projectCode, () => {
  void loadPage();
});
onMounted(() => void loadPage());
</script>

<template>
  <main class="project-detail-page">
    <a-result
      v-if="failed"
      status="404"
      :title="t('projectManagement.detail.feedback.loadFailed')"
      ><template #extra
        ><a-button @click="handleBack">{{
          t("projectManagement.detail.actions.back")
        }}</a-button></template
      ></a-result
    >
    <!-- 加载中居中展示 spin，避免空数据面板闪烁。 -->
    <div v-else-if="loading" class="project-detail-loading">
      <a-spin />
    </div>
    <!-- v0.8 改造：仅保留 SALT 自主学习记录面板，未开启自迭代的项目按空数据展示。 -->
    <ModelIterationPanel
      v-else
      :iterations="iterations"
      :project-code="projectCode"
      :visualization-enabled="visualizationEnabled"
    />
  </main>
</template>

<style scoped>
/* SALT 自主学习记录页：页面内仅一块白色面板，整体随布局内容区滚动。 */
.project-detail-page {
  display: flex;
  flex-direction: column;
  width: 100%;
  min-width: 0;
  min-height: 0;
  overflow-x: hidden;
  overflow-y: auto;
  background: var(--dm-bg-layout);
}

.project-detail-loading {
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: center;
  min-height: 240px;
}
</style>
