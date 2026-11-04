<script setup lang="ts">
import { computed, inject, shallowRef, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import {
  AppstoreOutlined,
  DatabaseOutlined,
  NodeIndexOutlined,
  RobotOutlined,
  ExperimentOutlined,
  DeploymentUnitOutlined,
  AimOutlined,
} from "@ant-design/icons-vue";
import {
  getScenarioDesignDetailApi,
  type ScenarioDesign,
} from "@/api/scenario-design";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
import { metrics } from "@/api/scenario-workbench/metrics";
import type { ModuleKey, ResourceModule } from "@/api/scenario-workbench/types";
import { useText } from "./useText";
import MetricGrid from "./components/MetricGrid.vue";
import ResourcePage from "./components/ResourcePage.vue";

const route = useRoute(),
  router = useRouter();
const { tr } = useText();
const setBreadcrumb = inject(MAIN_LAYOUT_BREADCRUMB);
const scene = shallowRef<ScenarioDesign>();
const loading = ref(false),
  failed = ref(false);
const tabs = [
  { key: "overview", icon: AppstoreOutlined },
  { key: "assets", icon: DatabaseOutlined },
  { key: "workflows", icon: NodeIndexOutlined },
  { key: "models", icon: RobotOutlined },
  { key: "evaluations", icon: ExperimentOutlined },
  { key: "projects", icon: DeploymentUnitOutlined },
  { key: "tasks", icon: AimOutlined },
] as const;
const active = computed<ModuleKey>(
  () => tabs.find((tab) => tab.key === route.params.module)?.key ?? "overview",
);
const resource = computed<ResourceModule | undefined>(() =>
  active.value === "overview" ? undefined : active.value,
);
const seeded = computed(
  () => scene.value?.id === 1 && scene.value?.name === "自动驾驶",
);
const title = computed(() =>
  seeded.value
    ? tr("title")
    : tr("sceneTitle", { name: scene.value?.name ?? "" }),
);
const overviewMetrics = computed(() =>
  metrics.overview.map((item) =>
    seeded.value ? item : { ...item, value: 0, detail: "empty" },
  ),
);

/** 按场景加载基础信息，非法或已删除 ID 明确显示失败页。 */
async function load(): Promise<void> {
  loading.value = true;
  failed.value = false;
  scene.value = undefined;
  try {
    scene.value = await getScenarioDesignDetailApi(Number(route.params.id));
  } catch {
    failed.value = true;
  } finally {
    loading.value = false;
  }
}
/** 标签与总览指标导航统一写入路由，刷新和浏览器后退保持当前模块。 */
function handleTab(key: string | number): void {
  void router.push({
    name: "scenario-detail",
    params: {
      id: route.params.id,
      module: key === "overview" ? undefined : key,
    },
  });
}
/** 错误页和返回按钮均回到场景列表。 */
function handleBack(): void {
  void router.push({ name: "scenario-config" });
}
watch(() => route.params.id, load, { immediate: true });
watch(
  [title, () => route.fullPath],
  () => {
    setBreadcrumb?.(() => [
      { path: "/scenario-config", title: tr("sceneList") },
      { path: route.fullPath, title: title.value },
    ]);
  },
  { immediate: true },
);
</script>
<template>
  <main class="scenario-workbench flex-column gap-24">
    <a-spin v-if="loading" class="pd-32" />
    <a-result v-else-if="failed" status="error" :title="tr('loadFailed')">
      <template #extra
        ><a-space
          ><a-button @click="load">{{ tr("retryLoad") }}</a-button
          ><a-button type="primary" @click="handleBack">{{
            tr("sceneList")
          }}</a-button></a-space
        ></template
      >
    </a-result>
    <template v-else-if="scene">
      <a-tabs :active-key="active" class="sw-tabs" @change="handleTab">
        <a-tab-pane v-for="tab in tabs" :key="tab.key"
          ><template #tab
            ><component :is="tab.icon" />{{ tr(tab.key) }}</template
          ></a-tab-pane
        >
      </a-tabs>
      <a-card
        v-if="active === 'overview'"
        :bordered="false"
        class="sw-overview"
      >
        <h2 class="font-xl m-0">{{ tr("overviewTitle") }}</h2>
        <MetricGrid
          :items="overviewMetrics"
          :show-details="false"
          clickable
          @navigate="handleTab"
        />
      </a-card>
      <ResourcePage
        v-else-if="resource"
        :key="scene.id + resource"
        :module="resource"
        :scene-id="scene.id"
        :seeded="seeded"
      />
    </template>
  </main>
</template>
<style scoped>
.scenario-workbench {
  min-height: 0;
  color: var(--dm-text);
}
.sw-tabs :deep(.ant-tabs-nav) {
  margin-bottom: 0;
}
.sw-tabs :deep(.ant-tabs-nav::before) {
  border-bottom: 0;
}
.sw-tabs :deep(.ant-tabs-content-holder) {
  display: none;
}
.sw-overview :deep(.ant-card-body) {
  padding: 20px;
}
</style>
