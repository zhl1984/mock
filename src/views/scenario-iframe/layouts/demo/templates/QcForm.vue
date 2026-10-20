<template>
  <section class="scenario-qc-form pd-16">
    <a-form layout="vertical">
      <a-form-item label="标注 ID" extra="留空表示样本级意见"
        ><a-input
          :value="form.annotationId"
          :disabled="viewOnly"
          @update:value="handleAnnotationChange"
      /></a-form-item>
      <a-form-item
        label="审核意见"
        :validate-status="error ? 'error' : undefined"
        :help="error"
        ><a-textarea
          :value="form.opinion"
          :disabled="viewOnly"
          :rows="4"
          @update:value="handleOpinionChange"
      /></a-form-item>
    </a-form>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { validateQcForm } from "./qcForm";
import type { QcFormData } from "./qcForm";
const props = defineProps<{
  viewOnly: boolean;
  validationRequested?: boolean;
}>();
const form = defineModel<QcFormData>("form", { required: true });
const edited = ref(false);
let lastEditedForm: QcFormData | undefined;
const emit = defineEmits<{
  (event: "change", form: QcFormData, changes: Partial<QcFormData>): void;
}>();
const error = computed(() =>
  !props.viewOnly && (edited.value || props.validationRequested)
    ? validateQcForm(form.value)
    : "",
);
// 父级覆写只重置编辑校验，不发出 change，避免初始化形成反馈循环。
watch(
  form,
  (value) => {
    // v-model 回传当前编辑对象不算历史覆写，保留本次编辑的校验提示。
    if (value !== lastEditedForm) edited.value = false;
  },
  { flush: "sync" },
);

/** 以新模型通知父级，不修改传入对象；每次编辑均提供完整数据和变化快照。 */
function handleChange(changes: Partial<QcFormData>) {
  if (props.viewOnly) return;
  const next = { ...form.value, ...changes };
  lastEditedForm = next;
  form.value = next;
  edited.value = true;
  emit("change", { ...next }, { ...changes });
}
/** 标注 ID 留空表示样本级意见。 */
function handleAnnotationChange(value: string) {
  handleChange({ annotationId: value });
}
/** 意见编辑实时同步，包括清空及尚未通过校验的内容。 */
function handleOpinionChange(value: string) {
  handleChange({ opinion: value });
}
</script>

<style scoped>
.scenario-qc-form {
  width: 100%;
  height: 100%;
}
</style>
