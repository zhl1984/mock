<template>
  <main class="scenario-iframe-page">
    <a-empty
      v-if="!panelState.ready"
      class="sip__empty"
      :description="panelState.message"
    />
    <section v-else class="sip__panel" :data-layout-id="panelState.layoutId">
      <ScenarioMessageManager
        :platform-type="getPanelPlatformType(panelState)"
        :message-events="panelState.messageEvents"
      >
        <template #default="{ messageListeners, messageProps }">
          <component
            :is="panelState.component"
            v-bind="messageProps"
            v-on="messageListeners"
          />
        </template>
      </ScenarioMessageManager>
    </section>
  </main>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, watch } from "vue";
import { useRoute } from "vue-router";
import { DEFAULT_THEME, DEFAULT_LOCALE } from "@/constants/global";
import { useThemeStore } from "@/stores/theme";
import { setLocale } from "@/locales";

import { getScenarioLayout } from "./layouts";
import { SCENARIO_MISSING_PARAMS_MESSAGE } from "./config";
import ScenarioMessageManager from "./messages/ScenarioMessageManager.vue";
import type { Component } from "vue";
import type { ScenarioLayoutConfig, ScenarioPlatformType } from "./type";

interface ScenarioRouteParams {
  scenarioType?: string;
  taskId?: string;
  itemId?: string;
}

interface ScenarioPanelState {
  ready: boolean;
  message: string;
  layoutId: string;
  component?: Component;
  platformType?: ScenarioPlatformType;
  messageEvents?: ScenarioLayoutConfig["messageEvents"];
}

const route = useRoute();
// 仅初始化时读取 URL；后续 setContext 消息更新不能被初始参数覆盖。
const themeStore = useThemeStore();
themeStore.setRuntimeThemeMode(
  typeof route.query.theme === "string" ? route.query.theme : DEFAULT_THEME,
);
setLocale(
  typeof route.query.locale === "string" ? route.query.locale : DEFAULT_LOCALE,
);
const params = computed(() => route.params as ScenarioRouteParams);
const layoutId = computed(() => {
  const value = route.query.layoutId;
  return typeof value === "string" ? value.trim() : "";
});

/** 校验路由参数并解析受控布局，参数或布局缺失时返回空状态。 */
const panelState = computed<ScenarioPanelState>(() => {
  const missing = [
    ["scenarioType", params.value.scenarioType],
    ["taskId", params.value.taskId],
    ["itemId", params.value.itemId],
    ["layoutId", layoutId.value],
  ]
    .filter(([, value]) => !value)
    .map(([name]) => name);

  if (missing.length > 0) {
    return {
      ready: false,
      layoutId: "",
      component: undefined,
      platformType: undefined,
      messageEvents: undefined,
      message: `${SCENARIO_MISSING_PARAMS_MESSAGE}：${missing.join("、")}`,
    };
  }

  const layout = getScenarioLayout(
    params.value.scenarioType as string,
    layoutId.value,
  );
  if (!layout) {
    return {
      ready: false,
      layoutId: layoutId.value,
      component: undefined,
      platformType: undefined,
      messageEvents: undefined,
      message: `暂无数据，未找到场景「${params.value.scenarioType}」的布局「${layoutId.value}」，无法打开面板`,
    };
  }

  return {
    ready: true,
    layoutId: layout.layoutId,
    component: layout.component,
    platformType: layout.platformType,
    messageEvents: layout.messageEvents,
    message: "",
  };
});
const SCENARIO_DOCUMENT_CLASS = "scenario-embedded-page";
const MODAL_DOCUMENT_CLASS = "scenario-modal-embedded-page";

// 场景面板由宿主分配窄视口，不能继承管理页面的最小宽度。
document.documentElement.classList.add(SCENARIO_DOCUMENT_CLASS);

// modal iframe 必须透出宿主；只清除文档底色，保留弹窗自身的半透明遮罩。
watch(
  () => panelState.value.platformType === "modal",
  (modal) =>
    document.documentElement.classList.toggle(MODAL_DOCUMENT_CLASS, modal),
  { immediate: true },
);
onBeforeUnmount(() => {
  document.documentElement.classList.remove(SCENARIO_DOCUMENT_CLASS);
  document.documentElement.classList.remove(MODAL_DOCUMENT_CLASS);
});

/** 仅在已匹配布局的渲染分支读取平台类型，避免污染未就绪状态。 */
function getPanelPlatformType(state: ScenarioPanelState): ScenarioPlatformType {
  if (!state.platformType) {
    throw new Error("Cannot render a panel without a platform type");
  }
  return state.platformType;
}
</script>

<style scoped lang="less">
.scenario-iframe-page {
  /* 使用可用宽度，避免内容纵向滚动后 100vw 额外包含滚动条宽度。 */
  width: 100%;
  height: 100vh;
  display: flex;
  flex-direction: column;
}

.sip__empty {
  margin: auto;
}

.sip__panel {
  flex: 1;
  min-height: 0;
}
</style>
