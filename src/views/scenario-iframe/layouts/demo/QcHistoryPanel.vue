<template>
  <PublicQcHistory
    v-if="useTemplates"
    :items="items"
    @select="handlePublicSelect"
  />
  <DemoQcHistory v-else :items="DEMO_QUALITY_HISTORY" @select="handleSelect" />
</template>
<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { useRoute } from "vue-router";
import { useI18n } from "vue-i18n";

import { formatDateTime } from "@/utils/format";
import DemoQcHistory from "./templates/QcHistory.vue";
import PublicQcHistory from "../../templates/QcHistory.vue";
import { DEMO_QUALITY_HISTORY, createQualityHistory } from "./mock";
import {
  getQualityTargetDisplay,
  type QualityHistoryItem,
  type QualityHistoryRecord,
} from "../../templates/qualityComment";
import type { ScenarioLayoutMessageProps } from "../../type";
const props = defineProps<Partial<ScenarioLayoutMessageProps>>();
const emit = defineEmits<{
  (event: "quality-ready"): void;
  (
    event: "annotation-activate",
    payload: { annotationId: string | null },
  ): void;
  (
    event: "quality-view",
    payload: {
      qcId: string;
      annotationId: string;
      qcForm?: "templates" | "demo";
    },
  ): void;
}>();
const route = useRoute();
const { t } = useI18n();
const useTemplates = ref(route.query.qcForm === "templates");
// 样例由布局生成，公共模板不感知路由和 mock；展示字段也在这里生成。
const items = computed<QualityHistoryItem[]>(() =>
  createQualityHistory(
    typeof route.params?.itemId === "string" ? route.params.itemId : "",
  ).map((record) => ({
    record,
    createdAtDisplay: formatDateTime(record.createdAt),
    targetDisplay: getQualityTargetDisplay(record.target),
    severityDisplay: t(
      record.severity === "MUST_FIX"
        ? "scenarioQuality.mustFix"
        : "scenarioQuality.suggestion",
    ),
    severityColor: record.severity === "MUST_FIX" ? "red" : "gold",
    objectDeleted:
      record.target.scope === "OBJECT" && record.objectExists === false,
  })),
);
// 与编辑面板相同的选择消息，卸载时解除订阅。
const unregister = props.registerMessageHandler?.((message) => {
  if (message.source !== "scenario" || message.type !== "QC_FORM_SWITCH")
    return;
  const selection = (message.payload as { form?: unknown } | undefined)?.form;
  if (selection === "demo" || selection === "templates")
    useTemplates.value = selection === "templates";
});
onBeforeUnmount(() => unregister?.());
onMounted(() => emit("quality-ready"));

/** 保留原 Demo：标注意见只定位，样本意见打开只读详情。 */
function handleSelect(record: { qcId: string; annotationId: string }) {
  emit("annotation-activate", { annotationId: record.annotationId || null });
  if (!record.annotationId)
    emit("quality-view", {
      qcId: record.qcId,
      annotationId: record.annotationId,
      qcForm: "demo",
    });
}

/** 公共历史沿用现有出口；已删除对象不定位，但仍可查看完整意见。 */
function handlePublicSelect(record: QualityHistoryRecord) {
  const annotationId = record.objectExists === false ? "" : record.annotationId;
  emit("annotation-activate", { annotationId: annotationId || null });
  if (!annotationId)
    emit("quality-view", {
      qcId: record.qcId,
      annotationId,
      qcForm: "templates",
    });
}
</script>
