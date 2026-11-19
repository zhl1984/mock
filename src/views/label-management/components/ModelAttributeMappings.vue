<script setup lang="ts">
import { computed, ref } from "vue";
import { Empty } from "ant-design-vue";
import { useI18n } from "vue-i18n";
import type { LabelEditorItem, LabelModelMatch } from "../editor-model";
import {
  getModelAttributes,
  reconcileAttributeMatches,
  type LabelAttributeMatch,
} from "../model-mappings";

const props = defineProps<{
  label: LabelEditorItem;
  match?: LabelModelMatch;
}>();
const emit = defineEmits<{ change: [value: LabelAttributeMatch[]] }>();
const { t } = useI18n();
const mappings = computed(() =>
  reconcileAttributeMatches(
    props.label,
    props.match ?? { labelId: props.label.id, modelLabel: undefined },
  ),
);
const modelAttributes = computed(() =>
  getModelAttributes(props.match?.modelLabel),
);

// 属性选择与映射数据独立；切换行只改变右栏，不产生数据写入。
const selectedAttributeId = ref("");
const selectedRow = computed(
  () =>
    rows.value.find((row) => row.id === selectedAttributeId.value) ??
    rows.value[0],
);
const selectedEnums = computed(() => selectedRow.value?.enums ?? []);
const enumEmptyText = computed(() => {
  const attribute = props.label.attributes.find(
    (item) => item.id === selectedRow.value?.id,
  );
  // 非枚举与未配置模型目标分别提示，不显示无关属性的枚举。
  if (attribute?.type !== "enum")
    return t("labelManagement.editor.modelMatching.selectEnumAttribute");
  if (!selectedRow.value?.modelAttribute)
    return t("labelManagement.editor.modelMatching.mapAttributeFirst");
  return t("labelManagement.editor.modelMatching.noEnums");
});

/** 名称按钮与下拉框所在行共同驱动右栏的当前属性。 */
function selectAttribute(id: string): void {
  selectedAttributeId.value = id;
}

/** 每个属性只提供同类型目标；占用关系限制在当前标签内。 */
const rows = computed(() =>
  props.label.attributes.map((attribute) => {
    const mapping = mappings.value.find(
      (item) => item.attributeId === attribute.id,
    );
    const model = modelAttributes.value.find(
      (item) => item.id === mapping?.modelAttribute,
    );
    const name = attribute.displayName || attribute.exportName || "-";
    return {
      id: attribute.id,
      name,
      type: t(`genericRules.types.${attribute.type.toUpperCase()}`),
      modelAttribute: mapping?.modelAttribute,
      ariaLabel: t("labelManagement.editor.modelMatching.attributeSelect", {
        name,
      }),
      options: modelAttributes.value
        .filter((item) => item.type === attribute.type)
        .map((item) => ({
          value: item.id,
          label: item.name,
          disabled: mappings.value.some(
            (entry) =>
              entry.attributeId !== attribute.id &&
              entry.modelAttribute === item.id,
          ),
        })),
      // 只有已选枚举属性才能进一步配置值，空枚举不生成虚假的行。
      enums:
        attribute.type === "enum" && model
          ? attribute.children.map((option) => {
              const enumName = option.displayName || option.value || "-";
              return {
                id: option.id,
                name: enumName,
                modelValue: mapping?.enumMatches?.find(
                  (item) => item.optionId === option.id,
                )?.modelValue,
                ariaLabel: t(
                  "labelManagement.editor.modelMatching.enumSelect",
                  { name, value: enumName },
                ),
                options: (model.options ?? []).map((item) => ({
                  ...item,
                  disabled:
                    mapping?.enumMatches?.some(
                      (entry) =>
                        entry.optionId !== option.id &&
                        entry.modelValue === item.value,
                    ) ?? false,
                })),
              };
            })
          : [],
    };
  }),
);

/** 切换属性目标时丢弃旧枚举映射；清空只移除本属性，不影响其他行。 */
function handleAttributeChange(attributeId: string, value: unknown): void {
  selectAttribute(attributeId);
  const previous = mappings.value.find(
    (item) => item.attributeId === attributeId,
  );
  if (previous?.modelAttribute === value) return;
  const next = mappings.value.filter(
    (item) => item.attributeId !== attributeId,
  );
  const row = rows.value.find((item) => item.id === attributeId);
  if (
    typeof value === "string" &&
    row?.options.some((item) => item.value === value && !item.disabled)
  ) {
    next.push({ attributeId, modelAttribute: value });
  }
  emit("change", next);
}

/** 以稳定的枚举项ID保存关系，允许逐项清空并拒绝已被其他项占用的目标。 */
function handleEnumChange(
  attributeId: string,
  optionId: string,
  value: unknown,
): void {
  const mapping = mappings.value.find(
    (item) => item.attributeId === attributeId,
  );
  if (!mapping) return;
  const nextEnums = (mapping.enumMatches ?? []).filter(
    (item) => item.optionId !== optionId,
  );
  const option = rows.value
    .find((item) => item.id === attributeId)
    ?.enums.find((item) => item.id === optionId);
  if (
    typeof value === "string" &&
    option?.options.some((item) => item.value === value && !item.disabled)
  ) {
    nextEnums.push({ optionId, modelValue: value });
  }
  emit(
    "change",
    mappings.value.map((item) =>
      item.attributeId === attributeId
        ? { ...item, enumMatches: nextEnums }
        : item,
    ),
  );
}
</script>

