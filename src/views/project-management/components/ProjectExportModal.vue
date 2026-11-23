<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { Button, Form, Select, type FormInstance } from "ant-design-vue";
import { Modal as ModalView } from "ant-design-vue/es";

export type ProjectExportFormat = "COCO" | "PASCAL_VOC" | "YOLO";

const props = defineProps<{ open: boolean }>();
const emit = defineEmits<{
  "update:open": [open: boolean];
  confirm: [format: ProjectExportFormat];
}>();
const { t } = useI18n();
const formRef = ref<FormInstance>();
// 配置仅保留在当前弹窗草稿中，关闭后不会修改项目或保存偏好。
const form = reactive<{ format?: ProjectExportFormat }>({});
const formats = computed(() => [
  { value: "COCO", label: t("projectManagement.export.formats.coco") },
  { value: "PASCAL_VOC", label: t("projectManagement.export.formats.voc") },
  { value: "YOLO", label: t("projectManagement.export.formats.yolo") },
]);
const rules = computed(() => [
  { required: true, message: t("projectManagement.export.required") },
]);

// 每次打开从未选择状态开始，不沿用另一个项目的配置或校验错误。
watch(
  () => props.open,
  (open) => {
    if (open) {
      form.format = undefined;
      formRef.value?.clearValidate();
    }
  },
);

/** 取消、右上角关闭和遮罩关闭均丢弃本次配置草稿。 */
function handleCancel() {
  emit("update:open", false);
}

/** 必填校验通过后交付选中格式；本轮仅确认配置，不生成导出文件。 */
async function handleConfirm() {
  try {
    await formRef.value?.validate();
  } catch {
    // 校验失败保留弹窗，由表单在字段下方展示错误。
    return;
  }
  if (!form.format) return;
  emit("confirm", form.format);
  emit("update:open", false);
}
</script>

<template>
  <ModalView
    :open="open"
    :title="t('projectManagement.export.title')"
    :width="520"
    wrap-class-name="form-modal"
    centered
    destroy-on-close
    @cancel="handleCancel"
  >
    <Form
      ref="formRef"
      :model="form"
      layout="vertical"
      class="project-export-form"
    >
      <Form.Item
        name="format"
        :label="t('projectManagement.export.format')"
        :rules="rules"
      >
        <Select
          v-model:value="form.format"
          :aria-label="t('projectManagement.export.format')"
          :placeholder="t('projectManagement.export.required')"
          :options="formats"
          size="middle"
        />
      </Form.Item>
    </Form>
    <template #footer>
      <Button @click="handleCancel">{{
        t("projectManagement.export.cancel")
      }}</Button>
      <Button type="primary" @click="handleConfirm">{{
        t("projectManagement.export.confirm")
      }}</Button>
    </template>
  </ModalView>
</template>
