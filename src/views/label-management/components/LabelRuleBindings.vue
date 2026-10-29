<script setup lang="ts">
import { computed, onMounted, ref, shallowRef } from "vue";
import { useI18n } from "vue-i18n";
import type { RuleListItem } from "@/api/rule";
import { loadBindingRules, type LabelRuleBinding } from "../rule-bindings";
/**
 * 仅渲染父层提供的自定义标签，不自行推断全局或具身作用域。
 * 配置内容仍属于模版草稿，组件读取规则但不直接持久化模版。
 */
const props = withDefaults(
  defineProps<{
    labels: { id: string; displayName: string }[];
    modelValue?: LabelRuleBinding[];
    readonly?: boolean;
  }>(),
  { modelValue: () => [], readonly: false },
);
const emit = defineEmits<{
  "update:modelValue": [value: LabelRuleBinding[]];
}>();
const { t } = useI18n();
const rules = shallowRef<RuleListItem[]>([]);
const loading = ref(false),
  failed = ref(false);
// 已失效项保留ID并展示说明，不能因为规则列表改名或删除而悄悄换绑。
const rows = computed(() =>
  props.labels.map((label) => {
    const binding = props.modelValue.find((row) => row.labelId === label.id);
    const ids = binding?.ruleIds ?? [];
    const options = rules.value.map((rule) => ({
      value: rule.id,
      label: rule.ruleName,
    }));
    const missing = ids.filter(
      (id) => !rules.value.some((rule) => rule.id === id),
    );
    return {
      ...label,
      enabled: binding?.enabled ?? false,
      ruleIds: ids,
      options: [
        ...options,
        ...missing.map((id) => ({
          value: id,
          label: t("genericRules.bindings.unavailable", { id }),
          disabled: true,
        })),
      ],
      switchLabel: `${label.displayName} ${t("genericRules.bindings.enabled")}`,
      selectLabel: `${label.displayName} ${t("genericRules.bindings.select")}`,
      change: (value: unknown) => handleSelect(label.id, value),
      toggle: (value: unknown) => handleToggle(label.id, value),
    };
  }),
);

/**
 * 每次进入读取规则管理同一API，名称变更在此展示最新值。
 * 失败与空集合分别展示，重试不清空已保存的ID。
 * 不提供独立假选项，也不把读取失败当作规则被删除。
 */
async function loadRules(): Promise<void> {
  loading.value = true;
  failed.value = false;
  try {
    rules.value = await loadBindingRules();
  } catch {
    failed.value = true;
  } finally {
    loading.value = false;
  }
}
/**
 * 发出完整的新绑定集合，由父层负责确认保存或取消。
 * 标签名称仅展示，定位始终使用标签ID，不受重命名影响。
 * 关闭开关只改enabled，不能顺手清除用户的ruleIds。
 */
function change(labelId: string, patch: Partial<LabelRuleBinding>): void {
  if (props.readonly || loading.value || failed.value) return;
  const existing = props.modelValue.find((row) => row.labelId === labelId) ?? {
    labelId,
    enabled: false,
    ruleIds: [],
  };
  emit("update:modelValue", [
    ...props.modelValue.filter((row) => row.labelId !== labelId),
    { ...existing, ...patch },
  ]);
}
/** 只接受开关布尔值，保存前由父编辑器统一校验启用项。 */
function handleToggle(labelId: string, value: unknown): void {
  if (typeof value === "boolean") change(labelId, { enabled: value });
}
/**
 * 多选只能新增当前存在的ID，失效ID保留显示并允许移除。
 * 锁定、加载中或加载失败时拒绝事件，避免绕过控件禁用状态。
 * 同一标签去重，但不同标签允许引用同一规则。
 */
function handleSelect(labelId: string, value: unknown): void {
  const binding = props.modelValue.find((row) => row.labelId === labelId);
  if (!binding?.enabled || !Array.isArray(value)) return;
  const validIds = new Set([
    ...rules.value.map((rule) => rule.id),
    ...binding.ruleIds,
  ]);
  if (value.every((id: unknown) => typeof id === "number" && validIds.has(id)))
    change(labelId, { ruleIds: [...new Set(value as number[])] });
}
onMounted(loadRules);
</script>
<template>
  <section class="label-rule-bindings">
    <h2 class="font-md m-0 m-b-16">{{ t("genericRules.bindings.title") }}</h2>
    <a-alert
      v-if="failed"
      type="error"
      :message="t('genericRules.bindings.failed')"
      show-icon
      class="m-b-16"
      ><template #action
        ><a-button @click="loadRules">{{
          t("genericRules.bindings.retry")
        }}</a-button></template
      ></a-alert
    >
    <a-spin :spinning="loading">
      <a-empty
        v-if="!labels.length"
        :description="t('genericRules.bindings.empty')"
      />
      <p
        v-else-if="!loading && !failed && !rules.length"
        class="lrb-muted font-base"
      >
        {{ t("genericRules.bindings.noRules") }}
      </p>
      <div
        v-for="row in rows"
        :key="row.id"
        class="lrb-row items-center gap-16 m-b-16"
        :data-rule-label="row.id"
      >
        <strong class="font-base lrb-name">{{ row.displayName }}</strong>
        <a-switch
          :checked="row.enabled"
          :disabled="readonly || loading || failed"
          :aria-label="row.switchLabel"
          @change="row.toggle"
        />
        <a-select
          mode="multiple"
          :value="row.ruleIds"
          :options="row.options"
          :disabled="readonly || !row.enabled || loading || failed"
          :aria-label="row.selectLabel"
          :placeholder="t('genericRules.bindings.select')"
          allow-clear
          show-search
          option-filter-prop="label"
          @change="row.change"
        />
      </div>
    </a-spin>
  </section>
</template>
<style scoped>
.label-rule-bindings {
  width: min(760px, 100%);
}
.lrb-row {
  display: grid;
  grid-template-columns: minmax(100px, 180px) 44px minmax(0, 1fr);
}
.lrb-name {
  overflow-wrap: anywhere;
  font-weight: 500;
}
.lrb-muted {
  color: var(--dm-text-3);
}
@media (max-width: 700px) {
  .lrb-row {
    grid-template-columns: minmax(0, 1fr) 44px;
  }
  .lrb-row :deep(.ant-select) {
    grid-column: 1 / -1;
  }
}
</style>
