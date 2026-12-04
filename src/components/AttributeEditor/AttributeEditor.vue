<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import {
  PlusOutlined,
  DeleteOutlined,
  RightOutlined,
  LeftOutlined,
} from "@ant-design/icons-vue";
import AttributeValueConfig from "./AttributeValueConfig.vue";
import EnumColorValue from "./EnumColorValue.vue";
import type {
  LabelEditorAttribute,
  LabelEditorAttributeOption,
  LabelAttributeType,
} from "./types";
const props = withDefaults(
  defineProps<{
    modelValue: LabelEditorAttribute[];
    expandedId?: string | null;
    readonly?: boolean;
    extraConstraints?: boolean;
    showSubLine?: boolean;
    showLineOptions?: boolean;
    collapsedArrow?: "left" | "right";
  }>(),
  { expandedId: null, readonly: false, extraConstraints: false },
);
const emit = defineEmits<{
  "update:modelValue": [value: LabelEditorAttribute[]];
  "update:expandedId": [value: string | null];
  remove: [id: string];
}>();
const { t } = useI18n();
const attributes = ref<LabelEditorAttribute[]>([]);
// 编辑独立的JSON草稿；父层替换集合时同步，值相同时不重建控件以保持光标。
watch(
  () => props.modelValue,
  (value) => {
    if (JSON.stringify(value) !== JSON.stringify(attributes.value))
      attributes.value = JSON.parse(JSON.stringify(value));
  },
  { immediate: true, deep: true },
);
watch(
  attributes,
  (value) => {
    if (
      !props.readonly &&
      JSON.stringify(value) !== JSON.stringify(props.modelValue)
    )
      emit("update:modelValue", JSON.parse(JSON.stringify(value)));
  },
  { deep: true },
);
const expandedAttributeId = computed({
  get: () => props.expandedId,
  set: (id) => emit("update:expandedId", id),
});
const visibleAttributes = computed(() =>
  attributes.value.filter(
    (attribute) =>
      !attribute.lineOptionKind ||
      (props.showLineOptions && attribute.lineOptionEnabled),
  ),
);
const hasEnumAttributes = computed(() =>
  visibleAttributes.value.some((attribute) => attribute.type === "enum"),
);
const lineStyleOptions = computed(() => [
  { value: "solid", label: t("labelManagement.editor.dynamicLine.solid") },
  { value: "dashed", label: t("labelManagement.editor.dynamicLine.dashed") },
]);
const attributeListClass = computed(() => ({
  "label-editor-attribute-list--enum": hasEnumAttributes.value,
}));
const attributeTypeOptions = computed(() =>
  ["number", "text", "date", "boolean", "enum", "json"].map((value) => ({
    value,
    label: t(`genericRules.types.${value.toUpperCase()}`),
  })),
);
let attributeSequence = 0;
type AttributeTarget = "attributes";
/** 新属性生成稳定ID，不使用展示名称或数组下标关联条件。 */
function createEmptyAttribute(): LabelEditorAttribute {
  attributeSequence++;
  return {
    id: String(Date.now() * 1000 + attributeSequence),
    displayName: "",
    exportName: "",
    type: "text",
    unit: "",
    readonly: false,
    required: false,
    optionsMultiple: false,
    children: [],
  };
}
/** 值配置由同一组件编辑，不能直接改写调用方props。 */
function handleConfigChange(value: LabelEditorAttribute): void {
  if (!props.readonly)
    attributes.value = attributes.value.map((item) =>
      item.id === value.id ? value : item,
    );
}
/** 创建空的属性子级选项，默认不选中。 */
function createEmptyAttributeOption(
  target: AttributeTarget,
): LabelEditorAttributeOption {
  attributeSequence += 1;
  return {
    id: `${target}-option-${Date.now()}-${attributeSequence}`,
    displayName: "",
    exportName: "",
    value: "",
    description: "",
    isDefault: false,
  };
}

/** 在当前属性列表末尾新增一条根属性。 */
function addAttribute(_target: AttributeTarget): void {
  if (props.readonly) return;
  const attribute = createEmptyAttribute();
  attributes.value.push(attribute);
  expandedAttributeId.value = attribute.id;
}

