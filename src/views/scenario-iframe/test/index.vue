<script setup lang="ts">
import { computed, reactive, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import { useThemeStore } from "@/stores/theme";
import CommonIframe from "./components/CommonIframe.vue";
import { WORKBENCH_SCENARIOS } from "./scenarios";
import { useWorkbench } from "./useWorkbench";
import type { WorkbenchContext } from "./types";

const route = useRoute(),
  router = useRouter();
const { t, locale } = useI18n();
const theme = useThemeStore();
const definition = computed(
  () => WORKBENCH_SCENARIOS[String(route.params.scenarioType)],
);
const params = reactive({ taskId: "", itemId: "", mode: "annotation" });
const modes = ["annotation", "re", "qc", "readonly"];
const modeOptions = computed(() =>
  modes.map((value) => ({
    value,
    label: t(`scenarioWorkbench.modes.${value}`),
  })),
);
const editingParams = reactive({ value: false });
/** URL 只接受单值参数，不把重复 query 转换成错误业务 ID。 */
function queryText(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}
watch(
  () => route.query,
  (query) => {
    params.taskId = queryText(query.taskId);
    params.itemId = queryText(query.itemId);
    params.mode = modes.includes(queryText(query.mode))
      ? queryText(query.mode)
      : "annotation";
    editingParams.value = false;
  },
  { immediate: true },
);
const context = computed<WorkbenchContext | null>(() => {
  const taskId = queryText(route.query.taskId),
    itemId = queryText(route.query.itemId);
  if (!taskId || !itemId || !definition.value) return null;
  return {
    taskId,
    itemId,
    // 未知显式模式交给正式面板禁用处理，不回退成可编辑标注模式。
    mode: queryText(route.query.mode) || "annotation",
    locale: locale.value,
    theme: theme.isDark ? "dark" : "light",
  };
});
const {
  session,
  sdk,
  connectScene,
  panels,
  buttons,
  busy,
  tracking,
  elapsed,
  results,
  resultOpen,
  handleTracking,
  handleOpen,
  handleClose,
  handleReady,
  handleWaiting,
  handleAction,
} = useWorkbench(
  () => context.value,
  () => definition.value,
);
const viewerStyle = computed(() => ({
  minWidth: `${definition.value?.viewer.minWidth ?? 360}px`,
}));
const panelsStyle = computed(() => ({
  maxWidth: `${definition.value?.panels.width ?? 1000}px`,
}));
const resultText = computed(() => JSON.stringify(results.value, null, 2));
/** 提交参数后以 URL 为唯一上下文来源，刷新可重现同一测试入口。 */
function handleParameters() {
  if (params.taskId.trim() && params.itemId.trim())
    void router.replace({
      query: {
        ...route.query,
        taskId: params.taskId.trim(),
        itemId: params.itemId.trim(),
        mode: params.mode,
      },
    });
}
</script>

<template>
  <main class="scenario-test-page flex-column pd-12 gap-12 font-base">
    <a-empty v-if="!definition" :description="t('scenarioWorkbench.unknown')" />
    <template v-else>
      <a-form
        v-if="!context || editingParams.value"
        layout="inline"
        class="stp-parameters pd-16"
        @finish="handleParameters"
      >
        <a-form-item :label="t('scenarioWorkbench.taskId')" required
          ><a-input v-model:value="params.taskId"
        /></a-form-item>
        <a-form-item :label="t('scenarioWorkbench.itemId')" required
          ><a-input v-model:value="params.itemId"
        /></a-form-item>
        <a-form-item
          ><a-select
            v-model:value="params.mode"
            :options="modeOptions"
            class="stp-mode"
        /></a-form-item>
        <a-button type="primary" html-type="submit">{{
          t("scenarioWorkbench.open")
        }}</a-button>
      </a-form>
      <template v-if="context && session && sdk">
        <component
          :is="definition.header.component"
          :busy="busy"
          :tracking="tracking"
          :elapsed="elapsed"
          :buttons="buttons"
          @action="handleAction"
          @tracking="handleTracking"
          @open="handleOpen"
        >
          <template #leading
            ><a-button @click="editingParams.value = !editingParams.value">{{
              t("scenarioWorkbench.reset")
            }}</a-button></template
          >
        </component>
        <span class="stp-hint font-sm">{{
          t("scenarioWorkbench.collectOnly")
        }}</span>
        <div class="stp-body flex flex-1 gap-12">
          <div class="stp-viewer flex-1" :style="viewerStyle">
            <component
              :is="definition.viewer.component"
              :key="`${context.taskId}:${context.itemId}:${context.mode}`"
              :client="sdk"
              :context="context"
              @connect="connectScene"
            />
          </div>
          <div class="stp-panels flex gap-8" :style="panelsStyle">
            <CommonIframe
              v-for="panel in panels"
              :key="`${context.taskId}:${context.itemId}:${context.mode}:${panel.id}`"
              :panel="panel"
              :session="session"
              @ready="handleReady"
              @waiting="handleWaiting(panel.id)"
              @close="handleClose(panel.id)"
            />
          </div>
        </div>
      </template>
    </template>
    <a-modal
      v-model:open="resultOpen"
      :title="t('scenarioWorkbench.result')"
      :footer="null"
      width="800px"
    >
      <pre class="stp-result font-sm">{{ resultText }}</pre>
    </a-modal>
  </main>
</template>

<style scoped>
.scenario-test-page {
  height: 100dvh;
  overflow: hidden;
  background: var(--dm-bg-layout);
  color: var(--dm-text);
  box-sizing: border-box;
}
.stp-body {
  overflow: hidden;
}
.stp-viewer {
  height: 100%;
}
.stp-panels {
  flex: 0 1 65%;
  min-width: 0;
  overflow-x: auto;
  overflow-y: hidden;
  padding-bottom: 8px;
}
.stp-hint {
  color: var(--dm-text-3);
}
.stp-parameters {
  background: var(--dm-bg-container);
}
.stp-mode {
  width: 100px;
}
.stp-result {
  max-height: 65vh;
  overflow: auto;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
</style>
