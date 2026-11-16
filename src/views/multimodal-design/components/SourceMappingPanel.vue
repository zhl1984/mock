<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import type {
  DesignConfig,
  MappingEntry,
  SourceResult,
} from "@/api/multimodal-design/types";

const props = defineProps<{
  modelValue: DesignConfig;
  sources: SourceResult[];
}>();
const emit = defineEmits<{ "update:modelValue": [config: DesignConfig] }>();
const { t } = useI18n();
type SourceKey = "inheritSourceId" | "referenceSourceId";

/**
 * 可选来源严格限制为父级提供的 published 固定版本。
 * 来源名称同时展示项目及版本，避免同名结果被误认为同一规范。
 */
const sourceOptions = computed(() =>
  props.sources
    .filter((source) => source.status === "published")
    .map((source) => ({
      value: source.id,
      label: t("multimodal.config.sourceOption", {
        name: source.name,
        project: source.project,
        version: source.version,
      }),
    })),
);
/**
 * 初始继承和模型参考分别回显选择、规范类型及模拟对齐结果。
 * 来源失效仍保留用户选择，让用户明确取消或替换，不静默降级。
 */
const selections = computed(() =>
  (["inheritSourceId", "referenceSourceId"] as const).map((key) => {
    const id = props.modelValue[key];
    const source = props.sources.find((item) => item.id === id);
    const available = source?.status === "published";
    return {
      key,
      id,
      label: t(
        key === "inheritSourceId"
          ? "multimodal.config.inheritSource"
          : "multimodal.config.referenceSource",
      ),
      hint: t(
        key === "inheritSourceId"
          ? "multimodal.config.inheritedHint"
          : "multimodal.config.referenceHint",
      ),
      selected: Boolean(id),
      name: source
        ? t("multimodal.config.sourceOption", {
            name: source.name,
            project: source.project,
            version: source.version,
          })
        : id,
      kind: t(
        source?.kind === "traditional"
          ? "multimodal.config.traditional"
          : "multimodal.config.multimodal",
      ),
      fields: t("multimodal.config.sourceFields", {
        fields: source?.fields.join("、") || "—",
      }),
      status:
        available && source.aligned ? ("success" as const) : ("error" as const),
      message: t(
        !available
          ? "multimodal.config.sourceUnavailable"
          : source.aligned
            ? "multimodal.config.sourceAligned"
            : "multimodal.config.sourceUnaligned",
      ),
    };
  }),
);
/** 有来源时展示映射；清空来源不等于把失败来源自动改作其他用途。 */
const hasSource = computed(() =>
  Boolean(
    props.modelValue.inheritSourceId || props.modelValue.referenceSourceId,
  ),
);
/**
 * 从当前选中且已发布的来源提取表单候选，并消除重复选项。
 * 不合并来源结果或执行转换，映射能否使用以父级校验为准。
 */
const sourceFields = computed(() => {
  const ids = [
    props.modelValue.inheritSourceId,
    props.modelValue.referenceSourceId,
  ];
  const fields = props.sources
    .filter(
      (source) => ids.includes(source.id) && source.status === "published",
    )
    .flatMap((source) => source.fields);
  return [...new Set(fields)].map((value) => ({ value, label: value }));
});
/**
 * 目标候选来自当前输出规范的字段和类别，不虚构目标标识。
 * 用户可显式填写属性路径，是否可转换由父级统一判断。
 */
const targetFields = computed(() =>
  [
    ...new Set([
      ...props.modelValue.fields.map((field) => field.name),
      ...props.modelValue.categories.map((category) => category.name),
    ]),
  ]
    .filter(Boolean)
    .map((value) => ({ value })),
);

/**
 * 来源改变时清除旧映射，避免跨来源或版本沿用错误对应。
 * @param value 清空选择时为空，按共享契约保存为空字符串。
 */
function handleSourceChange(key: SourceKey, value: unknown): void {
  // 单选只接受字符串或清空值，数组与数字不属于来源标识契约。
  if (typeof value !== "string" && value !== undefined && value !== null)
    return;
  emit("update:modelValue", {
    ...props.modelValue,
    [key]: value ?? "",
    mappings: [],
  });
}
/** 新映射保持空值，实际对应关系必须由用户确认而非自动猜测。 */
function handleAddMapping(): void {
  emit("update:modelValue", {
    ...props.modelValue,
    mappings: [...props.modelValue.mappings, { source: "", target: "" }],
  });
}
/**
 * 按行序号替换一个映射属性，每次发出新的配置及映射数组。
 * 同名来源字段可有不同对应，不能以字段名直接修改其他行。
 */