/** 为指定属性追加子级选项并自动展开该属性。 */
function addChildAttribute(_target: AttributeTarget, id: string): void {
  if (props.readonly) return;
  const attribute = attributes.value.find((item) => item.id === id);
  if (!attribute) return;
  if (attribute.type !== "enum") return;
  attribute.children ??= [];
  attribute.children.push(createEmptyAttributeOption("attributes"));
  expandedAttributeId.value = id;
}

function isLabelAttributeType(value: unknown): value is LabelAttributeType {
  return ["number", "text", "date", "boolean", "enum", "json"].includes(
    String(value),
  );
}

function handleAttributeTypeChange(
  attribute: LabelEditorAttribute,
  value: unknown,
): void {
  if (props.readonly || attribute.lineOptionKind) return;
  if (!isLabelAttributeType(value) || attribute.type === value) return;
  attribute.type = value;
  attribute.defaultValue = undefined;
  attribute.min = undefined;
  attribute.max = undefined;
  attribute.unit = "";
  attribute.optionsMultiple = false;
  attribute.children =
    value === "enum" ? [createEmptyAttributeOption("attributes")] : [];
  if (value === "json") attribute.readonly = false;
  expandedAttributeId.value = attribute.id;
}

/** 是否多选列切换枚举模式；回到单选时仅保留顺序最前的默认项。 */
function handleEnumMultipleChange(
  attribute: LabelEditorAttribute,
  enabled: boolean | string | number,
): void {
  if (props.readonly) return;
  const isEnabled = Boolean(enabled);
  attribute.optionsMultiple = isEnabled;
  // 多选可以保留多个默认项，单选必须恢复唯一默认值。
  if (!isEnabled) {
    const firstDefault = attribute.children.find((option) => option.isDefault);
    attribute.children.forEach((option) => {
      option.isDefault = option.id === firstDefault?.id;
    });
  }
}

/** 展开当前属性并收起其他项，再次点击则收起当前项。 */
function toggleAttribute(id: string): void {
  expandedAttributeId.value = expandedAttributeId.value === id ? null : id;
}

/** 为右侧折叠按钮提供与当前展开状态一致的操作提示。 */
function getAttributeToggleLabel(id: string): string {
  return t(
    expandedAttributeId.value === id
      ? "labelManagement.editor.attributeActions.collapse"
      : "labelManagement.editor.attributeActions.expand",
  );
}

/** 删除属性及子级选项，允许清空列表并关闭已删除属性的展开配置。 */
function deleteAttribute(_target: AttributeTarget, id: string): void {
  if (props.readonly) return;
  emit("remove", id);
}

/** 删除指定属性下的一条子级选项。 */
function deleteAttributeOption(
  _target: AttributeTarget,
  attributeId: string,
  optionId: string,
): void {
  if (props.readonly) return;
  const attribute = attributes.value.find((item) => item.id === attributeId);
  if (!attribute) return;
  attribute.children = attribute.children.filter(
    (option) => option.id !== optionId,
  );
}

/** 设置属性的唯一默认选项，并取消同级其他默认值。 */
function setDefaultAttributeOption(
  _target: AttributeTarget,
  attributeId: string,
  optionId: string,
): void {
  if (props.readonly) return;
  const attribute = attributes.value.find((item) => item.id === attributeId);
  if (!attribute) return;
  if (attribute.optionsMultiple) {
    const option = attribute.children.find((item) => item.id === optionId);
    if (option) option.isDefault = !option.isDefault;
    return;
  }
  attribute.children.forEach((option) => {
    option.isDefault = option.id === optionId;
  });
}

function syncAttributeExportName(attribute: LabelEditorAttribute): void {
  attribute.exportName = attribute.displayName.trim();
}

function syncOptionExportName(option: LabelEditorAttributeOption): void {
  option.exportName = option.value.trim();
}

