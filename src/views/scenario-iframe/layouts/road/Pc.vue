<template>
  <section class="road-2d-panel">
    <ScenarioLabelForm />
    <ScenarioObjectForm />
    <ScenarioPropertyForm />
  </section>
</template>

<script setup lang="ts">
import { SCENARIO_TEMPLATE_COMPONENTS } from "../../templates";

const ScenarioLabelForm = SCENARIO_TEMPLATE_COMPONENTS.label;
const ScenarioObjectForm = SCENARIO_TEMPLATE_COMPONENTS.object;
const ScenarioPropertyForm = SCENARIO_TEMPLATE_COMPONENTS.property;
</script>

<style scoped lang="less">
.road-2d-panel {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
}
</style>
