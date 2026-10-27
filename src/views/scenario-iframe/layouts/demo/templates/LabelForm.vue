<template>
  <a-collapse
    v-model:active-key="activeKeys"
    class="scenario-label-form"
    accordion
    @change="handleCollapseChange"
  >
    <a-collapse-panel v-for="item in items" :key="item.id" :header="item.label">
      <slot :label="item" />
    </a-collapse-panel>
  </a-collapse>
</template>

<script setup lang="ts">
import { ref, watch } from "vue";

import type { ScenarioLabelPanelLabel } from "../../../type";

const props = withDefaults(
  defineProps<{
    items?: ScenarioLabelPanelLabel[];
    active?: number | null;
  }>(),
  { items: () => [], active: null },
);

const emit = defineEmits<{
  (event: "active-change", value: number): void;
}>();

const activeKeys = ref<string | string[]>("");

/** 根据父级激活标签同步手风琴展开项。 */
function syncActiveKey(active: number | null | undefined) {
  activeKeys.value =
    active === null || active === undefined ? "" : String(active);
}

/** 将手风琴当前展开的标签通知父级，空值表示折叠全部。 */
function handleCollapseChange(value: string | number | Array<string | number>) {
  const key = Array.isArray(value) ? value[0] : value;
  if (!key) return;
  const activeId = Number(key);
  if (Number.isInteger(activeId)) emit("active-change", activeId);
}

watch(() => props.active, syncActiveKey, { immediate: true });
</script>

<style lang="less" scoped>
.scenario-label-form {
  width: 100%;
  height: 100%;
  :deep(.ant-collapse-content .ant-collapse-content-box) {
    padding: 0;
  }
}
</style>
