<script setup lang="ts">
import { useI18n } from "vue-i18n";
import DmAppFormPageShell from "./FormPageShell.vue";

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
const { t } = useI18n();
</script>

<template>
  <DmAppFormPageShell>
    <slot />
    <template v-if="!hideActions" #actions>
      <slot name="footer">
        <a-button
          v-if="mode !== 'read'"
          type="primary"
          :loading="confirmLoading"
          :disabled="confirmLoading || okButtonProps?.disabled"
          @click="$emit('ok')"
        >
          {{ t("common.confirmAction") }}
        </a-button>
        <a-button :disabled="confirmLoading" @click="$emit('cancel')">
          {{ t("common.cancel") }}
        </a-button>
      </slot>
    </template>
  </DmAppFormPageShell>
</template>
