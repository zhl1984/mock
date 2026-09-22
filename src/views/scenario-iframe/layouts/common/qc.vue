<template>
  <section class="health-qc-panel">
    <ScenarioQcForm />
  </section>
</template>

<script setup lang="ts">
import { SCENARIO_TEMPLATE_COMPONENTS } from "../../templates";

const ScenarioQcForm = SCENARIO_TEMPLATE_COMPONENTS.qc;
</script>

<style scoped lang="less">
.health-qc-panel {
  width: 100%;
  height: 100%;
}
</style>
