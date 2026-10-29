<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { DeleteOutlined, PlusOutlined } from "@ant-design/icons-vue";
import type { LabelAttribute } from "@/api/label";
import type { RuleLogic, RuleOperator } from "@/api/rule";
import {
  resetConditionItem,
  type ConditionFormGroup,
  type ConditionValueModel,
} from "./rule-condition-panel";

const props = defineProps<{
  modelValue: ConditionFormGroup;
  properties: LabelAttribute[];
  variant: "while" | "then";
  disabled?: boolean;
  invalid?: boolean;
}>();
const emit = defineEmits<{
  "update:modelValue": [value: ConditionFormGroup];
}>();
const { t } = useI18n();
const group = computed({
  get: () => props.modelValue,
  set: (value) => emit("update:modelValue", value),
});
const operators: RuleOperator[] = [
  "EQUALS",
  "NOT_EQUALS",
  "IN",
  "NOT_IN",
  "GREATER_THAN",
  "LESS_THAN",
];
const logics: RuleLogic[] = ["AND", "OR"];
/** 运算符必须能由当前类型的控件表达，避免填完单值却因数组协议无法保存。 */
function propertyOperators(id?: string | number): RuleOperator[] {
  const type = props.properties.find((property) => property.id === id)?.config
    .valueType;
  if (type === "NUMBER" || type === "DATE")
    return operators.filter(
      (operator) => operator !== "IN" && operator !== "NOT_IN",
    );
  if (type === "JSON") return ["EQUALS", "NOT_EQUALS"];
  return operators.filter(
    (operator) => operator !== "GREATER_THAN" && operator !== "LESS_THAN",
  );
}
const conditionKeyword = computed(() =>
  props.variant === "while" ? "IF" : "THEN",
);
// 两个条件区独立保留最后一条，只读时始终禁止删除。
const deleteDisabled = computed(
  () => props.disabled || group.value.conditions.length <= 1,
);
const isMultiple = (operator: RuleOperator) =>
  operator === "IN" || operator === "NOT_IN";
const getProperty = (id?: string | number) =>
  props.properties.find((item) => item.id === id);
function updateGroup(next: Partial<ConditionFormGroup>): void {
  group.value = { ...group.value, ...next };
}
function addItem(): void {
  updateGroup({
    conditions: [...group.value.conditions, resetConditionItem()],
  });
}
/** 删除指定条件，保留最后一条并保护只读数据。 */
function removeItem(index: number): void {
  // 同时保护事件处理入口，避免程序触发事件绕过按钮禁用状态。
  if (deleteDisabled.value) return;
  updateGroup({
    conditions: group.value.conditions.filter(
      (_, itemIndex) => itemIndex !== index,
    ),
  });
}
function changeProperty(index: number, id: string | number): void {
  const conditions = [...group.value.conditions];
  const property = getProperty(id);
  conditions[index] = resetConditionItem(id, property?.config.valueType);
  updateGroup({ conditions });
}
function changeOperator(index: number, operator: RuleOperator): void {
  const conditions = [...group.value.conditions];
  const item = conditions[index]!;
  conditions[index] = {
    ...item,
    operator,
    valueModel: item.valueModel
      ? { ...item.valueModel, value: undefined }
      : undefined,
  };
  updateGroup({ conditions });
}
function changeValue(index: number, valueModel: ConditionValueModel): void {
  const conditions = [...group.value.conditions];
  conditions[index] = { ...conditions[index]!, valueModel };
  updateGroup({ conditions });
}

/** 更新文本或 JSON 条件值，保持当前属性类型不被输入事件改写。 */
function handleTextValueChange(index: number, event: Event): void {
  const item = group.value.conditions[index];
  const property = getProperty(item?.labelAttributeId);
  const value = (event.target as HTMLInputElement).value;
  changeValue(index, {
    kind: property?.config.valueType === "JSON" ? "json" : "text",
    value,
  });
}

/** 将接口枚举原始值转换为 Select 可使用的选项。 */
function getEnumOptions(id?: string | number) {
  return getProperty(id)?.config.constraint.options ?? [];
}
/** 集合比较维持原语义，枚举自身允许多选时等值比较也使用多选控件。 */
function enumMode(
  item: ConditionFormGroup["conditions"][number],
): "multiple" | undefined {
  return isMultiple(item.operator) ||
    getProperty(item.labelAttributeId)?.optionsMultiple === true
    ? "multiple"
    : undefined;
}
</script>

