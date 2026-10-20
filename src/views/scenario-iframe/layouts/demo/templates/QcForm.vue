<template>
  <section class="scenario-qc-form pd-16">
    <a-form layout="vertical">
      <a-form-item label="标注 ID" extra="留空表示样本级意见"
        ><a-input v-model:value="annotationId" :disabled="viewOnly"
      /></a-form-item>
      <a-form-item
        label="审核意见"
        :validate-status="error ? 'error' : undefined"
        :help="error"
        ><a-textarea v-model:value="opinion" :disabled="viewOnly" :rows="4"
      /></a-form-item>
    </a-form>
  </section>
</template>

<script setup lang="ts">
import { ref, watch } from "vue";
const props = defineProps<{
  initialData: { annotationId: string; opinion: string };
  viewOnly: boolean;
}>();
const annotationId = ref("");
const opinion = ref("");
const error = ref("");
// 业务层替换初始数据时，重置本地编辑内容和旧校验状态。
watch(
  () => props.initialData,
  () => {
    annotationId.value = props.initialData.annotationId;
    opinion.value = props.initialData.opinion;
    error.value = "";
  },
  { immediate: true },
);
/** 校验必填意见并返回格式化数据，不负责通信或保存。 */
function collectData() {
  error.value = opinion.value.trim() ? "" : "请输入审核意见";
  return error.value
    ? { valid: false, errors: [{ field: "opinion", message: error.value }] }
    : {
        valid: true,
        data: {
          annotationId: annotationId.value.trim(),
          opinion: opinion.value.trim(),
        },
      };
}
defineExpose({ collectData });
</script>

<style scoped>
.scenario-qc-form {
  width: 100%;
  height: 100%;
}
</style>
