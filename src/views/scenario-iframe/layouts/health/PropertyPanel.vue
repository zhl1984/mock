<script setup lang="ts">
import { useAttrs } from "vue";

import CommonPropertyPanel from "../common/PropertyPanel.vue";

defineOptions({ name: "HealthPropertyPanel", inheritAttrs: false });

const attrs = useAttrs();
</script>

<template>
  <CommonPropertyPanel v-bind="attrs" />
</template>
