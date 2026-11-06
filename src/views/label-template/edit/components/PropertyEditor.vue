<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import {
  Button,
  DatePicker,
  Input,
  InputNumber,
  Select,
  Switch,
} from "ant-design-vue";
import {
  DownOutlined,
  RightOutlined,
  DeleteOutlined,
  PlusOutlined,
} from "@ant-design/icons-vue";
import { useI18n } from "vue-i18n";
import type {
  TemplateProperty,
  TemplatePropertyType,
} from "@/types/label-template";
import {
  createProperty,
  changePropertyType,
  changeEnumMultiple,
} from "../editor-model";
import EnumOptionsEditor from "./EnumOptionsEditor.vue";

const props = defineProps<{
  properties: TemplateProperty[];
  errorPropertyId?: string;
  disabled?: boolean;
  /** 场景可覆盖属性区标题和说明，缺省时仍使用属性信息默认文案。 */
  title?: string;
  description?: string;
}>();
const emit = defineEmits<{
  "update:properties": [properties: TemplateProperty[]];
}>();
const { t } = useI18n();
const root = ref<HTMLElement>();
// 折叠属于视图状态，不随标签切换写入模板或触发保存。
const expandedId = ref<string | undefined>(props.properties[0]?.id);
const propertyTypes: TemplatePropertyType[] = [
  "text",
  "number",
  "date",
  "boolean",
  "enum",
  "json",
];

// 语言切换时重建候选文案，实际保存的类型编码保持不变。
const typeOptions = computed(() =>
  propertyTypes.map((value) => ({
    value,
    label: t(`labelTemplate.editor.property.types.${value}`),
  })),
);
/** 具身场景传入动作、对象或整段文案；其他场景继续显示属性信息。 */
const titleText = computed(
  () => props.title ?? t("labelTemplate.editor.property.title"),
);
const descriptionText = computed(
  () => props.description ?? t("labelTemplate.editor.property.description"),
);
// Select 使用字符串候选；转换只发生在输入边界，草稿仍保存真实布尔值。
const booleanOptions = computed(() => [
  { value: "true", label: t("labelTemplate.editor.property.true") },
  { value: "false", label: t("labelTemplate.editor.property.false") },
]);
// 将控件所需窄类型预先生成，避免模板断言；0、false 不经过真值回退。
const rows = computed(() =>
  props.properties.map((property) => ({
    property,
    expanded: expandedId.value === property.id,
    requiredLabel: t(
      `labelTemplate.editor.property.${property.required ? "yes" : "no"}`,
    ),
    multipleLabel: t(
      `labelTemplate.editor.property.${property.multiple ? "yes" : "no"}`,
    ),
    status:
      props.errorPropertyId === property.id ? ("error" as const) : undefined,
    numberDefault:
      typeof property.defaultValue === "number"
        ? property.defaultValue
        : undefined,
    numberMin: property.min ?? undefined,
    numberMax: property.max ?? undefined,
    textDefault:
      typeof property.defaultValue === "string" ? property.defaultValue : "",
    booleanDefault:
      typeof property.defaultValue === "boolean"
        ? String(property.defaultValue)
        : undefined,
  })),
);

/**
 * 只替换目标行并发出新数组；所有输入保留在父级统一草稿中。
 * 保存期间拒绝更新，避免请求发出后草稿与保存响应产生分歧。
 */
function handleChange(property: TemplateProperty) {
  if (props.disabled) return;
  emit(
    "update:properties",
    props.properties.map((item) => (item.id === property.id ? property : item)),
  );
}

/**
 * 合并用户修改的字段，不改变其他属性及其展开状态。
 * 快速删除后产生的滞后输入事件直接忽略，不重新创建已删除属性。
 */
function handlePatch(id: string, patch: Partial<TemplateProperty>) {
  const property = props.properties.find((item) => item.id === id);
  if (property) handleChange({ ...property, ...patch });
}

/**
 * 空文本表示未设置默认值，不转换合法的非空内容。
 * 日期默认值使用同一输入边界，具体合法性由保存校验负责。
 */
function handleDefault(id: string, value: unknown) {
  handlePatch(id, {
    defaultValue: typeof value === "string" && value !== "" ? value : null,
  });
}