<template>
  <section
    :class="[
      'rule-condition-panel',
      `rcp--${variant}`,
      { 'rcp--invalid': invalid },
    ]"
  >
    <div class="rcp-header flex-between items-center gap-12">
      <h3 class="font-base flex items-center gap-6">
        <span class="rcp-keyword">{{ conditionKeyword }}</span>
        <span>{{
          t(`ruleCenter.modal.conditionPanel.titles.${variant}`)
        }}</span>
      </h3>
      <div class="rcp-satisfaction flex items-center gap-8">
        <span>{{ t("ruleCenter.modal.conditionPanel.satisfaction") }}</span>
        <a-select
          :value="group.logic"
          :disabled="disabled"
          class="rcp-logic"
          :aria-label="t('ruleCenter.modal.conditionPanel.satisfaction')"
          @change="(value) => updateGroup({ logic: value as RuleLogic })"
        >
          <a-select-option v-for="item in logics" :key="item" :value="item">{{
            t(`ruleCenter.modal.conditionPanel.logic.${item}`)
          }}</a-select-option>
        </a-select>
      </div>
    </div>
    <div class="rcp-card">
      <div class="rcp-list">
        <div class="rcp-columns">
          <div>{{ t("ruleCenter.modal.conditionPanel.columns.property") }}</div>
          <div>{{ t("ruleCenter.modal.conditionPanel.columns.operator") }}</div>
          <div>{{ t("ruleCenter.modal.conditionPanel.columns.value") }}</div>
          <div>{{ t("ruleCenter.modal.conditionPanel.columns.actions") }}</div>
        </div>
        <div class="rcp-items">
          <div
            v-for="(item, index) in group.conditions"
            :key="index"
            class="rcp-item"
          >
            <div class="rcp-cell">
              <a-select
                :value="item.labelAttributeId"
                :disabled="disabled"
                :placeholder="
                  t('ruleCenter.modal.conditionPanel.placeholders.property')
                "
                @change="
                  (value) => changeProperty(index, value as string | number)
                "
              >
                <a-select-option
                  v-for="property in properties"
                  :key="property.id"
                  :value="property.id"
                  >{{ property.attributeName }}</a-select-option
                >
              </a-select>
            </div>
            <div class="rcp-cell">
              <a-select
                :value="item.operator"
                :disabled="disabled"
                @change="
                  (value) => changeOperator(index, value as RuleOperator)
                "
              >
                <a-select-option
                  v-for="operator in propertyOperators(item.labelAttributeId)"
                  :key="operator"
                  :value="operator"
                  >{{
                    t(`ruleCenter.modal.conditionPanel.operators.${operator}`)
                  }}</a-select-option
                >
              </a-select>
            </div>
            <div class="rcp-cell">
              <template v-if="item.valueModel">
                <a-input-number
                  v-if="item.valueModel.kind === 'number'"
                  class="w-full"
                  :value="item.valueModel.value"
                  :disabled="disabled"
                  :placeholder="
                    t('ruleCenter.modal.conditionPanel.placeholders.number')
                  "
                  @change="
                    (value) =>
                      changeValue(index, {
                        kind: 'number',
                        value: typeof value === 'number' ? value : undefined,
                      })
                  "
                />
                <a-date-picker
                  v-else-if="item.valueModel.kind === 'date'"
                  class="w-full"
                  value-format="YYYY-MM-DD"
                  :value="item.valueModel.value"
                  :disabled="disabled"
                  :placeholder="
                    t('ruleCenter.modal.conditionPanel.placeholders.date')
                  "
                  @change="
                    (value) =>
                      changeValue(index, {
                        kind: 'date',
                        value: value as string | undefined,
                      })
                  "
                />
                <a-select
                  v-else-if="item.valueModel.kind === 'boolean'"
                  class="w-full"
                  :mode="isMultiple(item.operator) ? 'multiple' : undefined"
                  :value="item.valueModel.value"
                  :disabled="disabled"
                  :placeholder="
                    t('ruleCenter.modal.conditionPanel.placeholders.select')
                  "
                  @change="
                    (value) =>
                      changeValue(index, {
                        kind: 'boolean',
                        value: value as
                          | 'true'
                          | 'false'
                          | Array<'true' | 'false'>
                          | undefined,
                      })
                  "
                >
                  <a-select-option value="true">{{
                    t("ruleCenter.modal.conditionPanel.boolean.true")
                  }}</a-select-option
                  ><a-select-option value="false">{{
                    t("ruleCenter.modal.conditionPanel.boolean.false")
                  }}</a-select-option>
                </a-select>
                <a-select
                  v-else-if="item.valueModel.kind === 'enum'"
                  :key="enumMode(item) ?? 'single'"
                  class="w-full"
                  :mode="enumMode(item)"
                  :value="item.valueModel.value"
                  :disabled="disabled"
                  :placeholder="
                    t('ruleCenter.modal.conditionPanel.placeholders.select')
                  "
                  @change="
                    (value) =>
                      changeValue(index, {
                        kind: 'enum',
                        value: value as
                          | string
                          | number
                          | Array<string | number>
                          | undefined,
                      })
                  "
                >
                  <a-select-option
                    v-for="option in getEnumOptions(item.labelAttributeId)"
                    :key="String(option.value)"
                    :value="option.value"
                    >{{ option.label || option.value }}</a-select-option
                  >
                </a-select>
                <a-select
                  v-else-if="isMultiple(item.operator)"
                  mode="tags"
                  class="w-full"
                  :value="
                    item.valueModel.kind === 'text' &&
                    Array.isArray(item.valueModel.value)
                      ? item.valueModel.value
                      : undefined
                  "
                  :disabled="disabled"
                  :placeholder="
                    t('ruleCenter.modal.conditionPanel.placeholders.input')
                  "
                  @change="
                    (value) =>
                      changeValue(index, {
                        kind: 'text',
                        value: value as string[],
                      })
                  "
                ></a-select>
                <a-input
                  v-else
                  :value="
                    (item.valueModel.kind === 'text' ||
                      item.valueModel.kind === 'json') &&
                    !Array.isArray(item.valueModel.value)
                      ? item.valueModel.value
                      : undefined
                  "
                  :disabled="disabled"
                  :placeholder="
                    t('ruleCenter.modal.conditionPanel.placeholders.input')
                  "
                  @change="handleTextValueChange(index, $event)"
                />
              </template>
              <a-select
                v-else
                class="w-full"
                disabled
                :placeholder="
                  t(
                    'ruleCenter.modal.conditionPanel.placeholders.propertyRequired',
                  )
                "
              />
            </div>
            <div class="rcp-actions">
              <a-tooltip
                :title="t('ruleCenter.modal.conditionPanel.actions.delete')"
              >
                <a-button
                  class="rcp-delete"
                  type="text"
                  danger
                  :aria-label="
                    t('ruleCenter.modal.conditionPanel.actions.delete')
                  "
                  :disabled="deleteDisabled"
                  @click="removeItem(index)"
                >
                  <template #icon><DeleteOutlined /></template>
                </a-button>
              </a-tooltip>
            </div>
          </div>
        </div>
      </div>
      <a-button v-if="!disabled" block class="rcp-add" @click="addItem">
        <template #icon><PlusOutlined /></template>
        {{ t(`ruleCenter.modal.conditionPanel.actions.${variant}`) }}
      </a-button>
    </div>
  </section>
