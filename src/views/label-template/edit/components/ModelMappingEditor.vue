<script setup lang="ts">
import { computed, ref } from "vue";
import { Empty, Select } from "ant-design-vue";
import type { SelectValue } from "ant-design-vue/es/select";
import { useI18n } from "vue-i18n";
import type {
  TemplateLabel,
  TemplateProperty,
  TemplateMapping,
  TemplateModelLabel,
} from "@/types/label-template";

// 关系归父页统一草稿管理，本组件只发送新集合，不修改 props。
// 模型候选来源和失败重试由父页负责，保持与 API 协议隔离。
const props = defineProps<{
  labels: TemplateLabel[];
  mappings: TemplateMapping[];
  candidates: TemplateModelLabel[];
  disabled?: boolean;
}>();
const emit = defineEmits<{
  "update:mappings": [value: TemplateMapping[]];
  "update:labels": [value: TemplateLabel[]];
}>();
const { t } = useI18n();
const m = (key: string) => t("labelTemplate.editor.matching." + key);
const labelId = ref<string>();
const propertyId = ref<string>();
const label = computed(
  () =>
    props.labels.find((item) => item.id === labelId.value) ?? props.labels[0],
);
const property = computed(
  () =>
    label.value?.properties.find((item) => item.id === propertyId.value) ??
    label.value?.properties[0],
);
const candidate = computed(() =>
  props.candidates.find(
    (item) =>
      item.id ===
      props.mappings.find((mapping) => mapping.labelId === label.value?.id)
        ?.modelLabelId,
  ),
);
const enumTarget = computed(() =>
  property.value?.type === "enum"
    ? candidate.value?.attributes?.find(
        (item) =>
          item.attributeName === property.value?.modelAttribute &&
          item.valueType === "ENUM",
      )
    : undefined,
);
function isReusableMappingValue(value: string) {
  return value === "未知" || value.trim().toLowerCase() === "unknown";
}
/** 浏览另一个标签时重新定位其第一个属性。 */
function selectLabel(id: string) {
  if (label.value?.id !== id) propertyId.value = undefined;
  labelId.value = id;
}
/** 缺失的历史选项保留回显，同时允许改选。 */
function attributeOptions(p: TemplateProperty) {
  const selectedByOtherProperty = new Set(
    (label.value?.properties ?? [])
      .filter(
        (item) =>
          item.id !== p.id &&
          typeof item.modelAttribute === "string" &&
          !isReusableMappingValue(item.modelAttribute),
      )
      .map((item) => item.modelAttribute as string),
  );
  const options: {
    value: string | number;
    label: string;
    disabled?: boolean;
  }[] = (candidate.value?.attributes ?? [])
    .filter((a) => a.valueType === p.type.toUpperCase())
    .map((a) => ({
      label: a.attributeName,
      value: a.attributeName,
      disabled:
        !isReusableMappingValue(a.attributeName) &&
        selectedByOtherProperty.has(a.attributeName),
    }));
  if (
    typeof p.modelAttribute === "string" &&
    !options.some((a) => a.value === p.modelAttribute)
  )
    options.push({
      value: p.modelAttribute,
      label: p.modelAttribute,
      disabled: true,
    });
  return options;
}
function enumOptionsFor(optionId: string) {
  const selectedByOtherOption = new Set(
    (property.value?.options ?? [])
      .filter(
        (item) =>
          item.id !== optionId &&
          typeof item.modelValue === "string" &&
          !isReusableMappingValue(item.modelValue),
      )
      .map((item) => item.modelValue as string),
  );
  return enumTarget.value?.options.map((value) => ({
    label: value,
    value,
    disabled: !isReusableMappingValue(value) && selectedByOtherOption.has(value),
  }));
}
/** 上级改选后移除旧枚举映射，保留选项定义及默认值。 */
function remap(
  p: TemplateProperty,
  modelAttribute?: string | null,
): TemplateProperty {
  return {
    ...p,
    modelAttribute,
    ...(p.options
      ? { options: p.options.map((o) => ({ ...o, modelValue: undefined })) }
      : {}),
  };
}
/** 使用标签和属性 ID 更新父级草稿。 */
function updateProperties(
  id: string,
  change: (p: TemplateProperty) => TemplateProperty,
) {
  emit(
    "update:labels",
    props.labels.map((l) =>
      l.id === id ? { ...l, properties: l.properties.map(change) } : l,
    ),
  );
}
/** 选择模型属性后更新草稿，清空选择则移除映射。 */
function changeAttribute(p: TemplateProperty, value: SelectValue) {
  if (!label.value || props.disabled || !candidate.value) return;
  propertyId.value = p.id;
  const next = typeof value === "string" ? value : undefined;
  if (
    next &&
    !isReusableMappingValue(next) &&
    label.value.properties.some(
      (item) => item.id !== p.id && item.modelAttribute === next,
    )
  )
    return;
  if (next !== p.modelAttribute)
    updateProperties(label.value.id, (item) =>
      item.id === p.id ? remap(item, next) : item,
    );
}
/** 每个模板枚举项独立映射，可只配置部分选项。 */
function changeEnum(id: string, value: SelectValue) {
  if (!label.value || !enumTarget.value || props.disabled) return;
  const next = typeof value === "string" ? value : undefined;
  if (
    next &&
    !isReusableMappingValue(next) &&
    property.value?.options?.some(
      (item) => item.id !== id && item.modelValue === next,
    )
  )
    return;
  updateProperties(label.value.id, (p) =>
    p.id === property.value?.id
      ? {
          ...p,
          options: p.options?.map((o) =>
            o.id === id
              ? {
                  ...o,
                  modelValue: next,
                }
              : o,
          ),
        }
      : p,
  );
}

