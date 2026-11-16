<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import type {
  DesignConfig,
  SchemaField,
  ObjectCategory,
  ToolKind,
} from "@/api/multimodal-design/types";

const props = defineProps<{ modelValue: DesignConfig }>();
const emit = defineEmits<{ "update:modelValue": [config: DesignConfig] }>();
const { t } = useI18n();

/** 字段选项随语言切换，类型值始终使用固定业务契约。 */
const fieldTypes = computed(() => [
  { value: "text", label: t("multimodal.config.fieldText") },
  { value: "number", label: t("multimodal.config.fieldNumber") },
  { value: "enum", label: t("multimodal.config.fieldEnum") },
]);
/** 四类空间工具可组合，不通过文本输出格式隐式禁用空间结果。 */
const toolOptions = computed(() =>
  (["rectangle", "polygon", "point", "skeleton"] as const).map((value) => ({
    value,
    label: t(`multimodal.config.${value}`),
  })),
);
/**
 * 格式切换以新配置对象通知父级，避免子组件改写 props。
 * 保留暂时隐藏的字段，允许在保存前切回原格式继续编辑。
 */
const format = computed({
  get: () => props.modelValue.outputFormat,
  set: (outputFormat: DesignConfig["outputFormat"]) =>
    emit("update:modelValue", { ...props.modelValue, outputFormat }),
});
/** 模板只消费派生标志，不承担联合类型收窄。 */
const structured = computed(() => format.value === "structured");
/** 骨骼定义保留在草稿中，取消工具仅隐藏编辑区。 */
const hasSkeleton = computed(() => props.modelValue.tools.includes("skeleton"));

/**
 * 通过稳定行标识编辑一个字段，并保留其他字段的当前值。
 * @param value 与指定字段属性类型一致的新值，不在模板进行断言。
 */
function handleFieldChange<K extends keyof SchemaField>(
  id: string,
  key: K,
  value: SchemaField[K],
): void {
  emit("update:modelValue", {
    ...props.modelValue,
    fields: props.modelValue.fields.map((field) =>
      field.id === id ? { ...field, [key]: value } : field,
    ),
  });
}
/** 将 Select 的宽泛事件收窄为固定字段类型，不接受多选数组或未知值。 */
function handleFieldTypeChange(id: string, value: unknown): void {
  // 类型列表只有三种约定值，忽略组件契约中的其他 SelectValue 形态。
  if (value === "text" || value === "number" || value === "enum") {
    handleFieldChange(id, "type", value);
  }
}
/** 枚举编辑区只对枚举字段开放，避免把候选值当普通文本。 */
function isEnum(field: SchemaField): boolean {
  return field.type === "enum";
}
/** 本地行标识只用于编辑定位，不代表服务端业务主键。 */
function handleAddField(): void {
  emit("update:modelValue", {
    ...props.modelValue,
    fields: [
      ...props.modelValue.fields,
      {
        id: crypto.randomUUID(),
        name: "",
        type: "text",
        required: false,
        options: "",
      },
    ],
  });
}
/** 删除操作不修改原数组，父级仍可保留已保存版本。 */
function handleRemoveField(id: string): void {
  emit("update:modelValue", {
    ...props.modelValue,
    fields: props.modelValue.fields.filter((field) => field.id !== id),
  });
}
/**
 * 替换当前类别属性，维持类别和属性之间的归属关系。
 * 属性沿用共享字符串契约，由父级解释规范而非子组件解析。
 */
function handleCategoryChange<K extends keyof ObjectCategory>(
  id: string,
  key: K,
  value: ObjectCategory[K],
): void {
  emit("update:modelValue", {
    ...props.modelValue,
    categories: props.modelValue.categories.map((category) =>
      category.id === id ? { ...category, [key]: value } : category,
    ),
  });
}
/** 新类别为空白草稿，不预置未经用户选择的业务名称。 */
function handleAddCategory(): void {
  emit("update:modelValue", {
    ...props.modelValue,
    categories: [
      ...props.modelValue.categories,
      { id: crypto.randomUUID(), name: "", attributes: "" },
    ],
  });
}
/** 仅移除用户指定类别，映射有效性留给父级保存校验。 */
function handleRemoveCategory(id: string): void {
  emit("update:modelValue", {
    ...props.modelValue,
    categories: props.modelValue.categories.filter(
      (category) => category.id !== id,
    ),
  });
}
/**
 * 将四类图形的复选事件转换为新的工具列表。
 * 取消骨骼工具只隐藏配置，不删除用户已经录入的点名和连线。
 */
