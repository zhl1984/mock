<script setup lang="ts">
import { Tag } from "ant-design-vue";
import { useI18n } from "vue-i18n";
import type { OverviewSectionItem } from "../types";

defineProps<{
  /** 卡片序号，从 1 开始，渲染为标题前缀。 */
  index: number;
  /** 已国际化的卡片标题。 */
  title: string;
  /** 卡片内字段列表，顺序即展示顺序。 */
  items: OverviewSectionItem[];
}>();

const { t } = useI18n();

/** 开关类字段开启时复用列表绿色状态标签，关闭时不带主题色。 */
function getEnabledClass(item: OverviewSectionItem) {
  return item.enabled ? "dm-tag-3" : "";
}

/** 返回开关字段对应的「已开启/未开启」文案。 */
function getEnabledText(item: OverviewSectionItem) {
  return item.enabled
    ? t("projectManagement.iteration.enabled")
    : t("projectManagement.iteration.disabled");
}
</script>

<template>
  <section class="overview-section">
    <h2 class="os-title font-md m-b-24">
      <span class="os-index">{{ index }}.</span>{{ title }}
    </h2>
    <div class="os-fields">
      <div v-for="item in items" :key="item.key" class="os-field">
        <span class="os-label font-sm">{{ item.label }}</span>
        <!-- 开关类字段渲染为状态标签，其余渲染为文本值与可选次要说明。 -->
        <Tag v-if="item.enabled !== undefined" :class="getEnabledClass(item)">{{
          getEnabledText(item)
        }}</Tag>
        <span v-else class="os-value font-base">
          {{ item.text }}
          <span v-if="item.note" class="os-note">{{ item.note }}</span>
        </span>
      </div>
    </div>
  </section>
</template>

<style scoped>
/* 卡片为白色容器块，颜色与圆角全部使用主题令牌以适配深浅主题。 */
.overview-section {
  box-sizing: border-box;
  padding: 20px 24px;
  border-radius: 8px;
  background: var(--dm-bg-container);
}

.os-title {
  color: var(--dm-text);
  font-weight: 600;
}

.os-index {
  margin-right: 4px;
}

/* 字段横向排布，列间距与数据集详情页保持一致的 48px。 */
.os-fields {
  display: flex;
  flex-direction: column;
  flex-wrap: wrap;
  gap: 16px 48px;
}

.os-field {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
  min-width: 0;
}

.os-label {
  color: var(--dm-text-3);
}

.os-value {
  min-width: 0;
  color: var(--dm-text);
  overflow-wrap: anywhere;
}

/* 次要说明与主值同行展示，使用辅助色弱化层级。 */
.os-note {
  margin-left: 12px;
  color: var(--dm-text-3);
}
</style>
