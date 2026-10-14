<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { Button, Input } from "ant-design-vue";
import type { InputRef } from "ant-design-vue/es/vc-input/inputProps";
import { CheckOutlined, DeleteOutlined } from "@ant-design/icons-vue";
import { useI18n } from "vue-i18n";

const props = withDefaults(
  defineProps<{
    name: string;
    color?: string;
    showColor?: boolean;
    disabled?: boolean;
  }>(),
  { color: undefined, showColor: true },
);
const emit = defineEmits<{
  "update:name": [value: string];
  "update:color": [value: string];
  confirm: [];
  remove: [];
}>();
const { t } = useI18n();
const nameInput = ref<InputRef>();
const attempted = ref(false);
/** 只校验新增行名称，普通标签工具仍由整页保存统一校验。 */
const nameError = computed(() => attempted.value && !props.name.trim());
/** 原生色板要求六位颜色；自定义标签显示兜底，不向草稿生成颜色。 */
const pickerColor = computed(() =>
  props.color && /^#[\da-f]{6}$/i.test(props.color) ? props.color : "#1677ff",
);

/** 新行挂载后直接提供输入焦点，无全局事件或延时任务。 */
onMounted(() => nameInput.value?.focus());

/** 名称只写回父层暂存行，确认前不进入右侧详情和可保存草稿。 */
function handleName(value: string) {
  if (!props.disabled) emit("update:name", value);
}
/** 原生色板事件只更新暂存颜色，父层在确认时一并提交到标签草稿。 */
function handleColor(event: Event) {
  if (
    props.showColor &&
    !props.disabled &&
    event.target instanceof HTMLInputElement
  )
    emit("update:color", event.target.value);
}
/** 非空名称确认后交由父层加入标签草稿，不触发服务端保存。 */
function handleConfirm() {
  if (props.disabled) return;
  attempted.value = true;
  if (!props.name.trim()) {
    nameInput.value?.focus();
    return;
  }
  emit("update:name", props.name.trim());
  emit("confirm");
}
/** 删除未确认草稿行无需二次确认，整页已保存的数据尚未受影响。 */
function handleRemove() {
  if (!props.disabled) emit("remove");
}
</script>

<template>
  <div class="new-label-row">
    <div class="items-center gap-8">
      <input
        v-if="showColor"
        class="nlr-color"
        type="color"
        :value="pickerColor"
        :disabled="disabled"
        :aria-label="t('labelTemplate.editor.colorPicker')"
        @input="handleColor"
      />
      <div class="flex-1" data-editor-field="labelName">
        <Input
          ref="nameInput"
          :value="name"
          :disabled="disabled"
          :status="nameError ? 'error' : undefined"
          :placeholder="t('labelTemplate.editor.labelName')"
          :aria-label="t('labelTemplate.editor.newLabelName')"
          @update:value="handleName"
          @press-enter="handleConfirm"
        />
      </div>
      <Button
        class="nlr-confirm"
        type="text"
        size="small"
        :disabled="disabled"
        :aria-label="t('labelTemplate.editor.confirmLabel')"
        :title="t('labelTemplate.editor.confirmLabel')"
        @click="handleConfirm"
        ><CheckOutlined
      /></Button>
      <Button
        type="text"
        size="small"
        :disabled="disabled"
        :aria-label="t('labelTemplate.editor.removeLabel')"
        :title="t('labelTemplate.editor.removeLabel')"
        @click="handleRemove"
        ><DeleteOutlined
      /></Button>
    </div>
    <p v-if="nameError" role="alert" class="nlr-error m-t-4 m-b-0">
      {{ t("labelTemplate.editor.errors.labelName") }}
    </p>
  </div>
</template>

<style scoped>
.nlr-color {
  width: 32px;
  height: 32px;
  flex-shrink: 0;
  padding: 3px;
  border: none;
  border-radius: 4px;
  background: var(--dm-bg-layout);
  cursor: pointer;
}
.new-label-row .nlr-confirm:not(:disabled) {
  color: var(--dm-success);
}
.nlr-error {
  color: var(--dm-error);
}
</style>
