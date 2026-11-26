<script setup lang="ts">
import { onBeforeUnmount, ref } from "vue";
import { SearchOutlined } from "@ant-design/icons-vue";
import { message } from "ant-design-vue";
import { useI18n } from "vue-i18n";
import {
  checkDatasetObjectApi,
  type DatasetObjectCheckInput,
} from "@/api/dataset";
import { formatFileSize } from "@/utils/format";

const props = defineProps<{
  input: DatasetObjectCheckInput | undefined;
  disabled: boolean;
}>();
const value = defineModel<string>("value", { required: true });
const { t } = useI18n();
const checking = ref(false);
let active = true;

/** 可选检查仅反馈当前路径和格式对应的对象元数据。 */
async function handleCheck(): Promise<void> {
  const input = props.input;
  if (!input || checking.value || props.disabled) return;
  checking.value = true;
  try {
    const result = await checkDatasetObjectApi(input);
    // 用户可以继续编辑或切换导入方式，旧请求不能提示新路径已验证。
    if (active && props.input === input) {
      message.success(
        t("datasetManagement.create.feedback.objectChecked", {
          name: result.fileName,
          size: formatFileSize(result.sizeBytes),
        }),
      );
    }
  } catch (error: unknown) {
    if (active && props.input === input) {
      message.error(
        error instanceof Error && error.message
          ? error.message
          : t("datasetManagement.create.feedback.objectCheckFailed"),
      );
    }
  } finally {
    checking.value = false;
  }
}

// 来源切换后不再显示已卸载输入框的检查反馈。
onBeforeUnmount(() => {
  active = false;
});
</script>

<template>
  <div class="dataset-object-storage-field flex gap-8">
    <a-input
      v-model:value="value"
      class="dosf-input"
      :disabled="props.disabled"
      size="middle"
      :aria-label="t('datasetManagement.create.fields.objectPath')"
    />
    <a-button
      size="middle"
      :disabled="!props.input || props.disabled"
      :loading="checking"
      :title="t('datasetManagement.create.actions.checkObject')"
      :aria-label="t('datasetManagement.create.actions.checkObject')"
      @click="handleCheck"
    >
      <template #icon><SearchOutlined /></template>
    </a-button>
  </div>
</template>

<style scoped>
.dosf-input {
  min-width: 0;
}
</style>