function handleMappingChange(
  index: number,
  key: keyof MappingEntry,
  value: unknown,
): void {
  // Select 与 AutoComplete 事件均可能携带数组或数字，只接受字段标识字符串。
  if (typeof value !== "string") return;
  emit("update:modelValue", {
    ...props.modelValue,
    mappings: props.modelValue.mappings.map((mapping, row) =>
      row === index ? { ...mapping, [key]: value } : mapping,
    ),
  });
}
/** 仅删除指定映射行，不隐式移除其他无法转换的内容。 */
function handleRemoveMapping(index: number): void {
  emit("update:modelValue", {
    ...props.modelValue,
    mappings: props.modelValue.mappings.filter(
      (_mapping, row) => row !== index,
    ),
  });
}
</script>

<template>
  <div class="source-mapping-panel">
    <!-- 两个用途分别固定来源版本，待审核版本不提供选择。 -->
    <p v-if="!sourceOptions.length" class="smp-hint font-sm m-b-16">
      {{ t("multimodal.config.noPublished") }}
    </p>
    <div v-for="selection in selections" :key="selection.key" class="m-b-24">
      <a-form-item :label="selection.label" :extra="selection.hint">
        <a-select
          :value="selection.id || undefined"
          :options="sourceOptions"
          allow-clear
          :placeholder="t('multimodal.config.noSource')"
          @update:value="handleSourceChange(selection.key, $event)"
        />
      </a-form-item>
      <!-- 精确对齐是独立校验，字段对应成功不能覆盖对齐错误。 -->
      <div v-if="selection.selected" class="smp-source pd-16">
        <div class="font-bold font-sm m-b-8">{{ selection.name }}</div>
        <p class="smp-hint font-sm m-b-8">{{ selection.kind }}</p>
        <p class="smp-hint font-sm m-b-12">{{ selection.fields }}</p>
        <a-alert
          :type="selection.status"
          :message="selection.message"
          show-icon
        />
      </div>
    </div>
    <!-- 来源与目标均可见，转换算法及失败处理集中在父级。 -->
    <div v-if="hasSource">
      <div class="flex-between gap-12 m-b-8">
        <h4 class="font-base m-0">{{ t("multimodal.config.mappingTitle") }}</h4>
        <a-button size="small" @click="handleAddMapping">{{
          t("multimodal.config.addMapping")
        }}</a-button>
      </div>
      <p class="smp-hint font-sm m-b-16">
        {{ t("multimodal.config.mappingHint") }}
      </p>
      <p v-if="!modelValue.mappings.length" class="smp-hint font-sm">
        {{ t("multimodal.config.noMappings") }}
      </p>
      <!-- 序号用于辅助读屏，来源字段只来自选中版本。 -->
      <div
        v-for="(mapping, index) in modelValue.mappings"
        :key="index"
        class="smp-source pd-16 m-b-12"
      >
        <div class="flex-between gap-12 m-b-12">
          <span class="font-sm font-bold">{{
            t("multimodal.config.mappingRow", { index: index + 1 })
          }}</span>
          <a-button
            type="text"
            danger
            size="small"
            @click="handleRemoveMapping(index)"
            >{{
              t("multimodal.config.removeMapping", { index: index + 1 })
            }}</a-button
          >
        </div>
        <div class="smp-mapping-grid">
          <a-form-item :label="t('multimodal.config.mappingSource')" required>
            <a-select
              :value="mapping.source"
              :options="sourceFields"
              show-search
              :placeholder="t('multimodal.config.mappingSource')"
              @update:value="handleMappingChange(index, 'source', $event)"
            />
          </a-form-item>
          <a-form-item :label="t('multimodal.config.mappingTarget')" required>
            <a-select
              show-search
              :value="mapping.target"
              :options="targetFields"
              :placeholder="t('multimodal.config.mappingTargetPlaceholder')"
              @update:value="handleMappingChange(index, 'target', $event)"
            />
          </a-form-item>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped lang="less">
/* 来源名称及字段可能来自不同项目，允许换行而不裁掉版本信息。 */
.source-mapping-panel {
  min-width: 0;
}
.smp-source {
  border: 1px solid var(--dm-border-2);
  border-radius: 8px;
  overflow-wrap: anywhere;
}
.smp-hint {
  color: var(--dm-text-3);
  line-height: 1.7;
}
/* 映射以两列表单呈现，窄屏按来源、目标顺序纵向排列。 */
.smp-mapping-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}
@media (max-width: 640px) {
  .smp-mapping-grid {
    grid-template-columns: minmax(0, 1fr);
    gap: 0;
  }
}
</style>