<template>
  <div class="model-attribute-mappings" :data-model-attributes="label.id">
    <section class="mam-panel" data-mapping-column="attributes">
      <h3 class="mam-title font-md">
        {{ t("labelManagement.editor.modelMatching.attributesTitle") }}
      </h3>
      <template v-if="rows.length">
        <div class="mam-row mam-columns font-xs" aria-hidden="true">
          <span>{{
            t("labelManagement.editor.modelMatching.currentAttribute")
          }}</span>
          <span>{{
            t("labelManagement.editor.modelMatching.modelAttribute")
          }}</span>
        </div>
        <div
          v-for="row in rows"
          :key="row.id"
          class="mam-attribute"
          :class="{ 'mam-attribute--selected': selectedRow?.id === row.id }"
          :data-model-attribute-row="row.id"
          @click="selectAttribute(row.id)"
          @focusin="selectAttribute(row.id)"
        >
          <div class="mam-row">
            <button
              type="button"
              class="mam-name mam-select-name font-base"
              :aria-pressed="selectedRow?.id === row.id"
              @click="selectAttribute(row.id)"
            >
              {{ row.name }}（{{ row.type }}）
            </button>
            <a-select
              :id="`model-attribute-${label.id}-${row.id}`"
              :value="row.modelAttribute"
              :options="row.options"
              :disabled="!match?.modelLabel"
              :aria-label="row.ariaLabel"
              :placeholder="
                t('labelManagement.editor.modelMatching.attributePlaceholder')
              "
              allow-clear
              show-search
              option-filter-prop="label"
              @change="handleAttributeChange(row.id, $event)"
            />
          </div>
        </div>
      </template>
      <a-empty
        v-else
        :image="Empty.PRESENTED_IMAGE_SIMPLE"
        :description="t('labelManagement.editor.modelMatching.noAttributes')"
      />
    </section>
    <section class="mam-panel" data-mapping-column="enums">
      <h3 class="mam-title font-md">
        {{ t("labelManagement.editor.modelMatching.enumsTitle") }}
      </h3>
      <template v-if="selectedEnums.length && selectedRow">
        <div class="mam-row mam-columns font-xs" aria-hidden="true">
          <span>{{
            t("labelManagement.editor.modelMatching.currentEnum")
          }}</span>
          <span>{{ t("labelManagement.editor.modelMatching.modelEnum") }}</span>
        </div>
        <div
          v-for="option in selectedEnums"
          :key="option.id"
          class="mam-row mam-enum-row"
          :data-model-enum-row="option.id"
        >
          <span class="mam-name font-base">{{ option.name }}</span>
          <a-select
            :id="`model-enum-${label.id}-${selectedRow.id}-${option.id}`"
            :value="option.modelValue"
            :options="option.options"
            :aria-label="option.ariaLabel"
            :placeholder="
              t('labelManagement.editor.modelMatching.enumPlaceholder')
            "
            allow-clear
            show-search
            option-filter-prop="label"
            @change="handleEnumChange(selectedRow.id, option.id, $event)"
          />
        </div>
      </template>
      <a-empty
        v-else
        :image="Empty.PRESENTED_IMAGE_SIMPLE"
        :description="enumEmptyText"
      />
    </section>
  </div>
</template>

<style scoped lang="less">
.model-attribute-mappings {
  grid-column: span 2;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
  min-width: 0;
}
.mam-panel {
  min-width: 0;
  padding: 16px;
  border: 1px solid var(--dm-border-2);
  border-radius: 4px;
  background: var(--dm-bg-container);
}
.mam-title {
  margin: 0 0 20px;
  font-weight: 600;
  color: var(--dm-text);
}
.mam-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  align-items: center;
  gap: 8px;
}
.mam-columns {
  padding: 0 12px;
  margin-bottom: 8px;
  color: var(--dm-text-3);
}
.mam-attribute {
  padding: 12px;
  margin-bottom: 8px;
  border-radius: 4px;
  cursor: pointer;
}
.mam-attribute--selected {
  background: var(--dm-primary-bg);
  box-shadow: inset 0 0 0 1px var(--dm-primary);
}
.mam-name {
  min-width: 0;
  overflow-wrap: anywhere;
  color: var(--dm-text);
}
.mam-select-name {
  padding: 0;
  border: 0;
  background: transparent;
  text-align: left;
  cursor: pointer;
  line-height: 22px;
}
.mam-row :deep(.ant-select) {
  width: 100%;
  min-width: 0;
}
.mam-enum-row {
  padding: 12px;
}
.mam-enum-row + .mam-enum-row {
  margin-top: 8px;
}
</style>
