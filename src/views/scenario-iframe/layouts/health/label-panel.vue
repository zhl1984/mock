<template>
  <div class="health-label-panel">
    <ScenarioLabelForm>
      <ScenarioObjectForm />
    </ScenarioLabelForm>
    <ScenarioPropertyForm class="flex-1" />
  </div>
</template>

<script setup lang="ts">
import { SCENARIO_TEMPLATE_COMPONENTS } from "../../templates";

const ScenarioLabelForm = SCENARIO_TEMPLATE_COMPONENTS.label;
const ScenarioObjectForm = SCENARIO_TEMPLATE_COMPONENTS.object;
const ScenarioPropertyForm = SCENARIO_TEMPLATE_COMPONENTS.property;
</script>

<style scoped lang="less">
.health-label-panel {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
}
</style>