/**
 * 数值控件清空时置空；显式类型判断保留 0。
 * 不在输入时裁剪范围，使用户可以先调整默认值再编辑最小/最大值。
 */
function handleNumber(
  id: string,
  field: "defaultValue" | "min" | "max",
  value: unknown,
) {
  handlePatch(id, { [field]: typeof value === "number" ? value : null });
}

/**
 * 清除布尔选择产生 null，false 不会被误认为未设置。
 * 字符串仅作为 Select 的 UI 值，不进入模板业务对象。
 */
function handleBoolean(id: string, value: unknown) {
  handlePatch(id, {
    defaultValue: value === "true" ? true : value === "false" ? false : null,
  });
}

/** Ant 开关兼容多种值类型，本模板仅接收真实布尔配置。 */
function handleRequired(id: string, value: unknown) {
  if (typeof value === "boolean") handlePatch(id, { required: value });
}

/** 多选仅属于枚举配置，切换时同步转换默认值形态，不改变其他属性。 */
function handleMultiple(id: string, value: unknown) {
  const property = props.properties.find((item) => item.id === id);
  if (property?.type === "enum" && typeof value === "boolean")
    handleChange(changeEnumMultiple(property, value));
}

/**
 * 切换属性类型由模型统一清理专属字段，防止旧约束混入保存。
 * 下拉值先匹配已支持的类型，不把控件宽泛类型断言为业务类型。
 */
function handleType(id: string, value: unknown) {
  const type = propertyTypes.find((item) => item === value);
  const property = props.properties.find((item) => item.id === id);
  if (type && property) handleChange(changePropertyType(property, type));
}

/** 从表格底部追加属性并展开新项；其他项的配置和只读字段保持不变。 */
function handleAdd() {
  if (props.disabled) return;
  const property = createProperty();
  expandedId.value = property.id;
  emit("update:properties", [...props.properties, property]);
}

/**
 * 属性删除只更新草稿，不向服务端发送独立属性请求。
 * 同步释放该属性折叠状态，避免已删除 ID 长期滞留在当前视图。
 */
function handleRemove(id: string) {
  if (props.disabled) return;
  emit(
    "update:properties",
    props.properties.filter((item) => item.id !== id),
  );
  if (expandedId.value === id) expandedId.value = undefined;
}

/**
 * 最多展开一项，再点当前项全部收起；配置保留在原草稿，展开时无需重建。
 * 保存期间仍可查看其他属性，但不能修改其配置内容。
 */
function handleToggle(id: string) {
  expandedId.value = expandedId.value === id ? undefined : id;
}

// 保存定位到首个错误时仅展开目标项；首次挂载也能定位跨标签切换后的错误。
// 等待 DOM 更新后再查找，避免滚动到折叠内容或上一标签的节点。
// 下一轮定位或卸载会取消尚未完成的滚动，无额外全局监听需要清理。
watch(
  () => props.errorPropertyId,
  async (id, _previous, onCleanup) => {
    let cancelled = false;
    onCleanup(() => {
      cancelled = true;
    });
    if (!id) return;
    expandedId.value = id;
    await nextTick();
    if (cancelled) return;
    const target = [
      ...(root.value?.querySelectorAll<HTMLElement>("[data-property-id]") ??
        []),
    ].find((element) => element.dataset.propertyId === id);
    target?.scrollIntoView?.({ block: "center", behavior: "smooth" });
  },
  { immediate: true },
);
</script>

