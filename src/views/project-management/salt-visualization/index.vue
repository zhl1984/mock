<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import { ArrowLeftOutlined } from "@ant-design/icons-vue";
import { getProjectDetailApi } from "@/api/project";
import {
  getSaltVisualizationApi,
  type SaltVisualization,
} from "@/api/salt-visualization";
import { getLocalProjectDetail } from "@/views/project-management/project-detail-mock";
import SaltVectorAtlas from "./components/SaltVectorAtlas.vue";

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const projectCode = computed(() => String(route.params.id ?? ""));
const fromRecords = computed(() => route.query.from === "records");
const data = shallowRef<SaltVisualization | null>(null);
const loading = ref(true);
const failed = ref(false);
const enabled = ref(false);
const projectName = ref("");
let requestVersion = 0;

const emptyText = computed(() =>
  t(
    enabled.value
      ? "projectManagement.saltVisualization.empty"
      : "projectManagement.saltVisualization.disabled",
  ),
);

async function loadVisualization() {
  const version = ++requestVersion;
  loading.value = true;
  failed.value = false;
  data.value = null;
  enabled.value = false;
  projectName.value = "";
  try {
    // const project = import.meta.env.DEV
    //   ? getLocalProjectDetail(projectCode.value)
    //   : await getProjectDetailApi(projectCode.value);
    const project = await getLocalProjectDetail(projectCode.value);
    if (version !== requestVersion) return;
    if (!project) throw new Error("Project not found");
    enabled.value = project.iterationEnabled;
    projectName.value = project.projectName;
    if (!project.iterationEnabled) return;
    const snapshot = await getSaltVisualizationApi(projectCode.value);
    if (version === requestVersion) data.value = snapshot;
  } catch {
    if (version === requestVersion) failed.value = true;
  } finally {
    if (version === requestVersion) loading.value = false;
  }
}

function handleBack() {
  void router.push({
    name: fromRecords.value ? "project-salt-records" : "project-detail",
    params: { id: projectCode.value },
  });
}

watch(projectCode, loadVisualization, { immediate: true });
onBeforeUnmount(() => {
  requestVersion += 1;
});
</script>

<template>
  <main class="salt-vector-page">
    <SaltVectorAtlas
      v-if="!loading && data"
      :data="data"
      :project-name="projectName"
      @back="handleBack"
    />
    <div v-else class="sv-state">
      <button type="button" class="sv-back" @click="handleBack">
        <ArrowLeftOutlined />
        {{ t("projectManagement.saltVisualization.backRecords") }}
      </button>
      <a-spin v-if="loading" />
      <a-result
        v-else-if="failed"
        status="warning"
        :title="t('projectManagement.saltVisualization.loadFailed')"
      >
        <template #extra>
          <a-button @click="loadVisualization">
            {{ t("projectManagement.saltVisualization.retry") }}
          </a-button>
        </template>
      </a-result>
      <a-empty v-else :description="emptyText" />
    </div>
  </main>
</template>

<style scoped>
.salt-vector-page {
  position: fixed;
  inset: 0;
  z-index: 1200;
  width: 100vw;
  height: 100vh;
  height: 100dvh;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  background: #030405;
}
.sv-state {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  color: #d7dfeb;
  background: #0b1220;
}
.sv-state :deep(.ant-empty-description),
.sv-state :deep(.ant-result-title),
.sv-state :deep(.ant-result-subtitle) {
  color: #b8c4d5;
}
.sv-back {
  position: absolute;
  top: 12px;
  left: 12px;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 34px;
  padding: 0 12px;
  color: #cad5e5;
  background: #172237;
  border: 1px solid #35435a;
  border-radius: 4px;
  cursor: pointer;
}
</style>
