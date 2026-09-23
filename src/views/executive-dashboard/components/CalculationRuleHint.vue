<script setup lang="ts">
import { InfoCircleOutlined } from "@ant-design/icons-vue";
import { useI18n } from "vue-i18n";

defineProps<{
  /** 当前统计项对应的计算口径。 */
  rule: string;
}>();

const { t } = useI18n();
</script>

<template>
  <a-tooltip :title="rule">
    <span
      class="calculation-rule-hint"
      :aria-label="t('operatorDashboard.calculationRules.ariaLabel')"
    >
      <InfoCircleOutlined />
    </span>
  </a-tooltip>
</template>

<style scoped>
.calculation-rule-hint {
  display: inline-flex;
  align-items: center;
  color: var(--dm-text-3);
  cursor: help;
  font-size: 14px;
  line-height: 1;
}
</style>