function handleToolChange(tool: ToolKind, checked: boolean): void {
  const tools = checked
    ? [...props.modelValue.tools, tool]
    : props.modelValue.tools.filter((item) => item !== tool);
  emit("update:modelValue", { ...props.modelValue, tools });
}
/** 工具选中状态仅由当前配置决定。 */
function isToolSelected(tool: ToolKind): boolean {
  return props.modelValue.tools.includes(tool);
}
/**
 * 点名及连线原样通知父级，保持与已固定的 DesignConfig 兼容。
 * 这里不推断几何、生成连线或修正不合法索引，校验由父级完成。
 */
function handleSkeletonChange(
  key: "skeletonPoints" | "skeletonEdges",
  value: string,
): void {
  emit("update:modelValue", { ...props.modelValue, [key]: value });
}
</script>

<template>
  <div class="output-schema-editor">
    <!-- 语义格式仅切换展示，已编辑字段不随切换被静默清空。 -->
    <a-form-item :label="t('multimodal.config.outputFormat')">
      <a-radio-group v-model:value="format" button-style="solid">
        <a-radio-button value="text">{{
          t("multimodal.config.text")
        }}</a-radio-button>
        <a-radio-button value="structured">{{
          t("multimodal.config.structured")
        }}</a-radio-button>
      </a-radio-group>
    </a-form-item>
    <p v-if="!structured" class="ose-hint font-sm m-b-20">
      {{ t("multimodal.config.textHint") }}
    </p>
    <!-- 字段使用独立标签与稳定键，增删后保留可访问名称。 -->
    <div v-if="structured" class="m-b-24">
      <div class="flex-between gap-12 m-b-12">
        <h4 class="font-base m-0">{{ t("multimodal.config.fields") }}</h4>
        <a-button size="small" @click="handleAddField">{{
          t("multimodal.config.addField")
        }}</a-button>
      </div>
      <p v-if="!modelValue.fields.length" class="ose-hint font-sm">
        {{ t("multimodal.config.noFields") }}
      </p>
      <div
        v-for="(field, index) in modelValue.fields"
        :key="field.id"
        class="ose-row pd-16 m-b-12"
      >
        <div class="flex-between gap-12 m-b-12">
          <span class="font-sm font-bold">{{
            t("multimodal.config.fieldRow", { index: index + 1 })
          }}</span>
          <a-button
            type="text"
            danger
            size="small"
            @click="handleRemoveField(field.id)"
            >{{
              t("multimodal.config.removeField", { index: index + 1 })
            }}</a-button
          >
        </div>
        <div class="ose-field-grid">
          <a-form-item :label="t('multimodal.config.fieldName')" required>
            <a-input
              :value="field.name"
              :placeholder="t('multimodal.config.fieldNamePlaceholder')"
              @update:value="handleFieldChange(field.id, 'name', $event)"
            />
          </a-form-item>
          <a-form-item :label="t('multimodal.config.fieldType')">
            <a-select
              :value="field.type"
              :options="fieldTypes"
              @update:value="handleFieldTypeChange(field.id, $event)"
            />
          </a-form-item>
        </div>
        <!-- 必填与枚举是规范约束，不把自由文本转换成枚举。 -->
        <a-form-item
          v-if="isEnum(field)"
          :label="t('multimodal.config.fieldOptions')"
          required
        >
          <a-input
            :value="field.options"
            :placeholder="t('multimodal.config.fieldOptionsPlaceholder')"
            @update:value="handleFieldChange(field.id, 'options', $event)"
          />
        </a-form-item>
        <a-checkbox
          :checked="field.required"
          @update:checked="handleFieldChange(field.id, 'required', $event)"
          >{{ t("multimodal.config.fieldRequired") }}</a-checkbox
        >
      </div>
    </div>
    <!-- 空间规范对自由文本和结构化语义同样生效。 -->
    <a-form-item :label="t('multimodal.config.tools')">
      <div class="flex-wrap gap-16">
        <a-checkbox
          v-for="tool in toolOptions"
          :key="tool.value"
          :checked="isToolSelected(tool.value)"
          @update:checked="handleToolChange(tool.value, $event)"
          >{{ tool.label }}</a-checkbox
        >
      </div>
    </a-form-item>
    <div class="flex-between gap-12 m-b-8">
      <h4 class="font-base m-0">{{ t("multimodal.config.categories") }}</h4>
      <a-button size="small" @click="handleAddCategory">{{
        t("multimodal.config.addCategory")
      }}</a-button>
    </div>
    <p class="ose-hint font-sm m-b-12">
      {{ t("multimodal.config.categoriesHint") }}
    </p>
    <p v-if="!modelValue.categories.length" class="ose-hint font-sm">
      {{ t("multimodal.config.noCategories") }}
    </p>
    <!-- 属性保持类别作用域，不合并成无归属的全局属性。 -->
    <div
      v-for="(category, index) in modelValue.categories"
      :key="category.id"
      class="ose-row pd-16 m-b-12"
    >
      <div class="flex-between gap-12 m-b-12">
        <span class="font-sm font-bold">{{
          t("multimodal.config.categoryRow", { index: index + 1 })
        }}</span>
        <a-button
          type="text"
          danger
          size="small"
          @click="handleRemoveCategory(category.id)"
          >{{
            t("multimodal.config.removeCategory", { index: index + 1 })
          }}</a-button
        >
      </div>
      <a-form-item :label="t('multimodal.config.categoryName')" required>
        <a-input
          :value="category.name"
          :placeholder="t('multimodal.config.categoryNamePlaceholder')"
          @update:value="handleCategoryChange(category.id, 'name', $event)"
        />
      </a-form-item>
      <a-form-item :label="t('multimodal.config.categoryAttributes')">
        <a-input
          :value="category.attributes"
          :placeholder="t('multimodal.config.categoryAttributesPlaceholder')"
          @update:value="
            handleCategoryChange(category.id, 'attributes', $event)
          "
        />
      </a-form-item>
    </div>
    <!-- 骨骼点位作为版本规范输入，不在配置页宣称自动估计。 -->
    <div v-if="hasSkeleton" class="ose-row pd-16 m-t-20">
      <a-form-item :label="t('multimodal.config.skeletonPoints')" required>
        <a-input
          :value="modelValue.skeletonPoints"
          :placeholder="t('multimodal.config.skeletonPointsPlaceholder')"
          @update:value="handleSkeletonChange('skeletonPoints', $event)"
        />
      </a-form-item>
      <a-form-item :label="t('multimodal.config.skeletonEdges')">
        <a-textarea
          :value="modelValue.skeletonEdges"
          :auto-size="{ minRows: 2, maxRows: 5 }"
          :placeholder="t('multimodal.config.skeletonEdgesPlaceholder')"
          @update:value="handleSkeletonChange('skeletonEdges', $event)"
        />
      </a-form-item>
      <p class="ose-hint font-sm m-0">
        {{ t("multimodal.config.skeletonHint") }}
      </p>
    </div>
  </div>
</template>

<style scoped lang="less">
/* 子编辑区受父表单限宽，长字段及属性不会撑开页面。 */
.output-schema-editor {
  min-width: 0;
}
.ose-row {
  border: 1px solid var(--dm-border-2);
  border-radius: 8px;
  background: var(--dm-bg-layout);
}
.ose-hint {
  color: var(--dm-text-3);
  line-height: 1.7;
  overflow-wrap: anywhere;
}
/* 字段类型保持独立列，窄屏降为纵向而非压缩输入框。 */
.ose-field-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 150px;
  gap: 16px;
}
@media (max-width: 640px) {
  .ose-field-grid {
    grid-template-columns: minmax(0, 1fr);
    gap: 0;
  }
}
</style>
