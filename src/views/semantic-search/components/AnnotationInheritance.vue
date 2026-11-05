<script setup lang="ts">
import { computed, onMounted, shallowRef } from "vue";
import {
  annotationSources,
  liveSearchEnabled,
  type InheritanceInput,
} from "@/api/semantic-search";
import { getSearchTemplates } from "@/api/semantic-search";
import { useSearchText } from "../useText";
const props = defineProps<{ ids: string[]; modelValue: InheritanceInput }>();
const emit = defineEmits<{ "update:modelValue": [value: InheritanceInput] }>();
const { tr } = useSearchText();
const templates = shallowRef<{ value: string; label: string }[]>([]);
const projects = liveSearchEnabled
  ? []
  : [
      ...new Map(
        annotationSources.map((a) => [
          a.projectId,
          { value: a.projectId, label: a.projectName },
        ]),
      ).values(),
    ];
const rows = computed(() =>
  props.ids.map((id) => {
    const options = annotationSources.filter(
      (a) =>
        a.sampleId === id &&
        a.templateId === props.modelValue.templateId &&
        props.modelValue.projectIds.includes(a.projectId) &&
        a.status === "passed" &&
        a.compatible,
    );
    return {
      id,
      options: options.map((a) => ({ value: a.id, label: a.projectName })),
      multiple: options.length > 1,
    };
  }),
);
const summary = computed(() => ({
  ready: rows.value.filter((r) => r.options.length).length,
  empty: rows.value.filter((r) => !r.options.length).length,
  conflicts: rows.value.filter(
    (r) => r.multiple && !props.modelValue.choices[r.id],
  ).length,
}));
/** 切换模版/项目清除旧选择，避免使用已经不兼容的审核结果。 */
function patch(patch: Partial<InheritanceInput>) {
  emit("update:modelValue", {
    ...props.modelValue,
    ...patch,
    choices: patch.choices ?? {},
  });
}
/** Ant选择值统一转换；控件不负责修改共享业务集合。 */
function handleTemplate(value: unknown) {
  if (typeof value === "string") patch({ templateId: value });
}
/** 来源项目选项仅从当前已有审核演示结果读取。 */
function handleProjects(value: unknown) {
  if (Array.isArray(value)) patch({ projectIds: value.map(String) });
}
/** 单图冲突显式选择；没有合格结果仍保留图片。 */
function choose(id: string, value: unknown) {
  if (typeof value === "string")
    patch({ choices: { ...props.modelValue.choices, [id]: value } });
}
/** 模版名称读取平台同一份Mock，不在新页面建立另一套模版名称。 */
onMounted(async () => {
  templates.value = await getSearchTemplates();
});
</script>
<template>
  <div class="annotation-inheritance">
    <div class="ai-switch items-center flex-between gap-16">
      <span class="font-bold">{{ tr("inherit") }}</span
      ><a-switch
        :checked="modelValue.enabled"
        @change="patch({ enabled: !modelValue.enabled })"
      />
    </div>
    <template v-if="modelValue.enabled">
      <a-form-item :label="tr('template')" required class="m-t-16"
        ><a-select
          :value="modelValue.templateId || undefined"
          :options="templates"
          :placeholder="tr('selectTemplate')"
          @change="handleTemplate"
      /></a-form-item>
      <a-form-item :label="tr('projects')"
        ><a-select
          :value="modelValue.projectIds"
          mode="multiple"
          :options="projects"
          :placeholder="tr('selectProjects')"
          @change="handleProjects"
      /></a-form-item>
      <strong>{{ tr("inheritSummary", summary) }}</strong>
      <div
        v-for="row in rows"
        :key="row.id"
        class="ai-row items-center gap-12 pd-y-8"
      >
        <span class="ai-id font-sm">{{ row.id }}</span
        ><a-select
          v-if="row.multiple"
          class="flex-1"
          :value="modelValue.choices[row.id]"
          :options="row.options"
          :placeholder="tr('chooseAnnotation')"
          @change="choose(row.id, $event)"
        /><a-tag v-else-if="row.options.length" color="success">{{
          row.options[0]?.label
        }}</a-tag
        ><span v-else class="ai-muted font-xs">{{ tr("noCompatible") }}</span>
      </div>
    </template>
  </div>
</template>
<style scoped>
.ai-switch {
  width: min(400px, 100%);
}
.ai-id {
  width: 76px;
  flex-shrink: 0;
}
.ai-muted {
  color: var(--dm-text-3);
}
.annotation-inheritance :deep(.ant-select) {
  width: 100%;
}
</style>
