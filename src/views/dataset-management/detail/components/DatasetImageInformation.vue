<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import type { DatasetSample } from "@/api/dataset";
import { formatDateTime } from "@/utils/format";

const props = defineProps<{
  sample: DatasetSample;
  width?: number;
  height?: number;
  datasetName?: string;
}>();
const { t } = useI18n();
const vectorKeys = {
  ready: "generated",
  running: "running",
  failed: "sampleVectorFailed",
  none: "notGenerated",
} as const;
/** 只展示来源明确的样本元信息，未知值不由数据集或下载URL猜测。 */
const fields = computed(() => [
  {
    label: t("semanticSearch.imageName"),
    value: props.sample.name?.trim() || "--",
  },
  {
    label: t("semanticSearch.filePath"),
    value: props.sample.filePath?.trim() || "--",
  },
  {
    label: t("semanticSearch.resolution"),
    value:
      props.width && props.height ? `${props.width} × ${props.height}` : "--",
  },
  {
    label: t("semanticSearch.ingestedAt"),
    value: formatDateTime(props.sample.ingestedAt),
  },
  {
    label: t("semanticSearch.sampleVector"),
    value: props.sample.vectorState
      ? t(`semanticSearch.${vectorKeys[props.sample.vectorState]}`)
      : "--",
  },
  {
    label: t("semanticSearch.belongingDataset"),
    value: props.datasetName?.trim() || "--",
  },
  // 只在派生帧存在真实来源时补充元信息，普通图片保持原字段。
  ...(props.sample.sourceVideo && props.sample.timestamp !== undefined
    ? [
        {
          label: t("datasetManagement.detail.sourceVideo"),
          value: props.sample.sourceVideo,
        },
        {
          label: t("datasetManagement.detail.frameTimestamp"),
          value: t("datasetManagement.detail.frameTimestampValue", {
            seconds: props.sample.timestamp,
          }),
        },
      ]
    : []),
]);
</script>

<template>
  <dl class="dataset-image-information flex-column gap-16 m-0">
    <div v-for="field in fields" :key="field.label" class="flex-column gap-8">
      <dt class="font-base font-bold">{{ field.label }}</dt>
      <dd class="dii-value m-0">{{ field.value }}</dd>
    </div>
  </dl>
</template>

<style scoped>
.dii-value {
  overflow-wrap: anywhere;
}
</style>
