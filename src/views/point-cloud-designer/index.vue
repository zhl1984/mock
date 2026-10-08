<script setup lang="ts">
const pointCloudDesignerSrc = "/point-cloud-designer/index.html";
</script>

<template>
  <iframe
    class="point-cloud-designer"
    :src="pointCloudDesignerSrc"
    :title="$t('navigation.menus.pointCloudDesigner')"
  />
</template>

<style scoped>
.point-cloud-designer {
  display: block;
  width: 100vw;
  height: 100vh;
  border: 0;
}
</style>