<template>
  <section ref="root" class="property-editor">
    <div class="items-center flex-wrap gap-8 m-b-16">
      <h3 class="m-0">{{ titleText }}</h3>
      <span class="pe-description font-xs">{{ descriptionText }}</span>
    </div>
    <div class="pe-table">
      <div class="pe-table-content">
        <!-- 空列表同样展示表头，初始化时即可见各列含义。 -->
        <div
          class="pe-header pe-row font-base font-bold gap-16 pd-y-12 pd-x-20"
        >
          <span>{{ t("labelTemplate.editor.property.name") }}</span>
          <span>{{ t("labelTemplate.editor.property.type") }}</span>
          <span>{{ t("labelTemplate.editor.property.required") }}</span>
          <span>{{ t("labelTemplate.editor.property.multiple") }}</span>
          <span>{{ t("labelTemplate.editor.property.actions") }}</span>
        </div>
        <div
          v-for="row in rows"
          :key="row.property.id"
          :data-property-id="row.property.id"
          class="pe-item"
        >
          <div class="pe-row gap-16 pd-20">
            <Input
              :value="row.property.name"
              :disabled="disabled"
              :status="row.status"
              :placeholder="t('labelTemplate.editor.property.namePlaceholder')"
              :aria-label="t('labelTemplate.editor.property.name')"
              @update:value="handlePatch(row.property.id, { name: $event })"
            />
            <Select
              :value="row.property.type"
              :options="typeOptions"
              :disabled="disabled"
              :aria-label="t('labelTemplate.editor.property.type')"
              @update:value="handleType(row.property.id, $event)"
            />
            <label class="items-center gap-8">
              <Switch
                :checked="row.property.required"
                :disabled="disabled"
                :aria-label="t('labelTemplate.editor.property.required')"
                @update:checked="handleRequired(row.property.id, $event)"
              />
              <span>{{ row.requiredLabel }}</span>
            </label>
            <div>
              <label
                v-if="row.property.type === 'enum'"
                class="items-center gap-8"
              >
                <Switch
                  :checked="row.property.multiple ?? false"
                  :disabled="disabled"
                  :aria-label="t('labelTemplate.editor.property.multiple')"
                  :title="t('labelTemplate.editor.property.multipleHint')"
                  @update:checked="handleMultiple(row.property.id, $event)"
                />
                <span>{{ row.multipleLabel }}</span>
              </label>
            </div>
            <div class="items-center gap-8">
              <Button
                type="text"
                danger
                :disabled="disabled"
                :title="t('labelTemplate.editor.property.remove')"
                :aria-label="t('labelTemplate.editor.property.remove')"
                @click="handleRemove(row.property.id)"
              >
                <template #icon><DeleteOutlined /></template>
              </Button>
              <Button
                type="text"
                :aria-expanded="row.expanded"
                :aria-label="
                  row.expanded
                    ? t('labelTemplate.editor.property.collapse')
                    : t('labelTemplate.editor.property.expand')
                "
                @click="handleToggle(row.property.id)"
              >
                <template #icon
                  ><DownOutlined v-if="row.expanded" /><RightOutlined v-else
                /></template>
              </Button>
            </div>
          </div>
          <!-- 折叠仅隐藏控件；readonly 与既有 JSON 默认值保留在父草稿中。 -->
          <div v-show="row.expanded" class="pe-config pd-20">
            <EnumOptionsEditor
              v-if="row.property.type === 'enum'"
              :property="row.property"
              :disabled="disabled"
              @change="handleChange"
            />
            <p
              v-else-if="row.property.type === 'json'"
              class="pe-description m-0"
            >
              {{ t("labelTemplate.editor.property.jsonDescription") }}
            </p>
            <template v-else>
              <label
                v-if="row.property.type !== 'number'"
                class="pe-default items-center gap-12"
              >
                <span class="pe-field-title font-xs">{{
                  t("labelTemplate.editor.property.defaultValue")
                }}</span>
                <DatePicker
                  v-if="row.property.type === 'date'"
                  :value="row.textDefault"
                  :disabled="disabled"
                  class="pe-control"
                  value-format="YYYY-MM-DD"
                  :placeholder="
                    t('labelTemplate.editor.property.defaultPlaceholder')
                  "
                  @update:value="handleDefault(row.property.id, $event)"
                />
                <Select
                  v-else-if="row.property.type === 'boolean'"
                  :value="row.booleanDefault"
                  :disabled="disabled"
                  class="pe-control"
                  allow-clear
                  :options="booleanOptions"
                  :placeholder="
                    t('labelTemplate.editor.property.defaultPlaceholder')
                  "
                  @update:value="handleBoolean(row.property.id, $event)"
                />
                <Input
                  v-else
                  :value="row.textDefault"
                  :disabled="disabled"
                  class="pe-control"
                  :placeholder="
                    t('labelTemplate.editor.property.defaultPlaceholder')
                  "
                  @update:value="handleDefault(row.property.id, $event)"
                />
              </label>
              <!-- 数值四项靠左紧凑排列，标题与输入框同行，小屏沿用属性表格内部滚动。 -->
              <div
                v-if="row.property.type === 'number'"
                class="pe-number-fields gap-12"
              >
                <label class="items-center gap-8">
                  <span class="pe-field-title font-xs">{{
                    t("labelTemplate.editor.property.defaultValue")
                  }}</span>
                  <InputNumber
                    :value="row.numberDefault"
                    class="w-full"
                    :disabled="disabled"
                    :placeholder="
                      t('labelTemplate.editor.property.defaultPlaceholder')
                    "
                    @update:value="
                      handleNumber(row.property.id, 'defaultValue', $event)
                    "
                  />
                </label>
                <label class="items-center gap-8">
                  <span class="pe-field-title font-xs">{{
                    t("labelTemplate.editor.property.min")
                  }}</span>
                  <InputNumber
                    :value="row.numberMin"
                    :disabled="disabled"
                    class="w-full"
                    :placeholder="t('labelTemplate.editor.property.min')"
                    @update:value="handleNumber(row.property.id, 'min', $event)"
                  />
                </label>
                <label class="items-center gap-8">
                  <span class="pe-field-title font-xs">{{
                    t("labelTemplate.editor.property.max")
                  }}</span>
                  <InputNumber
                    :value="row.numberMax"
                    :disabled="disabled"
                    class="w-full"
                    :placeholder="t('labelTemplate.editor.property.max')"
                    @update:value="handleNumber(row.property.id, 'max', $event)"
                  />
                </label>
                <label class="items-center gap-8">
                  <span class="pe-field-title font-xs">{{
                    t("labelTemplate.editor.property.unit")
                  }}</span>
                  <Input
                    :value="row.property.unit"
                    :disabled="disabled"
                    :placeholder="
                      t('labelTemplate.editor.property.unitPlaceholder')
                    "
                    @update:value="
                      handlePatch(row.property.id, { unit: $event })
                    "
                  />
                </label>
              </div>
            </template>
          </div>
        </div>
        <Button
          class="pe-add w-full"
          type="text"
          :disabled="disabled"
          :aria-label="t('labelTemplate.editor.property.add')"
          @click="handleAdd"
        >
          <template #icon><PlusOutlined /></template
          >{{ t("labelTemplate.editor.property.add") }}
        </Button>
      </div>
    </div>
  </section>
