<script setup lang="ts">
import { onBeforeUnmount, ref, shallowRef } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import { FullscreenOutlined } from "@ant-design/icons-vue";
import type { ProjectIteration } from "@/api/project";
import {
  getSaltIterationsApi,
  getSaltVisualizationApi,
  type SaltVisualization,
} from "@/api/salt-visualization";
import ModelIterationPanel from "./ModelIterationPanel.vue";
import SaltEvolution from "@/views/project-management/salt-visualization/components/SaltEvolution.vue";

/**
 * 仅由开启 SALT 的项目详情挂载，关闭时不会触发任何概览请求。
 * 父级以 projectCode 为 key，切换项目后使用全新的加载和播放状态。
 * 复用原统计与轮次表，向量预览经 slot 插入，不复制表格逻辑。
 */
const props = defineProps<{ projectCode: string }>();
const { t } = useI18n();
const router = useRouter();
const iterations = shallowRef<ProjectIteration[]>([]);
const visualization = shallowRef<SaltVisualization | null>(null);
const loading = ref(true);
const failed = ref(false);
let disposed = false;

/**
 * 概览与向量快照独立于配置详情加载，失败时提供局部重试。
 * 两项请求返回后才结束加载，防止用户把占位零值误读为最终统计。
 * disposed 只阻止已经离开页面的异步结果写回，不修改请求层取消策略。
 */
async function loadOverview() {
  loading.value = true;
  failed.value = false;
  try {
    const [rows, data] = await Promise.all([
      getSaltIterationsApi(props.projectCode),
      getSaltVisualizationApi(props.projectCode),
    ]);
    if (disposed) return;
    iterations.value = rows;
    visualization.value = data;
  } catch {
    // 仅影响 SALT 模块，避免一项加载失败清空已经可看的项目配置。
    if (!disposed) failed.value = true;
  } finally {
    if (!disposed) loading.value = false;
  }
}

/** 使用现有项目编码进入工作台，不新建菜单或额外权限。 */
function handleOpenVisualization() {
  void router.push({
    name: "project-salt-visualization",
    params: { id: props.projectCode },
  });
}

void loadOverview();
onBeforeUnmount(() => {
  disposed = true;
});
</script>

<template>
  <a-spin :spinning="loading" class="salt-overview-card">
    <a-result
      v-if="failed"
      status="warning"
      :title="t('projectManagement.saltVisualization.loadFailed')"
    >
      <template #extra
        ><a-button @click="loadOverview">{{
          t("projectManagement.saltVisualization.retry")
        }}</a-button></template
      >
    </a-result>
    <ModelIterationPanel
      v-else
      :iterations="iterations"
      :page-size="10"
      :title="t('projectManagement.saltVisualization.overview')"
    >
      <template #extra>
        <!-- 标题区入口始终可用，未接入快照时由工作台展示明确空态。 -->
        <a-button type="primary" @click="handleOpenVisualization"
          ><FullscreenOutlined />{{
            t("projectManagement.saltVisualization.open")
          }}</a-button
        >
      </template>
      <template #visualization>
        <!-- 无快照不绘制伪造向量，原人机协同与迭代趋势仍保留。 -->
        <div v-if="visualization" class="soc-preview pd-16">
          <div class="flex-between flex-wrap gap-12 m-b-16">
            <strong class="font-md">{{
              t("projectManagement.saltVisualization.title")
            }}</strong
            ><a-tag>{{ t("projectManagement.saltVisualization.demo") }}</a-tag>
          </div>
          <SaltEvolution :data="visualization" compact />
        </div>
      </template>
    </ModelIterationPanel>
  </a-spin>
</template>

<style scoped>
.salt-overview-card {
  min-width: 0;
}
.salt-overview-card :deep(.model-iteration-panel) {
  margin-top: 0;
}
.salt-overview-card :deep(.mip-header) {
  flex-wrap: wrap;
  gap: 12px;
}
.soc-preview {
  /* 与原两张统计卡使用相同的边界层级，避免预览形成额外视觉强调。 */
  border: 1px solid var(--dm-border-2);
  border-radius: 8px;
}
</style>
