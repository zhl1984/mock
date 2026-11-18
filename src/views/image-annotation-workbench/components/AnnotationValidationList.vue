<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import type { ImageValidationIssue } from "../validation";

const props = defineProps<{
  keyword: string;
  issues: ImageValidationIssue[];
}>();
const emit = defineEmits<{ select: [resultId: string] }>();
const { t } = useI18n();
// 异常由真实对象属性推导；搜索只改变可见列表，不改变总数。
const filteredIssues = computed(() => {
  const keyword = props.keyword.trim().toLowerCase();
  return props.issues.filter(
    (issue) =>
      !keyword ||
      `${issue.objectName} ${t(`imageAnnotationValidation.types.${issue.type}`)}`
        .toLowerCase()
        .includes(keyword),
  );
});
</script>

<template>
  <div class="annotation-validation-list" aria-live="polite">
    <a-empty
      v-if="!filteredIssues.length"
      :description="
        t(
          issues.length
            ? 'imageAnnotationValidation.empty'
            : 'imageAnnotationValidation.noIssues',
        )
      "
    />
    <template v-else>
      <article
        v-for="issue in filteredIssues"
        :key="issue.id"
        class="avl-card"
        role="button"
        tabindex="0"
        :data-result-id="issue.resultId"
        @click="emit('select', issue.resultId)"
        @keydown.enter.prevent="emit('select', issue.resultId)"
        @keydown.space.prevent="emit('select', issue.resultId)"
      >
        <div class="avl-header">
          <h3 class="avl-name font-base">{{ issue.objectName }}</h3>
          <span class="avl-status font-xs">{{
            t("imageAnnotationValidation.status")
          }}</span>
        </div>
        <p class="avl-message font-sm">
          {{ t(`imageAnnotationValidation.types.${issue.type}`) }}
        </p>
      </article>
    </template>
  </div>
</template>

<style scoped lang="less">
/* 与审核列表共用主题令牌、内边距、卡片边框和间距，不出现系统滚动条。 */
.annotation-validation-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 12px;
  border-top: 1px solid var(--avl-border, #20314a);
  scrollbar-width: none;
}
.annotation-validation-list::-webkit-scrollbar {
  display: none;
}
.avl-card {
  cursor: pointer;
  padding: 14px 12px;
  border: 1px solid var(--avl-border, #20314a);
  border-radius: 6px;
  background: var(--avl-background, #0b1220);
}
.avl-card:focus-visible {
  outline: 2px solid #1677ff;
  outline-offset: 2px;
}
.avl-card + .avl-card {
  margin-top: 12px;
}
.avl-header {
  display: flex;
  align-items: center;
  gap: 8px;
}
/* 沿用“必须修改”胶囊的红色描边和尺寸，名称换行时保留右侧空间。 */
.avl-status {
  display: inline-flex;
  flex-shrink: 0;
  margin-left: auto;
  padding: 4px 10px;
  border: 1px solid currentColor;
  border-radius: 999px;
  color: #f06b6b;
  line-height: 1.2;
}
.avl-name {
  min-width: 0;
  margin: 0;
  color: var(--avl-text, #dce6f5);
  font-weight: 600;
  overflow-wrap: anywhere;
}
.avl-message {
  margin: 8px 0 0;
  color: var(--avl-text-secondary, #b7c4d7);
  line-height: 1.7;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.annotation-validation-list :deep(.ant-empty-description) {
  color: var(--avl-text-muted, #8798b1);
}
</style>
