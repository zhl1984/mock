<script setup lang="ts">
import { computed } from "vue";
import type { SceneModel } from "@/api/scenario-workbench/types";
import { productionSolutions } from "@/api/scenario-workbench/mock";
import { useText } from "../useText";
const props = defineProps<{
  drawer: string;
  details: { label: string; value: string }[];
  models: SceneModel[];
  datasets?: { value: string; label: string }[];
}>();
const emit = defineEmits<{
  close: [];
  template: [key: string];
  deploy: [key: string];
}>();
const { tr } = useText();
// 只读抽屉共享一套资源属性展示；运行、部署与模板使用由父页编排 API。
const drawerTitle = computed(() =>
  props.drawer
    ? tr(
        props.drawer === "details"
          ? "recordDetails"
          : props.drawer === "templates"
            ? "templateTitle"
            : props.drawer,
      )
    : undefined,
);
</script>
<template>
  <a-drawer
    class="workbench-resource-drawer"
    :open="!!drawer"
    :width="drawer === 'templates' ? 650 : 520"
    :title="drawerTitle"
    @close="emit('close')"
  >
    <template v-if="drawer === 'details'"
      ><a-descriptions :column="1" bordered
        ><a-descriptions-item
          v-for="item in details"
          :key="item.label"
          :label="tr(item.label)"
          >{{ item.value }}</a-descriptions-item
        ></a-descriptions
      ></template
    >
    <template v-else-if="drawer === 'templates'"
      ><p>{{ tr("templateIntro") }}</p>
      <a-card
        v-for="solution in productionSolutions"
        :key="solution.key"
        class="wrd-card"
        ><a-tag color="blue">{{ tr(solution.status) }}</a-tag>
        <h3>{{ solution.name }}</h3>
        <p>{{ solution.description }}</p>
        <p>{{ solution.nodes.join(" → ") }}</p>
        <a-button type="primary" @click="emit('template', solution.key)">{{
          tr("useTemplate")
        }}</a-button></a-card
      ></template
    >
    <template v-else-if="drawer === 'deployments'"
      ><p>{{ tr("localHint") }}</p>
      <a-card v-for="model in models" :key="model.key" class="wrd-card"
        ><strong>{{ model.name }}</strong>
        <p>{{ model.version }} · {{ model.deployment }}</p>
        <a-button @click="emit('deploy', model.key)">{{
          tr("deploy")
        }}</a-button></a-card
      ></template
    >
    <a-list v-if="drawer === 'datasets'" :data-source="datasets"
      ><template #renderItem="{ item }"
        ><a-list-item>{{ item.label }}</a-list-item></template
      ></a-list
    >
  </a-drawer>
</template>
<style scoped>
.wrd-card {
  margin-bottom: 24px;
}
</style>
