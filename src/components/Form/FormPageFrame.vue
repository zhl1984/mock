<script setup lang="ts">
import DmAppFormPageShell from "./FormPageShell.vue";
import DmAppFormHeader from "./FormHeader.vue";

// 与弹窗共用表单及事件，页面模式只替换展示容器。
defineOptions({ inheritAttrs: false });
defineProps<{
  title: string;
  mode?: "create" | "read" | "update";
  subtitle?: string;
  cancelText?: string;
  okText?: string;
  confirmLoading?: boolean;
  okButtonProps?: { disabled?: boolean };
  hideActions?: boolean;
}>();
defineEmits<{ cancel: []; ok: [] }>();
</script>

<template>
  <DmAppFormPageShell>
    <DmAppFormHeader :mode="mode ?? 'create'">
      <template #title>{{ title }}</template>
      <template v-if="subtitle" #subtitle>{{ subtitle }}</template>
    </DmAppFormHeader>
    <slot />
    <template v-if="!hideActions" #actions>
      <slot name="footer">
        <a-button :disabled="confirmLoading" @click="$emit('cancel')">
          {{ cancelText }}
        </a-button>
        <a-button
          v-if="mode !== 'read'"
          type="primary"
          :loading="confirmLoading"
          :disabled="confirmLoading || okButtonProps?.disabled"
          @click="$emit('ok')"
        >
          {{ okText }}
        </a-button>
      </slot>
    </template>
  </DmAppFormPageShell>
</template>