</template>

<style scoped>
.property-editor {
  min-width: 0;
}
.pe-description {
  color: var(--dm-text-3);
}
.pe-header {
  color: var(--dm-text);
}
.pe-field-title {
  color: var(--dm-text-2);
}
.pe-table {
  overflow-x: auto;
  border: 1px solid var(--dm-border-2);
  border-radius: 8px;
}
/* 小窗口在表格内部滚动，保留名称、开关和操作的可用宽度。 */
.pe-table-content {
  min-width: 716px;
}
.pe-row {
  display: grid;
  grid-template-columns:
    minmax(160px, 400px) minmax(120px, 240px) minmax(80px, 1fr)
    minmax(80px, 1fr) 72px;
  align-items: center;
}
.pe-header,
.pe-config {
  background: var(--dm-fill-4);
}
.pe-config,
.pe-item {
  border-top: 1px solid var(--dm-border-2);
}
.pe-item {
  scroll-margin: 24px;
}
.pe-field-title {
  flex-shrink: 0;
}
.pe-control {
  width: 400px;
  max-width: 100%;
}
.pe-default {
  max-width: 100%;
}
.pe-number-fields {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 180px));
}
.pe-number-fields > label {
  min-width: 0;
}
.pe-number-fields :deep(.ant-input-number),
.pe-number-fields :deep(.ant-input) {
  min-width: 0;
}
.pe-add {
  height: 40px;
  border-top: 1px dashed var(--dm-border-2);
  border-radius: 0;
}
</style>
