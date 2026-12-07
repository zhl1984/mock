<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { CopyOutlined } from "@ant-design/icons-vue";
import type { ModelTestTableRow } from "../types";
import { buildDynamicJsonTable, formatJsonOutput } from "../utils";

const props = defineProps<{
  open: boolean;
  record: ModelTestTableRow | null;
}>();

const emit = defineEmits<{
  "update:open": [value: boolean];
  copy: [jsonText: string];
}>();

const { t } = useI18n();
const imageMode = ref<"annotated" | "original">("annotated");
const activeTab = ref<"table" | "raw">("table");

const formattedJson = computed(() =>
  props.record ? formatJsonOutput(props.record.annotationJson) : "",
);

const dynamicTable = computed(() =>
  props.record
    ? buildDynamicJsonTable(props.record.annotationJson)
    : { columns: [], rows: [] },
);

const tableColumns = computed(() => [
  {
    key: "__rowIndex",
    dataIndex: "__rowIndex",
    title: t("modelTest.modal.rowIndex"),
    width: 68,
    fixed: "left" as const,
  },
  ...dynamicTable.value.columns.map((column) => ({
    ...column,
    ellipsis: true,
    width: 150,
  })),
]);

const displayImageUrl = computed(() => {
  if (!props.record) return "";
  return imageMode.value === "annotated"
    ? props.record.annotatedImageUrl
    : props.record.originalImageUrl;
});

const summaryLabel = computed(() =>
  t("modelTest.modal.targetSummary", {
    count: dynamicTable.value.rows.length,
  }),
);

const imageModeOptions = computed(() => [
  {
    label: t("modelTest.modal.viewAnnotated"),
    value: "annotated",
  },
  {
    label: t("modelTest.modal.viewOriginal"),
    value: "original",
  },
]);

watch(
  () => props.record?.id,
  () => {
    imageMode.value = "annotated";
    activeTab.value = dynamicTable.value.rows.length ? "table" : "raw";
  },
);

/** 关闭结果详情弹窗。 */
function handleClose(): void {
  emit("update:open", false);
}

/** 复制当前格式化后的 JSON 结果。 */
function handleCopy(): void {
  if (!formattedJson.value) return;
  emit("copy", formattedJson.value);
}
</script>

<template>
  <a-modal
    :open="open"
    :title="t('modelTest.modal.title')"
    :width="1080"
    :footer="null"
    destroy-on-close
    @cancel="handleClose"
  >
    <div v-if="record" class="annotation-result-modal">
      <div class="arm-meta flex-wrap gap-16 m-b-12 font-xs">
        <span>
          <strong>{{ t("modelTest.modal.filePathLabel") }}：</strong>
          {{ record.filePath }}
        </span>
        <span>
          <strong>{{ t("modelTest.modal.modelLabel") }}：</strong>
          {{ record.modelName || "-" }}
        </span>
        <span>
          <strong>{{ t("modelTest.modal.elapsedLabel") }}：</strong>
          {{ record.elapsedMsDisplay }}
        </span>
        <a-tag color="blue">{{ summaryLabel }}</a-tag>
      </div>

      <a-row :gutter="16">
        <a-col :xs="24" :md="10">
          <div class="arm-image-panel">
            <div class="flex-between m-b-8">
              <a-segmented
                v-model:value="imageMode"
                size="small"
                :options="imageModeOptions"
              />
            </div>
            <div class="arm-image-stage flex-center">
              <a-image
                :src="displayImageUrl"
                :alt="record.filePath"
                class="arm-preview-img"
              />
            </div>
          </div>
        </a-col>

        <a-col :xs="24" :md="14">
          <a-tabs v-model:active-key="activeTab" size="small">
            <a-tab-pane key="table" :tab="t('modelTest.modal.tabTable')">
              <a-table
                v-if="dynamicTable.rows.length"
                size="small"
                row-key="__rowIndex"
                :columns="tableColumns"
                :data-source="dynamicTable.rows"
                :pagination="false"
                :scroll="{ x: 'max-content', y: 380 }"
              />
              <a-empty
                v-else
                :description="t('modelTest.modal.emptyDynamicTable')"
              />
            </a-tab-pane>

            <a-tab-pane key="raw" :tab="t('modelTest.modal.tabRaw')">
              <div class="arm-raw-toolbar flex justify-end m-b-8">
                <a-button size="small" @click="handleCopy">
                  <template #icon><CopyOutlined /></template>
                  {{ t("modelTest.table.copyJson") }}
                </a-button>
              </div>
              <pre class="arm-raw-pre font-xs">{{ formattedJson }}</pre>
            </a-tab-pane>
          </a-tabs>
        </a-col>
      </a-row>
    </div>
  </a-modal>
</template>

<style scoped>
.arm-meta {
  padding: 8px 12px;
  border-radius: 6px;
  background: var(--dm-fill-4);
  color: var(--dm-text-2);
}

.arm-image-panel {
  border: 1px solid var(--dm-border-2);
  border-radius: 6px;
  padding: 10px;
  background: var(--dm-fill-4);
}

.arm-image-stage {
  min-height: 360px;
  max-height: 430px;
  overflow: hidden;
  border-radius: 4px;
  background: var(--dm-bg-container);
}

.arm-preview-img {
  max-height: 420px;
  object-fit: contain;
}

.arm-raw-pre {
  margin: 0;
  padding: 12px;
  max-height: 390px;
  overflow: auto;
  border-radius: 6px;
  border: 1px solid var(--dm-border-2);
  background: var(--dm-fill-4);
  color: var(--dm-text);
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  white-space: pre-wrap;
  word-break: break-word;
}
</style>
