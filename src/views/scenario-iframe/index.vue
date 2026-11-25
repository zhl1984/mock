<template>
  <a-config-provider :theme="panelTheme">
    <main class="scenario-iframe-page">
      <a-empty
        v-if="!panelState.ready"
        class="sip__empty"
        :description="panelState.message"
      />
      <section
        v-else
        class="sip__panel"
        :class="{ 'sip__panel--host-border': usesHostPanelBorder }"
        :data-layout-id="panelState.layoutId"
      >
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
  </a-config-provider>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, watch } from "vue";
import { useRoute } from "vue-router";
import { DEFAULT_LOCALE } from "@/constants/global";
import { setLocale } from "@/locales";
import { useThemeStore } from "@/stores/theme";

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
const themeStore = useThemeStore();
// 仅覆盖场景深色控件；浅色继承 App，浮层通过 ConfigProvider 同步令牌。
const panelTheme = computed(() => ({
  token: themeStore.isDark
    ? {
        colorBgLayout: "#0b1220",
        colorBgContainer: "#0f1726",
        colorBgElevated: "#111c2d",
        colorBorder: "#2a405d",
        colorBorderSecondary: "#20314a",
        colorText: "#dce6f5",
        colorTextSecondary: "#8798b1",
        colorTextTertiary: "#697b95",
        colorTextQuaternary: "#697b95",
        colorTextPlaceholder: "#697b95",
        colorPrimaryBg: "#102340",
        colorPrimaryBgHover: "#1d2f49",
        controlItemBgActive: "#102340",
        controlItemBgActiveHover: "#1d2f49",
        controlItemBgHover: "#1d2f49",
      }
    : {},
}));
// 仅初始化时读取语言；主题由 App 的 Store 统一初始化。
setLocale(
  typeof route.query.locale === "string" ? route.query.locale : DEFAULT_LOCALE,
);
const params = computed(() => route.params as ScenarioRouteParams);
const layoutId = computed(() => {
  const value = route.query.layoutId;
  return typeof value === "string" ? value.trim() : "";
});

/** 图像宿主提供主面板外框，属性面板和独立访问沿用各自边界。 */
const usesHostPanelBorder = computed(
  () =>
    params.value.scenarioType === "2d" &&
    route.query.panelBorder === "host" &&
    (layoutId.value === "label-panel" || layoutId.value === "qc"),
);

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

<style lang="less">
/* 场景统一内间距，深浅主题及挂到 body 的浮层均可继承。 */
html.scenario-embedded-page {
  --sip-padding: 12px;
}

/* 根节点限定在场景 iframe，兼顾挂到 body 的浮层；卸载时已有逻辑移除标识。 */
html.theme-dark.scenario-embedded-page {
  --dm-bg-layout: #0b1220;
  --dm-bg-container: #0b1220;
  --dm-bg-elevated: #111c2d;
  --dm-border: #2a405d;
  --dm-border-2: #20314a;
  --dm-border-disabled: #20314a;
  --dm-text: #dce6f5;
  --dm-text-2: #8798b1;
  --dm-text-3: #697b95;
  --dm-text-4: #697b95;
  --dm-primary-bg: #102340;
  --dm-primary-bg-hover: #1d2f49;
  --dm-item-active-bg: #102340;
  --dm-item-hover-bg: #1d2f49;
  --sip-object-bg: #111c2d;
  --sip-review-deleted-bg: #111827;
  --sip-review-error: #ff4d4f;
  --sip-review-warning: #faad14;
  --sip-review-sample-icon: #b7c4d7;
  --sip-review-text: #b7c4d7;
  --sip-comment-body: #0f1726;
  --sip-comment-primary: #2f6ff6;
}
</style>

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

.sip__panel.sip__panel--host-border :deep(.scenario-label-panel),
.sip__panel.sip__panel--host-border :deep(.qc-history-layout) {
  border: 0;
  border-radius: 0;
  box-shadow: none;
}

/* 普通对象使用独立底色，选中态继续由模板自身的主题变量控制。 */
:deep(.scenario-label-panel .sof-item:not(.sof-item--active)) {
  background: var(--sip-object-bg, transparent);
}
</style>
