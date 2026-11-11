<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import {
  ConfigProvider,
  Form,
  FormItem,
  Modal,
  Textarea,
} from "ant-design-vue";
import { useI18n } from "vue-i18n";

const props = defineProps<{ open: boolean; light: boolean }>();
const value = defineModel<string>("value", { required: true });
const emit = defineEmits<{ confirm: []; cancel: [] }>();
const { t } = useI18n();
const input = ref<InstanceType<typeof Textarea>>();
// 延续样本批注的默认组件算法，只覆盖工作台配色，保持控件及按钮尺寸一致。
const modalTheme = computed(() => ({
  token: props.light
    ? {}
    : {
        colorBgElevated: "#0b1220",
        colorBgContainer: "#0f1726",
        colorText: "#dce6f5",
        colorTextSecondary: "#b7c4d7",
        colorTextPlaceholder: "#8798b1",
        colorTextDisabled: "#8798b1",
        colorBgContainerDisabled: "#111c2d",
        colorBorder: "#2a405d",
        borderRadiusLG: 8,
      },
}));
const modalClass = computed(
  () => `medical-measurement-note-modal${props.light ? " mmn--light" : ""}`,
);
/** 弹窗动画结束后将焦点交给输入框，保留输入法和多行编辑习惯。 */
async function focus(open: boolean): Promise<void> {
  if (!open) return;
  await nextTick();
  input.value?.focus();
}
watch(() => props.open, focus);
</script>
<template>
  <ConfigProvider :theme="modalTheme">
    <Modal
      :open="open"
      :ok-text="t('medicalWorkbench.measurement.confirm')"
      :cancel-text="t('common.cancel')"
      :ok-button-props="{ disabled: !value.trim() }"
      :wrap-class-name="modalClass"
      :width="520"
      centered
      @ok="emit('confirm')"
      @cancel="emit('cancel')"
      @after-open-change="focus"
    >
      <template #title
        ><span class="font-lg">{{
          t("medicalWorkbench.measurement.tools.annotation")
        }}</span></template
      >
      <Form
        layout="vertical"
        class="mmn-form"
        :class="{ 'mmn-form--light': light }"
      >
        <FormItem
          :label="t('imageAnnotationWorkbench.commentContent')"
          required
        >
          <Textarea
            ref="input"
            v-model:value="value"
            :placeholder="t('medicalWorkbench.measurement.annotationPrompt')"
            :maxlength="500"
            :rows="1"
          />
        </FormItem>
      </Form>
    </Modal>
  </ConfigProvider>
</template>
<style scoped>
/* 与样本批注使用相同Modal结构和边界尺寸，主题值在Teleport后仍生效。 */
.mmn-form {
  padding-top: 8px;
}
.mmn-form :deep(.ant-form-item-label > label) {
  color: #b7c4d7;
}
.mmn-form--light :deep(.ant-form-item-label > label) {
  color: var(--dm-text-2);
}
.mmn-form :deep(textarea) {
  min-height: 40px;
  resize: vertical;
}
:global(.medical-measurement-note-modal .ant-modal-content) {
  overflow: hidden;
  max-height: 90vh;
  border: 1px solid #2a405d;
  border-radius: 8px;
  box-shadow: 0 18px 48px rgb(0 0 0 / 45%);
}
:global(.medical-measurement-note-modal .ant-modal-header) {
  border-bottom: 1px solid #2a405d;
}
:global(.medical-measurement-note-modal .ant-modal-close) {
  color: #8798b1;
}
:global(.medical-measurement-note-modal .ant-modal-close:hover) {
  color: #eef4ff;
}
:global(.medical-measurement-note-modal.mmn--light .ant-modal-close) {
  color: #595959;
}
:global(.medical-measurement-note-modal .ant-modal-body) {
  max-height: 65vh;
  overflow-y: auto;
}
:global(.medical-measurement-note-modal .ant-modal-footer) {
  padding-top: 16px;
  border-top: 1px solid #2a405d;
}
:global(.medical-measurement-note-modal.mmn--light .ant-modal-content),
:global(.medical-measurement-note-modal.mmn--light .ant-modal-header),
:global(.medical-measurement-note-modal.mmn--light .ant-modal-footer) {
  border-color: var(--dm-border);
}
</style>
