<script setup lang="ts">
import { computed, onMounted, shallowRef, watch } from "vue";
import { message } from "ant-design-vue";
import {
  getInheritanceAvailability,
  getSearchTemplates,
  resolveSearchImageUrl,
  type InheritanceInput,
} from "@/api/semantic-search";
import {
  eligibleAnnotations,
  normalizeInheritance,
  summarizeInheritance,
} from "@/api/semantic-search/inheritance";
import { useSemanticSearchStore } from "@/stores/semantic-search";
import { useSearchText } from "../useText";
const props = defineProps<{
  ids: string[];
  modelValue: InheritanceInput;
  disabled?: boolean;
}>();
const emit = defineEmits<{
  "update:modelValue": [value: InheritanceInput];
  "ready-change": [value: boolean];
}>();
const { tr } = useSearchText();
const store = useSemanticSearchStore();
const availability = getInheritanceAvailability();
const templates = shallowRef<{ value: string; label: string }[]>([]);
// 无真实来源能力时保持不可用，不拿设计标注替代生产结果。
const sources = computed(() =>
  eligibleAnnotations(props.ids, availability.sources),
);
const selection = computed(() =>
  normalizeInheritance(props.ids, sources.value, props.modelValue),
);
const templateOptions = computed(() =>
  [...new Set(sources.value.map((source) => source.templateId))].map((id) => ({
    value: id,
    label: templates.value.find((item) => item.value === id)?.label ?? id,
  })),
);
const templateLabel = computed(
  () =>
    templateOptions.value.find(
      (option) => option.value === selection.value.templateId,
    )?.label,
);
const summary = computed(() =>
  summarizeInheritance(props.ids, sources.value, selection.value),
);
const sourceNames = computed(() =>
  [
    ...new Set(
      sources.value
        .filter((source) => source.templateId === selection.value.templateId)
        .map((source) => source.projectName),
    ),
  ].join("、"),
);
// 缺失结果只汇总数量，逐图选择仅在同图存在多份合格结果时出现。
const conflictRows = computed(() =>
  summary.value.rows
    .filter((row) => row.options.length > 1)
    .map((row, index) => {
      const image = store.images.find((item) => item.id === row.id);
      return {
        ...row,
        name: image?.name || tr("inheritImage", { index: index + 1 }),
        url: image ? resolveSearchImageUrl(image.url) : "",
        choices: row.options.map((source) => ({
          value: source.id,
          label: source.projectName,
        })),
      };
    }),
);
const ready = computed(
  () =>
    !selection.value.enabled ||
    (!!selection.value.templateId && summary.value.conflicts === 0),
);
const emptyMessage = computed(() =>
  tr(availability.available ? "inheritNone" : "inheritUnavailable"),
);
/** 自动关联只在有效来源变化后同步，避免watch在父子之间反复重写相同值。 */
watch(
  selection,
  (value) => {
    if (JSON.stringify(value) !== JSON.stringify(props.modelValue))
      emit("update:modelValue", value);
  },
  { immediate: true },
);
/** 生成与导出共用完成状态，冲突未决时不能静默丢弃标注。 */
watch(ready, (value) => emit("ready-change", value), { immediate: true });
/** 修改输入仅更新父级草稿，实际保存继续由生成或导出API完成。 */
function patch(value: Partial<InheritanceInput>): void {
  emit(
    "update:modelValue",
    normalizeInheritance(props.ids, sources.value, {
      ...selection.value,
      ...value,
    }),
  );
}
/** 模版切换废弃旧答案，再由当前结果决定可选来源。 */
function handleTemplate(value: unknown): void {
  if (typeof value === "string") patch({ templateId: value, choices: {} });
}
/** 逐图冲突显式选择，其他图片的有效选择保持。 */
function handleChoice(id: string, value: unknown): void {
  if (typeof value === "string")
    patch({ choices: { ...selection.value.choices, [id]: value } });
}
/** 只有存在可用来源时才读取模版名称；失败仍保留稳定ID并反馈。 */
onMounted(async () => {
  if (!sources.value.length) return;
  try {
    templates.value = await getSearchTemplates();
  } catch {
    message.error(tr("loadFailed"));
  }
});
</script>
<template>
  <div class="annotation-inheritance">
    <div class="ai-switch items-center flex-between gap-16">
      <span class="font-bold">{{ tr("inherit") }}</span>
      <a-switch
        :checked="selection.enabled"
        :disabled="disabled || !sources.length"
        :aria-label="tr('inherit')"
        @change="patch({ enabled: !selection.enabled })"
      />
    </div>
    <p v-if="!sources.length" class="ai-muted font-xs m-t-8 m-b-0">
      {{ emptyMessage }}
    </p>
    <template v-else-if="selection.enabled">
      <a-form-item
        v-if="templateOptions.length > 1"
        :label="tr('template')"
        required
        class="m-t-16"
      >
        <a-select
          :value="selection.templateId || undefined"
          :options="templateOptions"
          :disabled="disabled"
          :placeholder="tr('selectTemplate')"
          @change="handleTemplate"
        />
      </a-form-item>
      <div v-else class="m-t-16">
        <span>{{ tr("inheritTemplateDetected") }}：</span
        ><a-tag>{{ templateLabel }}</a-tag>
      </div>
      <template v-if="selection.templateId">
        <p class="ai-muted font-sm m-y-8">
          {{ tr("inheritSourceDetected") }}：{{ sourceNames }}
        </p>
        <p class="font-bold m-t-16 m-b-0">
          {{ tr("inheritSummary", summary) }}
        </p>
        <div
          v-for="row in conflictRows"
          :key="row.id"
          class="ai-row items-center gap-12 m-t-16"
        >
          <a-image
            v-if="row.url"
            :width="56"
            :src="row.url"
            :alt="row.name"
            :preview="false"
          />
          <div class="ai-result flex-1">
            <a-tooltip :title="row.id"
              ><div class="ai-name font-sm m-b-8">
                {{ row.name }}
              </div></a-tooltip
            >
            <a-select
              :value="selection.choices[row.id]"
              :options="row.choices"
              :disabled="disabled"
              :placeholder="tr('chooseAnnotation')"
              @change="handleChoice(row.id, $event)"
            />
          </div>
        </div>
      </template>
    </template>
  </div>
</template>
<style scoped>
.annotation-inheritance {
  width: 400px;
  max-width: 100%;
}
.ai-switch {
  width: 100%;
}
.ai-muted {
  color: var(--dm-text-3);
}
.ai-result {
  min-width: 0;
}
.ai-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.annotation-inheritance :deep(.ant-select) {
  width: 100%;
}
</style>
