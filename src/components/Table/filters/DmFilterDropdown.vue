<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { DATE_FORMAT } from "@/constants/date";
import type { DmFilterConfig, DmFilterOption, FilterForm } from "../types";

const props = defineProps<{
  config: DmFilterConfig;
  selectedKeys?: unknown[];
  setSelectedKeys?: (keys: unknown[]) => void;
  confirm?: () => void;
  clearFilters?: () => void;
}>();
const { t } = useI18n();
const multiple = computed(() => props.config.multiple !== false);
const keyword = ref("");
// 搜索只过滤展示候选，隐藏选项的勾选状态仍保留在表单中。
const visibleOptions = computed(() => {
  const search = keyword.value.trim().toLocaleLowerCase();
  return (props.config.options ?? []).filter((option) =>
    option.label.toLocaleLowerCase().includes(search),
  );
});
const dropdownClass = computed(() => ({
  "dfd-enum": props.config.type === "enum",
}));
const defaultStrict = computed(() => props.config.strict ?? true);

/** 将已提交的筛选值转换为面板表单，空值时回退到筛选配置默认值。 */
function createForm(selectedKeys = props.selectedKeys): FilterForm {
  const selected = selectedKeys?.[0];
  const saved =
    selected && typeof selected === "object"
      ? (selected as Record<string, unknown>)
      : { value: selected };
  const numberValue = (value: unknown): number | undefined =>
    typeof value === "number" && !Number.isNaN(value) ? value : undefined;

  return {
    text: props.config.type === "text" ? String(saved.value ?? "") : undefined,
    enum:
      props.config.type === "enum"
        ? (selected as FilterForm["enum"])
        : undefined,
    date: props.config.type === "date" ? String(saved.value ?? "") : undefined,
    numberMin:
      props.config.type === "number" ? numberValue(saved.min) : undefined,
    numberMax:
      props.config.type === "number" ? numberValue(saved.max) : undefined,
    dateStart:
      props.config.type === "dateRange" ? String(saved.start ?? "") : undefined,
    dateEnd:
      props.config.type === "dateRange" ? String(saved.end ?? "") : undefined,
    strict:
      props.config.type === "number" || props.config.type === "dateRange"
        ? typeof saved.strict === "boolean"
          ? saved.strict
          : defaultStrict.value
        : undefined,
  };
}

const form = reactive<FilterForm>(createForm());
// 已提交条件从外部清空或更新时，同步回显，避免复用浮层残留旧选择。
watch(
  () => props.selectedKeys,
  () => Object.assign(form, createForm()),
  { deep: true },
);

/** 同时支持单值及数组回显，保留数字 0 等有效选项。 */
function isOptionChecked(option: DmFilterOption): boolean {
  return Array.isArray(form.enum)
    ? form.enum.some((value) => value === option.value)
    : form.enum !== undefined && form.enum === option.value;
}

/** 单选替换旧项，多选增删当前项；禁用或非基础值选项不参与修改。 */
function handleOptionChange(option: DmFilterOption) {
  const value = option.value;
  if (
    option.disabled ||
    (typeof value !== "string" && typeof value !== "number")
  )
    return;
  const checked = isOptionChecked(option);
  if (!multiple.value) {
    form.enum = checked ? undefined : value;
    return;
  }
  const selected = Array.isArray(form.enum)
    ? form.enum
    : form.enum === undefined
      ? []
      : [form.enum];
  form.enum = checked
    ? selected.filter((item) => item !== value)
    : [...selected, value];
}

/** 在 RangePicker 数组值与筛选表单的起止字段之间同步。 */
const dateRange = computed<[string, string] | undefined>({
  get: () =>
    form.dateStart || form.dateEnd
      ? ([form.dateStart ?? "", form.dateEnd ?? ""] as [string, string])
      : undefined,
  set: (value) => {
    form.dateStart = value?.[0] || undefined;
    form.dateEnd = value?.[1] || undefined;
  },
});

/** 确认当前面板值并触发 a-table 原生过滤流程。 */
function getFilterValue(): unknown {
  if (props.config.type === "number") {
    if (form.numberMin === undefined && form.numberMax === undefined)
      return undefined;
    return {
      min: form.numberMin,
      max: form.numberMax,
      strict: form.strict ?? defaultStrict.value,
    };
  }
  if (props.config.type === "dateRange") {
    if (!form.dateStart && !form.dateEnd) return undefined;
    return {
      start: form.dateStart,
      end: form.dateEnd,
      strict: form.strict ?? defaultStrict.value,
    };
  }
  if (props.config.type === "text") return form.text;
  if (props.config.type === "enum") return form.enum;
  return form.date;
}