/** Use the selected value for both the enum value and its export name. */
function updateOptionValue(
  option: LabelEditorAttributeOption,
  value: unknown,
): void {
  if (typeof value !== "string") return;
  option.value = value;
  syncOptionExportName(option);
}
</script>
<template>
  <div
    class="attribute-editor label-editor-attribute-list"
    :class="[
      attributeListClass,
      { 'label-editor-attribute-list--sub-line': showSubLine },
    ]"
  >
    <div
      class="label-editor-attribute-columns font-base font-bold"
      aria-hidden="true"
    >
      <span>属性名称</span>
      <span>属性类型</span>
      <span>{{ $t("labelManagement.property.fields.required") }}</span>
      <span v-if="hasEnumAttributes">{{
        $t("labelManagement.property.fields.multiple")
      }}</span>
      <span v-if="showSubLine">{{
        $t("labelManagement.property.fields.subLine")
      }}</span>
      <span>操作</span>
    </div>
    <div
      v-for="attribute in visibleAttributes"
      :key="attribute.id"
      class="label-editor-attribute-item"
    >
      <div
        class="label-editor-attribute-row"
        data-attribute-target="attributes"
        data-attribute-row
      >
        <a-input
          v-model:value="attribute.displayName"
          :disabled="readonly"
          class="label-editor-attribute-display-name"
          :aria-label="t('genericRules.name')"
          placeholder="属性名称"
          @input="syncAttributeExportName(attribute)"
        />
        <a-select
          :disabled="readonly || !!attribute.lineOptionKind"
          :value="attribute.type"
          class="label-editor-attribute-type"
          :aria-label="t('genericRules.type')"
          :options="attributeTypeOptions"
          @change="handleAttributeTypeChange(attribute, $event)"
        />
        <div class="label-editor-attribute-flags">
          <div class="label-editor-attribute-required items-center gap-6">
            <a-switch
              v-model:checked="attribute.required"
              :disabled="readonly"
              :aria-label="$t('labelManagement.property.fields.required')"
            />
            <span>{{
              $t(
                attribute.required
                  ? "labelManagement.property.boolean.yes"
                  : "labelManagement.property.boolean.no",
              )
            }}</span>
          </div>
        </div>
        <div
          v-if="hasEnumAttributes"
          class="label-editor-attribute-multiple"
          :class="{
            'label-editor-attribute-multiple--empty': attribute.type !== 'enum',
          }"
        >
          <div v-if="attribute.type === 'enum'" class="items-center gap-6">
            <a-switch
              :disabled="readonly"
              data-enum-multiple
              :aria-label="$t('labelManagement.property.fields.multiple')"
              :checked="attribute.optionsMultiple"
              @update:checked="handleEnumMultipleChange(attribute, $event)"
            />
            <span>{{
              $t(
                attribute.optionsMultiple
                  ? "labelManagement.property.boolean.yes"
                  : "labelManagement.property.boolean.no",
              )
            }}</span>
          </div>
        </div>
        <div v-if="showSubLine" class="items-center gap-6">
          <a-switch
            :checked="attribute.subLine ?? false"
            :disabled="readonly"
            :aria-label="$t('labelManagement.property.fields.subLine')"
            @update:checked="attribute.subLine = $event === true"
          />
          <span>{{
            $t(
              attribute.subLine
                ? "labelManagement.property.boolean.yes"
                : "labelManagement.property.boolean.no",
            )
          }}</span>
        </div>
        <div class="label-editor-attribute-actions">
          <a-tooltip
            :title="$t('labelManagement.editor.attributeActions.delete')"
          >
            <a-button
              :disabled="readonly || !!attribute.lineOptionKind"
              type="text"
              danger
              :aria-label="$t('labelManagement.editor.attributeActions.delete')"
              @click="deleteAttribute('attributes', attribute.id)"
              ><DeleteOutlined
            /></a-button>
          </a-tooltip>
          <a-tooltip :title="getAttributeToggleLabel(attribute.id)">
            <a-button
              type="text"
              class="label-editor-attribute-toggle"
              data-toggle-attribute
              :aria-label="getAttributeToggleLabel(attribute.id)"
              :aria-expanded="expandedAttributeId === attribute.id"
              @click="toggleAttribute(attribute.id)"
            >
              <LeftOutlined
                v-if="collapsedArrow === 'left'"
                :class="{
                  'is-expanded-left': expandedAttributeId === attribute.id,
                }"
              />
              <RightOutlined
                v-else
                :class="{
                  'is-expanded': expandedAttributeId === attribute.id,
                }"
              />
            </a-button>
          </a-tooltip>
        </div>
      </div>
      <div
        v-if="expandedAttributeId === attribute.id"
        class="label-editor-attribute-config"
        :data-attribute-value-config="attribute.type"
      >
        <AttributeValueConfig
          v-if="attribute.type !== 'enum'"
          :model-value="attribute"
          :readonly="readonly"
          :extra-constraints="extraConstraints"
          @update:model-value="handleConfigChange"
        />
        <template v-else-if="attribute.type === 'enum'">
          <div
            v-if="!attribute.children.length"
            class="label-editor-enum-empty"
          >
            <a-tooltip
              :title="$t('labelManagement.editor.attributeActions.addOption')"
            >
              <a-button
                :disabled="readonly"
                type="text"
                :aria-label="
                  $t('labelManagement.editor.attributeActions.addOption')
                "
                @click="addChildAttribute('attributes', attribute.id)"
                ><PlusOutlined
              /></a-button>
            </a-tooltip>
          </div>
          <div
            v-for="option in attribute.children"
            :key="option.id"
            class="label-editor-attribute-option"
            data-attribute-target="attributes"
            data-attribute-option
          >
            <a-input
              v-model:value="option.displayName"
              :disabled="readonly"
              :aria-label="t('genericRules.optionName')"
              :placeholder="t('genericRules.optionName')"
            />
            <EnumColorValue
              v-if="attribute.lineOptionKind === 'color'"
              :value="option.value"
              :disabled="readonly"
              @update:value="updateOptionValue(option, $event)"
            />
            <a-select
              v-else-if="attribute.lineOptionKind === 'style'"
              :value="option.value || undefined"
              :disabled="readonly"
              :aria-label="t('genericRules.optionValue')"
              :placeholder="t('genericRules.optionValue')"
              :options="lineStyleOptions"
              @update:value="updateOptionValue(option, $event)"
            />
            <a-input
              v-else
              v-model:value="option.value"
              :disabled="readonly"
              :aria-label="t('genericRules.optionValue')"
              :placeholder="t('genericRules.optionValue')"
              @input="syncOptionExportName(option)"
            />
            <a-input
              v-model:value="option.description"
              :disabled="readonly"
              :aria-label="t('genericRules.optionDescription')"
              placeholder="说明"
            />
            <a-checkbox
              v-if="attribute.optionsMultiple"
              :disabled="readonly"
              data-enum-default
              :checked="option.isDefault"
              @change="
                setDefaultAttributeOption('attributes', attribute.id, option.id)
              "
              >默认</a-checkbox
            >
            <a-radio
              v-else
              :disabled="readonly"
              data-enum-default
              :checked="option.isDefault"
              @change="
                setDefaultAttributeOption('attributes', attribute.id, option.id)
              "
              >默认</a-radio
            >
            <div class="label-editor-attribute-actions">
              <a-tooltip
                :title="$t('labelManagement.editor.attributeActions.addOption')"
              >
                <a-button
                  :disabled="readonly"
                  type="text"
                  :aria-label="
                    $t('labelManagement.editor.attributeActions.addOption')
                  "
                  @click="addChildAttribute('attributes', attribute.id)"
                  ><PlusOutlined
                /></a-button>
              </a-tooltip>
              <a-tooltip
                :title="
                  $t('labelManagement.editor.attributeActions.deleteOption')
                "
              >
                <a-button
                  :disabled="readonly"
                  type="text"
                  danger
                  :aria-label="
                    $t('labelManagement.editor.attributeActions.deleteOption')
                  "
                  @click="
                    deleteAttributeOption('attributes', attribute.id, option.id)
                  "
                  ><DeleteOutlined
                /></a-button>
              </a-tooltip>
            </div>
          </div>
        </template>
      </div>
    </div>
    <a-button
      v-if="!readonly"
      type="text"
      block
      class="label-editor-attribute-add"
      @click="addAttribute('attributes')"
    >
      <template #icon><PlusOutlined /></template>
      {{ $t("labelManagement.editor.addAttribute") }}
    </a-button>
  </div>
