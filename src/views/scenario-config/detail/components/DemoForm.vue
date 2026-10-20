<script setup lang="ts">
import FormShell from "@/components/Form/FormShell.vue";
import { computed, ref, watch } from "vue";
import type { Rule } from "ant-design-vue/es/form";
import type { FormInstance } from "ant-design-vue";
import type { Field } from "../config";
import { textValue, type FormValues } from "@/api/scenario-workbench";
import { useText } from "../useText";
const props = defineProps<{
  open: boolean;
  busy: boolean;
  title: string;
  fields: Field[];
  initialValues?: FormValues;
}>();
const emit = defineEmits<{ close: []; submit: [values: FormValues] }>();
const { tr } = useText();
const form = ref<FormInstance>();
const values = ref<FormValues>({});
// 每次打开干净表单，取消不会修改列表。
watch(
  () => props.open,
  () => {
    values.value = { ...props.initialValues };
    form.value?.clearValidate();
  },
);
const rules = computed<Record<string, Rule[]>>(() =>
  Object.fromEntries(
    props.fields.map((field) => [
      field.key,
      [
        {
          required: true,
          whitespace: !field.multiple,
          type: field.multiple ? "array" : "string",
          message: tr("required"),
        },
      ],
    ]),
  ),
);
/** 校验失败由 Form 定位字段；提交期间阻止重复点击。 */
async function submit(): Promise<void> {
  if (props.busy) return;
  try {
    await form.value?.validate();
  } catch {
    return;
  }
  emit("submit", JSON.parse(JSON.stringify(values.value)) as FormValues);
}
</script>
<template>
  <FormShell
    class="workbench-resource-form"
    :open="open"
    :width="560"
    @cancel="emit('close')"
  >
    <template #title
      ><h3 class="font-lg m-0">{{ title }}</h3></template
    >
    <template #footer
      ><a-button :disabled="busy" @click="emit('close')">{{
        tr("cancel")
      }}</a-button
      ><a-button type="primary" :loading="busy" @click="submit">{{
        tr("confirm")
      }}</a-button></template
    >
    <p class="font-sm demo-hint">{{ tr("localHint") }}</p>
    <a-form ref="form" :model="values" :rules="rules" layout="vertical">
      <a-form-item
        v-for="field in fields"
        :key="field.key"
        :name="field.key"
        :label="field.label"
      >
        <a-select
          v-if="field.options"
          v-model:value="values[field.key]"
          :aria-label="field.label"
          :options="field.options"
          :mode="field.multiple ? 'multiple' : undefined"
        />
        <a-input
          v-else
          :value="textValue(values, field.key)"
          :aria-label="field.label"
          @update:value="values[field.key] = $event"
        />
      </a-form-item>
    </a-form>
  </FormShell>
</template>
<style scoped>
.demo-hint {
  color: var(--dm-text-3);
  margin: 0 0 24px;
}
</style>
