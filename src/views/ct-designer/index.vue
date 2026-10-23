<script setup lang="ts">
import { computed } from "vue";
import { useRoute } from "vue-router";

const route = useRoute();

// Preserve medical deep links while keeping every front-end resource on this origin.
const medicalDesignerSrc = computed(() => {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(route.query)) {
    const values = Array.isArray(value) ? value : [value];
    for (const entry of values) {
      if (entry !== null && entry !== undefined) query.append(key, entry);
    }
  }
  // A selected study opens annotation directly; the menu opens the study list.
  const mode = query.has("StudyInstanceUIDs") ? "chest-ct" : "";
  const suffix = query.size ? `?${query.toString()}` : "";
  return `/ct-designer/${mode}${suffix}`;
});
</script>

<template>
  <iframe
    class="ct-designer"
    :src="medicalDesignerSrc"
    :title="$t('navigation.menus.ctDesigner')"
    allow="fullscreen"
  />
</template>

<style scoped>
.ct-designer {
  display: block;
  width: 100%;
  height: 100vh;
  height: 100dvh;
  border: 0;
}
</style>
