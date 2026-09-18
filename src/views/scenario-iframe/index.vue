<template>
  <main class="scenario-iframe-page">
    <a-empty
      v-if="!panelState.ready"
      class="sip__empty"
      :description="panelState.message"
    />
    <section
      v-else
      class="sip__panel"
      :class="panelState.className"
      :style="panelState.style"
      :data-layout-id="panelState.layoutId"
    >
      <component
        :is="node.component"
        v-for="node in panelState.layout"
        :key="node.id"
        :class="node.className"
        :style="node.style"
        v-bind="node.props"
      >
        <template
          v-for="slot in node.slots ?? []"
          :key="slot.name"
          #[slot.name]
        >
          <div :class="slot.className" :style="slot.style">
            <component :is="slot.component" v-bind="slot.props" />
          </div>
        </template>
      </component>
    </section>
  </main>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useRoute } from "vue-router";

import { getScenarioLayout } from "./layouts";
import { SCENARIO_MISSING_PARAMS_MESSAGE } from "./config";
import type { ScenarioLayoutConfig } from "./type";

interface ScenarioRouteParams {
  scenarioType?: string;
  taskId?: string;
  itemId?: string;
}

interface ScenarioPanelState {
  ready: boolean;
  message: string;
  layoutId: string;
  layout: ScenarioLayoutConfig["layout"];
  className?: string;
  style?: ScenarioLayoutConfig["style"];
}

const route = useRoute();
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
      layout: [],
      className: undefined,
      style: undefined,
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
      layout: [],
      className: undefined,
      style: undefined,
      message: `暂无数据，未找到场景「${params.value.scenarioType}」的布局「${layoutId.value}」，无法打开面板`,
    };
  }

  return {
    ready: true,
    layoutId: layout.layoutId,
    layout: layout.layout,
    className: layout.className,
    style: layout.style,
    message: "",
  };
});
</script>

<style scoped lang="less">
.scenario-iframe-page {
  width: 100%;
  height: 100%;
  min-height: 100vh;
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
