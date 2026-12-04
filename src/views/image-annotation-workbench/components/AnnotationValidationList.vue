<script setup lang="ts">
import { computed } from "vue";
import AnnotationPanelValidation from "./AnnotationPanelValidation.vue";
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
      `${issue.objectName} ${issue.fieldName ?? ""} ${t(`imageAnnotationValidation.types.${issue.type}`)}`
        .toLowerCase()
        .includes(keyword),
  );
});

const items = computed(() =>
  filteredIssues.value.map((issue) => ({
    id: issue.id,
    resultId: issue.resultId,
    name: issue.objectName,
    message: issue.fieldName
      ? t("imageAnnotationValidation.requiredField", { field: issue.fieldName })
      : t("imageAnnotationValidation.types." + issue.type),
  })),
);
</script>
<template>
  <AnnotationPanelValidation
    :items="items"
    :status="t('imageAnnotationValidation.status')"
    :empty-text="
      t(
        issues.length
          ? 'imageAnnotationValidation.empty'
          : 'imageAnnotationValidation.noIssues',
      )
    "
    @select="emit('select', $event)"
  />
</template>
