<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import type { WorkflowNode } from "@/api/ops-workflows";
import { readDirectories, readRoutes, scanDirectory } from "./directory-source";

const props = defineProps<{ node: WorkflowNode }>();
const emit = defineEmits<{ update: [params: WorkflowNode["params"]] }>();
const { t } = useI18n();
const rows = computed(() => readDirectories(props.node.params.directories));
const selected = computed(() => new Set(readRoutes(props.node.params.routes)));

/** Preserve routes for the same root so reconnecting the local folder is safe. */
function choose(event: Event) {
  const target = event.target as HTMLInputElement;
  if (!target.files?.length) return;
  const { root, rows } = scanDirectory(target.files);
  if (!root) return;
  const routes =
    root === props.node.params.root
      ? rows.flatMap(({ path }) => (selected.value.has(path) ? [path] : []))
      : [];
  emit("update", {
    root,
    directories: JSON.stringify(rows),
    routes: JSON.stringify(routes),
  });
  target.value = "";
}

/** A route is keyed by full relative path, even for nested directories. */
function toggle(path: string, event: Event) {
  const checked = (event.target as HTMLInputElement).checked;
  const routes = new Set(selected.value);
  if (checked) routes.add(path);
  else routes.delete(path);
  emit("update", { ...props.node.params, routes: JSON.stringify([...routes]) });
}
</script>

<template>
  <div class="local-directory-fields">
    <label class="ldf-picker">
      <span>{{ t("opsCanvas.directory.choose") }}</span>
      <input type="file" webkitdirectory multiple @change="choose" />
    </label>
    <p v-if="node.params.root" class="ldf-root">{{ node.params.root }}</p>
    <details v-if="rows.length" open>
      <summary>
        {{ t("opsCanvas.directory.routes", { count: rows.length }) }}
      </summary>
      <div class="ldf-list">
        <label v-for="row in rows" :key="row.path">
          <input
            type="checkbox"
            :checked="selected.has(row.path)"
            @change="toggle(row.path, $event)"
          />
          <span
            >{{
              row.path === "." ? t("opsCanvas.directory.rootFiles") : row.path
            }}
            ({{ row.count }})</span
          >
        </label>
      </div>
    </details>
  </div>
</template>

<style scoped>
.local-directory-fields {
  margin: 4px 9px;
  overflow-wrap: anywhere;
}
.ldf-picker,
.ldf-list {
  display: grid;
  gap: 4px;
}
.ldf-picker input {
  max-width: 100%;
}
.ldf-root {
  margin: 5px 0;
}
.ldf-list label {
  display: flex;
  gap: 4px;
  align-items: baseline;
}
.ldf-list {
  max-height: 185px;
  overflow: auto;
}
.local-directory-fields summary {
  cursor: pointer;
}
</style>