</template>

<style scoped lang="less">
.rule-condition-panel {
  box-sizing: border-box;
  width: 100%;
  min-height: 0;
  height: auto;
}
.rcp-card {
  overflow: hidden;
  border: 1px solid var(--dm-border);
  border-radius: 6px;
  background: var(--dm-bg-container);
}
.rcp--invalid .rcp-card {
  border-color: var(--dm-error);
}
.rcp-header {
  min-height: 38px;
  margin-bottom: 8px;
  box-sizing: border-box;
}
.rcp-header h3 {
  margin: 0;
  color: var(--dm-text);
  line-height: 22px;
}
.rcp-keyword {
  color: var(--dm-text);
}
.rcp-satisfaction {
  flex-shrink: 0;
  color: var(--dm-text);
}
.rcp-logic {
  width: 96px;
  flex: 0 0 96px;
  height: 38px;
}
.rcp-logic :deep(.ant-select-selector) {
  width: 96px;
  min-height: 38px;
  height: 38px;
  align-items: center;
  border-radius: 6px;
}
.rcp-list {
  overflow-x: auto;
}
.rcp-columns,
.rcp-item {
  box-sizing: border-box;
  min-width: 760px;
  display: grid;
  grid-template-columns:
    minmax(180px, 1.35fr) minmax(140px, 0.8fr) minmax(180px, 1.35fr)
    32px;
  column-gap: 32px;
  padding: 0 16px;
  align-items: center;
}
.rcp-columns {
  min-height: 48px;
  background: var(--dm-fill-4);
  color: var(--dm-text);
  font-weight: 600;
}
.rcp-columns > div {
  padding: 10px 0;
}
.rcp-item {
  border-top: 1px solid var(--dm-border-2);
}
.rcp-cell,
.rcp-actions {
  box-sizing: border-box;
  display: flex;
  min-width: 0;
  min-height: 78px;
  align-items: center;
  padding: 10px 0;
}
.rcp-cell :deep(.ant-select),
.rcp-cell :deep(.ant-input),
.rcp-cell :deep(.ant-input-number),
.rcp-cell :deep(.ant-picker) {
  width: 100%;
  min-height: 38px;
  border-radius: 6px;
}
.rcp-cell :deep(.ant-select-selector) {
  min-height: 38px;
  align-items: center;
  border-radius: 6px;
}
.rcp-cell :deep(.ant-select-single .ant-select-selector) {
  height: 38px;
}
.rcp-cell :deep(.ant-input-number-input) {
  height: 36px;
}
.rcp-actions {
  justify-content: center;
}
.rcp-delete.ant-btn {
  width: 32px;
  min-width: 32px;
  height: 32px;
}
.rcp-add.ant-btn {
  height: 40px;
  border-color: var(--dm-border);
  border-radius: 0;
  border-style: dashed;
  border-width: 1px 0 0;
}

@media (width <= 640px) {
  .rcp-header {
    flex-wrap: wrap;
  }
}
</style>
