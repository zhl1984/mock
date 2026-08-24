<script setup lang="ts">
import { reactive, ref } from "vue";
import { useI18n } from "vue-i18n";
import type { DmFilterConfig } from "../types";

const props = defineProps<{
  config: DmFilterConfig;
  selectedKeys?: unknown[];
  setSelectedKeys?: (keys: unknown[]) => void;
  confirm?: () => void;
  clearFilters?: () => void;
}>();
const { t } = useI18n();
const value = ref<unknown>(props.selectedKeys?.[0]);
const numberValue = reactive<{ min?: number; max?: number }>({});
const dateRangeValue = reactive<{ start?: string; end?: string }>({});
const strict = ref(props.config.strict ?? true);

/** 确认当前面板值并触发 a-table 原生过滤流程。 */
function getFilterValue(): unknown {
  if (props.config.type === "number")
    return { ...numberValue, strict: strict.value };
  if (props.config.type === "dateRange")
    return { ...dateRangeValue, strict: strict.value };
  return value.value;
}

/** 将面板值写入 a-table 的 selectedKeys 并确认过滤。 */
function handleConfirm() {
  const filterValue = getFilterValue();
  props.setSelectedKeys?.(
    filterValue === undefined || filterValue === "" ? [] : [filterValue],
  );
  props.confirm?.();
}
/** 清空当前列过滤条件。 */
function handleReset() {
  value.value = undefined;
  numberValue.min = undefined;
  numberValue.max = undefined;
  dateRangeValue.start = undefined;
  dateRangeValue.end = undefined;
  props.clearFilters?.();
  props.setSelectedKeys?.([]);
  props.confirm?.();
}
</script>

<template>
  <div class="dm-filter-dropdown">
    <a-input v-if="config.type === 'text'" v-model="value" allow-clear />
    <div v-else-if="config.type === 'number'" class="dm-filter-dropdown__range">
      <a-input-number v-model:value="numberValue.min" />
      <a-input-number v-model:value="numberValue.max" />
      <a-checkbox v-model:checked="strict">{{
        t("components.table.filter.includeBoundary")
      }}</a-checkbox>
    </div>
    <a-select
      v-else-if="config.type === 'enum'"
      v-model="value"
      :mode="config.multiple ? 'multiple' : undefined"
      allow-clear
    >
      <a-select-option
        v-for="option in config.options ?? []"
        :key="String(option.value)"
        :value="option.value"
        :disabled="option.disabled"
      >
        {{ option.label }}
      </a-select-option>
    </a-select>
    <a-date-picker v-else-if="config.type === 'date'" v-model="value" />
    <div v-else class="dm-filter-dropdown__range">
      <a-date-picker v-model:value="dateRangeValue.start" />
      <a-date-picker v-model:value="dateRangeValue.end" />
      <a-checkbox v-model:checked="strict">{{
        t("components.table.filter.includeBoundary")
      }}</a-checkbox>
    </div>
    <div class="dm-filter-dropdown__actions">
      <a-button size="small" @click="handleReset">{{
        t("common.reset")
      }}</a-button>
      <a-button type="primary" size="small" @click="handleConfirm">{{
        t("common.confirm")
      }}</a-button>
    </div>
  </div>
</template>
