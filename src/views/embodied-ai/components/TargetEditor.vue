<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import {
  DeleteOutlined,
  PlusOutlined,
  ClearOutlined,
} from "@ant-design/icons-vue";
import type { TargetAnnotation } from "../domain/model";
import type { AnnotationOption } from "../annotationConfig";
const props = defineProps<{
  target: TargetAnnotation;
  options: AnnotationOption[];
  selected: boolean;
  disabled?: boolean;
  addDisabled?: boolean;
}>();
const emit = defineEmits<{
  select: [];
  add: [];
  change: [target: TargetAnnotation];
  remove: [];
  deleteBox: [];
}>();
const { t } = useI18n();
const invalidClass = computed(
  () =>
    !props.disabled &&
    !props.options.some((option) => option.value === props.target.classValue),
);
/** 空态仅展示字段，不产生目标选择命令。 */
function handleSelect(): void {
  if (!props.disabled) emit("select");
}
/** 始终发送新目标副本，不直接修改父级标注数据。 */
function handleName(value: string): void {
  emit("change", { ...props.target, name: value });
}
/** 枚举存稳定value；失效旧值显示并要求显式修正。 */
function handleClass(value: string): void {
  emit("change", { ...props.target, classValue: value });
}
</script>
<template>
  <div
    class="target-editor"
    :class="{ 'te-selected': selected }"
    @click="handleSelect"
  >
    <div class="te-fields">
      <a-form-item
        :label="t('embodiedWorkspace.targetClass')"
        required
        :validate-status="invalidClass ? 'error' : ''"
        ><a-select
          :disabled="disabled"
          :value="target.classValue || undefined"
          :options="options"
          :aria-label="t('embodiedWorkspace.targetClass')"
          @update:value="handleClass"
      /></a-form-item>
      <a-form-item
        class="te-name-field"
        required
        :validate-status="disabled || target.name.trim() ? '' : 'error'"
        ><template #label
          ><span class="te-name-label"
            >{{ t("embodiedWorkspace.targetName")
            }}<span class="te-actions" @click.stop>
              <a-tooltip :title="t('embodiedWorkspace.addTarget')"
                ><a-button
                  type="text"
                  size="small"
                  :disabled="addDisabled"
                  :aria-label="t('embodiedWorkspace.addTarget')"
                  @click="emit('add')"
                  ><PlusOutlined /></a-button
              ></a-tooltip>
              <a-popconfirm
                :title="t('embodiedWorkspace.deleteTargetConfirm')"
                @confirm="emit('remove')"
                ><a-tooltip :title="t('embodiedWorkspace.deleteTarget')"
                  ><a-button
                    type="text"
                    size="small"
                    danger
                    :disabled="disabled"
                    :aria-label="t('embodiedWorkspace.deleteTarget')"
                    ><DeleteOutlined /></a-button></a-tooltip
              ></a-popconfirm>
              <a-popconfirm
                :title="t('embodiedWorkspace.deleteBoxConfirm')"
                @confirm="emit('deleteBox')"
                ><a-tooltip :title="t('embodiedWorkspace.deleteBox')"
                  ><a-button
                    type="text"
                    size="small"
                    :disabled="disabled || !target.bbox"
                    :aria-label="t('embodiedWorkspace.deleteBox')"
                    ><ClearOutlined /></a-button></a-tooltip
              ></a-popconfirm> </span></span></template
        ><a-input
          :disabled="disabled"
          :value="target.name"
          :aria-label="t('embodiedWorkspace.targetName')"
          @update:value="handleName"
      /></a-form-item>
    </div>
  </div>
</template>
<style scoped>
.target-editor {
  min-width: 0;
}
.te-fields {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
}
.te-fields :deep(.ant-form-item) {
  min-width: 0;
  margin-bottom: 0;
}
.te-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0;
}
.te-name-field :deep(.ant-form-item-label > label) {
  display: flex;
  width: 100%;
}
.te-name-label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex: 1;
  min-width: 0;
}
.te-actions :deep(.ant-btn) {
  width: 22px;
  min-width: 22px;
  height: 22px;
  padding: 0;
  color: var(--dm-text-3);
  font-size: 0.12rem;
}
</style>
