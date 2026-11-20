<script setup lang="ts">
import { ref, type Component } from "vue";
import type { FunctionPanelTab } from "../useFunctionPanels";
defineProps<{
  open: boolean;
  dockable?: boolean;
  resizable?: boolean;
  light?: boolean;
  activeTab: FunctionPanelTab | null;
  tabs: {
    tab: FunctionPanelTab;
    title: string;
    icon: Component;
    count?: number;
  }[];
  label: string;
  tabsLabel: string;
}>();
const emit = defineEmits<{
  (event: "resize-start", value: PointerEvent): void;
  (event: "select", tab: FunctionPanelTab): void;
}>();
const element = ref<HTMLElement>();
const stackElement = ref<HTMLElement>();
// 业务组件只提供面板内容；根容器、固定分区和功能栏在三端只维护这里。
defineExpose({ element, stackElement });
</script>
<template>
  <aside
    ref="element"
    class="annotation-result-panel"
    :class="{
      'annotation-result-panel--closed': !open,
      'annotation-result-panel--light': light,
      'annotation-result-panel--dockable': dockable,
    }"
    :aria-label="label"
  >
    <div
      v-if="resizable && open"
      class="arp-resize-handle"
      aria-hidden="true"
      @pointerdown.stop="emit('resize-start', $event)"
    />
    <slot name="detail" />
    <div ref="stackElement" class="arp-panel-stack"><slot /></div>
    <slot name="persistent" />
    <nav class="arp-tabs" :aria-label="tabsLabel" role="tablist">
      <button
        v-for="item in tabs"
        :key="item.tab"
        type="button"
        role="tab"
        :aria-label="item.title"
        :title="item.title"
        :aria-selected="activeTab === item.tab"
        :class="{ 'arp-tab--active': activeTab === item.tab }"
        @click="emit('select', item.tab)"
      >
        <span class="arp-validation-icon"
          ><component :is="item.icon" /><sup
            v-if="item.count"
            class="arp-validation-count"
            >{{ item.count > 99 ? "99+" : item.count }}</sup
          ></span
        >
      </button>
    </nav>
  </aside>
</template>
<style scoped lang="less">
@import "../panel-dock.less";
</style>
