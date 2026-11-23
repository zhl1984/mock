<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { DeleteOutlined, PlusOutlined } from "@ant-design/icons-vue";
import type { LabelAttributeCandidate } from "@/api/label";
import type { RuleLogic, RuleOperator } from "@/api/rule";
import {
  getPropertyType,
  resetConditionItem,
  type ConditionFormGroup,
  type ConditionValueModel,
} from "./rule-condition-panel";

const props = defineProps<{
  modelValue: ConditionFormGroup;
  properties: LabelAttributeCandidate[];
  variant: "while" | "then";
  disabled?: boolean;
  invalid?: boolean;
}>();
const emit = defineEmits<{
  "update:modelValue": [value: ConditionFormGroup];
}>();
const { t } = useI18n();
// 保持父级条件模型的单一数据源，面板更新通过事件整体回传。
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
// IF 只用于展示，内部 variant 和提交协议继续沿用 while。
const displayVariant = computed(() =>
  props.variant === "while" ? "IF" : "THEN",
);
const isMultiple = (operator: RuleOperator) =>
  operator === "IN" || operator === "NOT_IN";
const getProperty = (id?: string | number) =>
  props.properties.find((item) => item.attributeId === id);
function updateGroup(next: Partial<ConditionFormGroup>): void {
  group.value = { ...group.value, ...next };
}
function addItem(): void {
  updateGroup({
    conditions: [...group.value.conditions, resetConditionItem()],
  });
}
function removeItem(index: number): void {
  updateGroup({
    conditions: group.value.conditions.filter(
      (_, itemIndex) => itemIndex !== index,
    ),
  });
}
function changeProperty(index: number, id: string | number): void {
  const conditions = [...group.value.conditions];
  const property = getProperty(id);
  conditions[index] = resetConditionItem(id, getPropertyType(property));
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
    kind: getPropertyType(property) === "JSON" ? "json" : "text",
    value,
  });
}

/** 将接口枚举原始值转换为 Select 可使用的选项。 */
function getEnumOptions(id?: string | number) {
  const options = getProperty(id)?.config?.constraint?.options ?? [];
  return options.flatMap((item) => {
    if (typeof item === "string") return [{ value: item, label: item }];
    return typeof item?.value === "string"
      ? [{ value: item.value, label: item.label ?? item.value }]
      : [];
  });
}
</script>

<template>
  <section class="rule-condition-panel" :class="{ 'rcp--invalid': invalid }">
    <div class="rcp-header flex-between items-center gap-12">
      <h3 class="rcp-heading font-base items-center gap-6">
        <span class="font-bold">{{ displayVariant }}</span>
        <span>{{
          t(`ruleCenter.modal.conditionPanel.titles.${variant}`)
        }}</span>
      </h3>
      <div class="items-center gap-8">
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
    <div class="rcp-table">
      <div class="rcp-columns rcp-grid">
        <span>{{ t("ruleCenter.modal.conditionPanel.columns.property") }}</span>
        <span>{{ t("ruleCenter.modal.conditionPanel.columns.operator") }}</span>
        <span>{{ t("ruleCenter.modal.conditionPanel.columns.value") }}</span>
        <span>{{ t("ruleCenter.modal.conditionPanel.columns.actions") }}</span>
      </div>
      <div class="rcp-items">
        <div
          v-for="(item, index) in group.conditions"
          :key="index"
          class="rcp-item rcp-grid"
        >
          <a-select
            :value="item.labelAttributeId"
            :disabled="disabled"
            :placeholder="
              t('ruleCenter.modal.conditionPanel.placeholders.property')
            "
            @change="(value) => changeProperty(index, value as string | number)"
          >
            <a-select-option
              v-for="property in properties"
              :key="property.attributeId"
              :value="property.attributeId"
              >{{ property.attributeName }}</a-select-option
            >
          </a-select>
          <a-select
            :value="item.operator"
            :disabled="disabled"
            @change="(value) => changeOperator(index, value as RuleOperator)"
          >
            <a-select-option
              v-for="operator in operators"
              :key="operator"
              :value="operator"
              >{{
                t(`ruleCenter.modal.conditionPanel.operators.${operator}`)
              }}</a-select-option
            >
          </a-select>
          <div class="rcp-value">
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
          <a-button
            :disabled="disabled"
            type="text"
            danger
            class="rcp-remove"
            :aria-label="t('ruleCenter.modal.conditionPanel.remove')"
            :title="t('ruleCenter.modal.conditionPanel.remove')"
            @click="removeItem(index)"
            ><template #icon><DeleteOutlined /></template
          ></a-button>
        </div>
      </div>
      <a-button v-if="!disabled" class="rcp-add" @click="addItem"
        ><PlusOutlined />{{
          t(`ruleCenter.modal.conditionPanel.actions.${variant}`)
        }}</a-button
      >
    </div>
  </section>
</template>

<style scoped lang="less">
.rule-condition-panel {
  min-width: 0;
}
.rcp-header {
  margin-bottom: 8px;
}
.rcp-heading {
  margin: 0;
  color: var(--dm-text);
  font-weight: 700;
}
.rcp-logic {
  width: 96px;
  flex-shrink: 0;
}
.rcp-table {
  overflow-x: auto;
  border: 1px solid var(--dm-border);
  border-radius: 6px;
  background: var(--dm-bg-container);
}
.rcp--invalid .rcp-table {
  border-color: var(--dm-error);
}
.rcp-grid {
  display: grid;
  grid-template-columns:
    minmax(0, 1.35fr) minmax(0, 0.8fr) minmax(0, 1.35fr)
    32px;
  gap: 32px;
  align-items: center;
  min-width: 600px;
  padding: 0 16px;
}
.rcp-columns {
  height: 48px;
  background: var(--dm-fill-4);
  font-weight: 600;
}
.rcp-item {
  min-height: 78px;
  padding-top: 10px;
  padding-bottom: 10px;
  border-top: 1px solid var(--dm-border-2);
}
.rcp-value {
  min-width: 0;
}
.rcp-remove {
  width: 32px;
  padding: 0;
}
.rcp-add {
  display: block;
  width: 100%;
  min-width: 600px;
  height: 40px;
  border: 0;
  border-top: 1px dashed var(--dm-border);
  border-radius: 0;
  box-shadow: none;
}
@media (width <= 600px) {
  .rcp-header {
    flex-wrap: wrap;
  }
}
</style>
