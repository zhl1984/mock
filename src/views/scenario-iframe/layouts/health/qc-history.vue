<template>
  <section class="health-qc-history-panel">
    <ScenarioQcHistory />
  </section>
</template>

<script setup lang="ts">
import { SCENARIO_TEMPLATE_COMPONENTS } from "../../templates";

const ScenarioQcHistory = SCENARIO_TEMPLATE_COMPONENTS["qc-history"];
</script>

<style scoped lang="less">
.health-qc-history-panel {
  width: 100%;
  height: 100%;
}
</style>