</template>
<style scoped>
.label-editor-attribute-list {
  --editor-field-width: 286px;
  --attribute-optional-columns: 112px;
  --attribute-grid-columns: minmax(120px, 400px) minmax(130px, 200px) 100px
    var(--attribute-optional-columns);
  display: flex;
  flex-direction: column;
  margin-bottom: 12px;
  /* 表头与属性行共用外边框，行间使用分隔线组成连续列表。 */
  overflow: hidden;
  border: 1px solid var(--dm-border);
  border-radius: 6px;
  background: var(--dm-bg-container);
}
.label-editor-attribute-list--enum {
  --attribute-optional-columns: 100px 112px;
}
.label-editor-attribute-list--sub-line {
  --attribute-optional-columns: 88px 112px;
}
.label-editor-attribute-list--enum.label-editor-attribute-list--sub-line {
  --attribute-optional-columns: 100px 88px 112px;
}
.label-editor-attribute-item {
  overflow-x: auto;
}
.label-editor-attribute-add.ant-btn {
  height: 40px;
  border-top: 1px dashed var(--dm-border);
  border-radius: 0;
}
.label-editor-attribute-item + .label-editor-attribute-item {
  border-top: 1px solid var(--dm-border-2);
}
.label-editor-attribute-columns,
.label-editor-attribute-row {
  display: grid;
  grid-template-columns: var(--attribute-grid-columns);
  align-items: center;
  /* 主行控件适度加宽，剩余空间均分给可见列间距。 */
  justify-content: space-between;
  gap: 10px;
}
.label-editor-attribute-columns {
  min-height: 48px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--dm-border-2);
  background: var(--dm-fill-4);
  color: var(--dm-text);
}
.label-editor-attribute-row {
  min-height: 78px;
  padding: 20px 16px;
}
.label-editor-attribute-flags {
  display: flex;
  flex-wrap: wrap;
  min-height: 22px;
  align-items: center;
  gap: 4px;
  row-gap: 2px;
  white-space: nowrap;
}
.label-editor-attribute-multiple {
  min-width: 0;
  white-space: nowrap;
}
.label-editor-attribute-config {
  margin: 0;
  padding: 14px 16px;
  overflow-x: auto;
  border-top: 1px solid var(--dm-border-2);
  background: var(--dm-fill-4);
}
/* 标题与控件不压缩换行，空间不足时由展开区承接横向滚动。 */
.label-editor-value-field {
  flex: 0 0 auto;
  white-space: nowrap;
  color: var(--dm-text-2);
}
.label-editor-value-grid :deep(.ant-input-number),
.label-editor-value-grid :deep(.ant-picker),
.label-editor-value-grid :deep(.ant-select),
.label-editor-value-grid :deep(.ant-input) {
  width: 130px;
  flex-shrink: 0;
}
/* 默认值控件与属性类型选择框保持同宽。 */
.label-editor-value-grid .label-editor-default-value {
  width: 130px;
  max-width: 100%;
}
.label-editor-attribute-option {
  display: grid;
  /* 空间不足时收窄输入列，保留默认选择及行内操作的可见空间。 */
  grid-template-columns:
    repeat(3, minmax(100px, var(--editor-field-width)))
    90px 72px;
  align-items: center;
  gap: 10px;
}
.label-editor-attribute-option + .label-editor-attribute-option {
  margin-top: 8px;
}
/* 行内加号和删除按钮保持相同点击区域，图标在悬停背景内居中。 */
.label-editor-enum-empty :deep(.ant-btn),
.label-editor-attribute-actions :deep(.ant-btn) {
  display: inline-flex;
  width: 32px;
  height: 32px;
  align-items: center;
  justify-content: center;
  padding: 0;
}
.label-editor-option-indent {
  height: 1px;
}
.label-editor-json-hint {
  margin: 0;
  color: var(--dm-text-3);
  font-size: 13px;
}
.label-editor-attribute-toggle :deep(.anticon.is-expanded) {
  transform: rotate(90deg);
}
.label-editor-attribute-toggle :deep(.anticon.is-expanded-left) {
  transform: rotate(-90deg);
}
.label-editor-attribute-toggle :deep(.anticon) {
  transition: transform 0.18s ease;
}
.label-editor-attribute-toggle {
  width: 32px;
  height: 32px;
  padding: 0;
}
.label-editor-attribute-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}
@media (width <= 900px) {
  .label-editor-attribute-option,
  .label-editor-attribute-columns {
    grid-template-columns: minmax(0, var(--editor-field-width));
  }
  .label-editor-attribute-row {
    grid-template-columns: minmax(0, 400px);
  }
  .label-editor-attribute-multiple--empty {
    display: none;
  }
  .label-editor-attribute-columns {
    display: none;
  }
  .label-editor-attribute-actions {
    justify-self: end;
  }
  .label-editor-option-indent {
    display: none;
  }
  .label-editor-attribute-type {
    width: 200px;
    max-width: 100%;
  }
}
</style>