// 候选占用仅限当前模板；改名、删标签和解除映射后立即重算提示与禁选状态。
// 当前行自己的选择不算占用，确保已保存关系可以正常回显和改选。
// 删除标签后可能先收到 labels 更新，失效标签的关系不继续锁定候选。
const rows = computed(() => {
  const names = new Map(props.labels.map((label) => [label.id, label.name]));
  return props.labels.map((label) => {
    const options = props.candidates.map((candidate) => {
      // 模型名用于区分同名标签，旧候选可能只有标签名。
      const displayName = candidate.modelName
        ? `${candidate.name} (${candidate.modelName})`
        : candidate.name;
      const owner = props.mappings.find(
        (mapping) =>
          mapping.modelLabelId === candidate.id &&
          mapping.labelId !== label.id &&
          names.has(mapping.labelId),
      );
      return {
        value: candidate.id,
        label: owner
          ? t("labelTemplate.editor.matching.occupied", {
              name: displayName,
              label: names.get(owner.labelId),
            })
          : displayName,
        disabled: Boolean(owner),
      };
    });
    const mapping = props.mappings.find((item) => item.labelId === label.id);
    // 已失效候选仅在原行按保存快照回显，不能作为其他行的新候选。
    if (mapping && !options.some((item) => item.value === mapping.modelLabelId))
      options.push({
        value: mapping.modelLabelId,
        label: mapping.modelLabelName || mapping.modelLabelId,
        disabled: true,
      });
    return {
      id: label.id,
      name: label.name,
      value: mapping?.modelLabelId,
      options,
      accessibleName: t("labelTemplate.editor.matching.selectForLabel", {
        name: label.name,
      }),
      // 每行绑定所属标签，模板只负责选择事件透传。
      handleChange: (value: SelectValue) => handleChange(label.id, value),
    };
  });
});

/**
 * 只替换当前行；清除时移除该关系，未选择的标签不会生成空映射。
 * 非字符串是 Select 清空时的空值，不把控件协议写入业务映射。
 * 清空选择即移除该标签映射；保存允许部分匹配，已选关系合法性由后端校验。
 */