/** 将面板值写入 a-table 的 selectedKeys 并确认过滤。 */
function handleConfirm() {
  const filterValue = getFilterValue();
  props.setSelectedKeys?.(
    filterValue === undefined ||
      filterValue === "" ||
      (Array.isArray(filterValue) && !filterValue.length)
      ? []
      : [filterValue],
  );
  props.confirm?.();
}
/** 仅清空面板草稿，保留搜索关键词；确定时才提交并关闭浮层。 */
function handleReset() {
  Object.assign(form, createForm([]));
}
</script>

<template>
  <div class="dm-filter-dropdown" :class="dropdownClass">
    <a-input
      v-if="config.type === 'text'"
      v-model:value="form.text"
      class="dfd-control"
      :placeholder="t('components.table.filter.textPlaceholder')"
      allow-clear
    />
    <div v-else-if="config.type === 'number'" class="dm-filter-dropdown__range">
      <div class="items-center">
        <a-input-number
          v-model:value="form.numberMin"
          class="dfd-range-control"
          :placeholder="t('components.table.filter.numberMinPlaceholder')"
        />
        <span class="m-x-8">~</span>
        <a-input-number
          v-model:value="form.numberMax"
          class="dfd-range-control"
          :placeholder="t('components.table.filter.numberMaxPlaceholder')"
        />
      </div>
      <div class="items-center m-t-10">
        <a-checkbox v-model:checked="form.strict">{{
          t("components.table.filter.includeBoundary")
        }}</a-checkbox>
      </div>
    </div>
    <div v-else-if="config.type === 'enum'">
      <a-input
        v-model:value="keyword"
        :placeholder="t('components.table.filter.enumSearchPlaceholder')"
        :aria-label="t('components.table.filter.enumSearchPlaceholder')"
        allow-clear
      />
      <div class="dfd-options flex-column m-t-8">
        <a-checkbox
          v-for="option in visibleOptions"
          :key="String(option.value)"
          class="dfd-option"
          :checked="isOptionChecked(option)"
          :disabled="option.disabled"
          @change="handleOptionChange(option)"
        >
          {{ option.label }}
        </a-checkbox>
        <div v-if="!visibleOptions.length" class="dfd-empty pd-16 text-center">
          {{ t("components.table.empty") }}
        </div>
      </div>
    </div>
    <a-date-picker
      v-else-if="config.type === 'date'"
      v-model:value="form.date"
      class="dfd-date-control"
      :value-format="DATE_FORMAT"
      :placeholder="t('components.table.filter.datePlaceholder')"
    />
    <div v-else class="dm-filter-dropdown__range">
      <div class="items-center">
        <a-range-picker
          v-model:value="dateRange"
          class="dfd-date-range-control"
          :value-format="DATE_FORMAT"
          :placeholder="[
            t('components.table.filter.dateStartPlaceholder'),
            t('components.table.filter.dateEndPlaceholder'),
          ]"
        />
      </div>
      <div class="items-center m-t-10">
        <a-checkbox v-model:checked="form.strict">{{
          t("components.table.filter.includeBoundary")
        }}</a-checkbox>
      </div>
    </div>
    <div class="dm-filter-dropdown__actions">
      <a-button
        :type="config.type === 'enum' ? 'link' : 'default'"
        size="small"
        @click="handleReset"
        >{{ t("common.reset") }}</a-button
      >
      <a-button type="primary" size="small" @click="handleConfirm">{{
        t("common.confirm")
      }}</a-button>
    </div>
  </div>
</template>

<style lang="less" scoped>
.dm-filter-dropdown {
  padding: 16px 10px 10px 10px;
}
.dm-filter-dropdown__actions {
  margin-top: 12px;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 12px;
}
.dfd-control {
  width: 200px;
}
.dfd-enum {
  width: 240px;
  box-sizing: border-box;
  padding: 8px;
}
.dfd-options {
  max-height: 240px;
  overflow-y: auto;
}
.dfd-option {
  margin-inline-start: 0;
  padding: 6px 8px;
  overflow-wrap: anywhere;
}
.dfd-empty {
  color: var(--dm-text-3);
}
.dfd-enum .dm-filter-dropdown__actions {
  justify-content: space-between;
  margin: 8px -8px -8px;
  padding: 8px;
  border-top: 1px solid var(--dm-border-2);
}
.dfd-range-control {
  width: 100px;
}
.dfd-date-control {
  width: 120px;
}
.dfd-date-range-control {
  width: 240px;
}
</style>
