<script setup lang="ts">
import { computed, ref } from "vue";
import { DownOutlined, ReloadOutlined } from "@ant-design/icons-vue";
import { labelColor } from "../colors";
import text from "@/locales/messages/salt";
import type { Dimension, Filters } from "../model";
import type { facets } from "../selectors";

// 本地仅保存展开状态，业务筛选继续由页面唯一状态源管理。
const props = defineProps<{
  data: ReturnType<typeof facets>;
  filters: Filters;
  dimension: Dimension | "all";
  options: { value: string; label: string }[];
  popupContainer: () => HTMLElement;
}>();
const emit = defineEmits<{
  toggle: [key: Dimension, value: string];
  resetView: [];
  dimension: [value: Dimension | "all"];
}>();
const expanded = ref(false);
// 全部模式不展示枚举，选择后由页面清除全部维度条件。
const canExpand = computed(() => props.dimension !== "all");
// 右侧图标占位随全部模式变化，菜单右缘始终对齐卡片。
const menuAlign = computed(() => ({ offset: [canExpand.value ? 34 : 6, 4] }));
const showValues = computed(() => expanded.value && canExpand.value);
const expandLabel = computed(() =>
  showValues.value ? text.collapseLegend : text.expandLegend,
);
const selectedValues = computed(() =>
  props.dimension === "all" ? [] : props.filters[props.dimension],
);
// 收起后仍可通过标题中的数量识别当前维度的选中状态。
const displayOptions = computed(() =>
  props.options.map((option) => ({
    ...option,
    label:
      option.value === props.dimension && selectedValues.value.length
        ? `${option.label} · ${selectedValues.value.length}`
        : option.label,
  })),
);
const activeDimensions = computed(
  () => Object.values(props.filters).filter((values) => values.length).length,
);
// 全部模式没有枚举，回退维度只用于类型安全的配色查找。
const itemDimension = computed(() =>
  props.dimension === "all" ? "weather" : props.dimension,
);
// 分面计数忽略自身筛选，确保未选项不会因多选而消失。
const rows = computed(
  () =>
    props.data
      .find((item) => item.key === props.dimension)
      ?.rows.map((row) => ({
        ...row,
        countLabel: row.count.toLocaleString(),
        selected: selectedValues.value.includes(row.value),
        style: { "--label-color": labelColor(itemDimension.value, row.value) },
      })) ?? [],
);
/** 切换到具体维度直接展开，减少选择维度后的额外点击。 */
function handleDimension(value: Dimension | "all") {
  expanded.value = value !== "all";
  emit("dimension", value);
}
/** 展开状态与筛选独立，收起不会丢失所选枚举。 */
function toggleExpanded() {
  expanded.value = !expanded.value;
}
/** 全部没有枚举，不向共享筛选状态提交非业务维度。 */
function handleToggle(value: string) {
  if (props.dimension !== "all") emit("toggle", props.dimension, value);
}
/** 页面统一恢复全部维度与相机视角，组件同步收起枚举。 */
function handleReset() {
  expanded.value = false;
  emit("resetView");
}
</script>

<template>
  <section
    class="salt-label-legend"
    :aria-label="text.legendFilter"
    @pointerdown.stop
    @wheel.stop
    @click.stop
  >
    <header class="sll-header">
      <a-select
        class="sll-select"
        :value="dimension"
        :options="displayOptions"
        :aria-label="text.labelDimension"
        :bordered="false"
        :dropdown-match-select-width="140"
        placement="bottomRight"
        :dropdown-align="menuAlign"
        :show-arrow="!canExpand"
        :get-popup-container="popupContainer"
        popup-class-name="salt-setting-dropdown"
        @change="handleDimension"
      />
      <button
        v-if="canExpand"
        class="sll-expand"
        :class="{ 'sll-expand--open': showValues }"
        :aria-label="expandLabel"
        :aria-expanded="showValues"
        aria-controls="salt-legend-values"
        @click="toggleExpanded"
      >
        <DownOutlined />
      </button>
    </header>
    <a-tooltip :title="text.reset" placement="top" color="#000">
      <button
        class="sll-expand sll-reset"
        :aria-label="text.reset"
        @click="handleReset"
      >
        <ReloadOutlined />
      </button>
    </a-tooltip>

    <div v-if="showValues" id="salt-legend-values" class="sll-content">
      <div class="sll-values">
        <button
          v-for="row in rows"
          :key="row.value"
          class="sll-row"
          :style="row.style"
          :class="{ 'sll-row--selected': row.selected }"
          :aria-pressed="row.selected"
          @click="handleToggle(row.value)"
        >
          <span>{{ row.value }}</span
          ><span class="sll-count">{{ row.countLabel }}</span>
        </button>
      </div>
      <div v-if="activeDimensions > 1" class="sll-summary">
        {{ text.filteredDimensions }} · {{ activeDimensions }}
      </div>
    </div>
  </section>
</template>

<style scoped>
/* 单一入口承载维度和枚举，轻薄底色融入画布而不增加边框。 */
.salt-label-legend {
  position: absolute;
  top: 132px;
  right: 80px;
  width: 140px;
  max-height: calc(100% - 300px);
  z-index: 4;
  display: flex;
  flex-direction: column;
  background: var(--salt-glass);
  backdrop-filter: blur(12px);
  border-radius: 6px;
  color: var(--salt-text);
  font-size: 0.12rem;
  pointer-events: auto;
}
.sll-header {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 6px;
  flex-shrink: 0;
}
.sll-select {
  flex: 1;
  min-width: 0;
  font-size: 0.12rem;
}
.sll-select :deep(.ant-select-selector) {
  padding-left: 6px;
  background: transparent;
  box-shadow: none !important;
}
.sll-select :deep(.ant-select-selection-item) {
  font-weight: 500;
}
.sll-expand {
  width: 24px;
  height: 28px;
  flex-shrink: 0;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: var(--salt-muted);
  cursor: pointer;
}
/* 重置放在卡片左侧，组合右缘继续与底部工具栏对齐。 */
.sll-reset {
  position: absolute;
  left: -36px;
  top: 8px;
}
.sll-expand:hover {
  background: var(--salt-control);
  color: var(--salt-text);
}
.sll-expand--open .anticon {
  transform: rotate(180deg);
}
/* 内部滚动使低高度视口仍能使用顶部维度选择器。 */
.sll-content {
  min-height: 0;
  overflow-y: auto;
  padding: 0 6px 6px;
}
.sll-values {
  display: grid;
  gap: 3px;
}
.sll-row {
  display: grid;
  grid-template-columns: 1fr auto;
  align-items: center;
  gap: 6px;
  min-height: 32px;
  width: 100%;
  padding: 6px;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: var(--label-color);
  text-align: left;
  cursor: pointer;
  font: inherit;
}
.sll-row:hover {
  background: var(--salt-control);
  color: var(--salt-text);
}
.sll-row--selected,
.sll-row--selected:hover {
  background: var(--label-color);
  color: #091421;
}
.sll-count {
  font-variant-numeric: tabular-nums;
}
.sll-summary {
  padding: 10px 6px 4px;
  color: var(--salt-secondary);
  font-size: 0.11rem;
}
@media (max-width: 1200px) {
  .salt-label-legend {
    top: 232px;
    max-height: calc(100% - 400px);
  }
}
</style>