function handleChange(labelId: string, value: SelectValue) {
  if (props.disabled) return;
  const selected = typeof value === "string" ? value : undefined;
  // 同时检查候选与占用，避免事件到达时旧下拉仍允许已被其他行占用的项。
  if (
    selected &&
    (!props.candidates.some((candidate) => candidate.id === selected) ||
      props.mappings.some(
        (mapping) =>
          mapping.labelId !== labelId &&
          mapping.modelLabelId === selected &&
          props.labels.some((label) => label.id === mapping.labelId),
      ))
  ) {
    return;
  }
  const mappings = props.mappings.filter(
    (mapping) => mapping.labelId !== labelId,
  );
  // 快照随当前候选同步更新，改选后不能沿用旧模型名称。
  if (selected)
    mappings.push({
      labelId,
      modelLabelId: selected,
      modelLabelName: props.candidates.find(
        (candidate) => candidate.id === selected,
      )!.name,
    });
  emit("update:mappings", mappings);
  selectLabel(labelId);
  if (
    selected !==
    props.mappings.find((item) => item.labelId === labelId)?.modelLabelId
  )
    updateProperties(labelId, (p) => remap(p));
}
</script>
<template>
  <div class="model-mapping-editor gap-16">
    <section class="mme-panel pd-16">
      <h3>{{ m("labels") }}</h3>
      <div class="mme-pair mme-caption font-xs">
        <span>{{ m("currentLabel") }}</span
        ><span>{{ m("modelLabel") }}</span>
      </div>
      <div
        v-for="row in rows"
        :key="row.id"
        class="mme-pair mme-row"
        :class="{ 'mme-active': label?.id === row.id }"
        @click="selectLabel(row.id)"
        @focusin="selectLabel(row.id)"
      >
        <button
          class="mme-label-name"
          type="button"
          @click="selectLabel(row.id)"
        >
          {{ row.name }}
        </button>
        <Select
          show-search
          allow-clear
          option-filter-prop="label"
          :value="row.value"
          :options="row.options"
          :disabled="disabled"
          :aria-label="row.accessibleName"
          :placeholder="m('placeholder')"
          @change="row.handleChange"
        />
      </div>
    </section>
    <section class="mme-panel pd-16">
      <h3>{{ m("attributes") }}</h3>
      <div v-if="label?.properties.length" class="mme-pair mme-caption font-xs">
        <span>{{ m("currentProperty") }}</span
        ><span>{{ m("modelProperty") }}</span>
      </div>
      <Empty v-else :image="Empty.PRESENTED_IMAGE_SIMPLE" />
      <div
        v-for="p in label?.properties"
        :key="p.id"
        class="mme-pair mme-row"
        :class="{ 'mme-active': property?.id === p.id }"
        @click="propertyId = p.id"
        @focusin="propertyId = p.id"
      >
        <button type="button" @click="propertyId = p.id">
          {{ p.name }}（{{
            t("labelTemplate.editor.property.types." + p.type)
          }}）
        </button>
        <Select
          allow-clear
          :aria-label="p.name"
          :placeholder="m('propertyPlaceholder')"
          :disabled="disabled || !candidate"
          :options="attributeOptions(p)"
          :value="p.modelAttribute ?? undefined"
          @change="changeAttribute(p, $event)"
        />
      </div>
    </section>
    <section class="mme-panel pd-16">
      <h3>{{ m("enums") }}</h3>
      <template v-if="enumTarget && property?.options?.length">
        <div class="mme-pair mme-caption font-xs">
          <span>{{ m("currentEnum") }}</span
          ><span>{{ m("modelEnum") }}</span>
        </div>
        <div v-for="o in property.options" :key="o.id" class="mme-pair mme-row">
          <span>{{ o.name }}</span
          ><Select
            allow-clear
            :aria-label="o.name"
            :disabled="disabled"
            :placeholder="m('enumPlaceholder')"
            :value="o.modelValue"
            :options="enumOptionsFor(o.id)"
            @change="changeEnum(o.id, $event)"
          />
        </div>
      </template>
      <Empty
        v-else
        :image="Empty.PRESENTED_IMAGE_SIMPLE"
        :description="m('selectEnum')"
      />
    </section>
  </div>
</template>
<style scoped>
.model-mapping-editor {
  display: grid;
  grid-template-columns: repeat(3, minmax(250px, 1fr));
  overflow-x: auto;
}
.mme-panel {
  border: 1px solid var(--dm-border-2);
  border-radius: 4px;
  min-width: 0;
}
.mme-pair {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 8px;
  align-items: center;
  margin-top: 8px;
  padding: 10px;
  overflow-wrap: anywhere;
}
.mme-row {
  min-height: 56px;
  margin-bottom: 8px;
  border: 1px solid transparent;
  border-radius: 4px;
}
.mme-active {
  border-color: var(--dm-primary);
  background: var(--dm-primary-bg);
}
.mme-caption {
  color: var(--dm-text-3);
  padding-bottom: 2px;
}
.mme-label-name {
  font-weight: 600;
  padding-left: 0;
}
.mme-row button {
  background: transparent;
  border: 0;
  text-align: start;
  color: inherit;
  cursor: pointer;
  overflow-wrap: anywhere;
  padding-left: 0;
  display: flex;
  align-items: center;
}
</style>
