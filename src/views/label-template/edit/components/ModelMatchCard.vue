<script setup lang="ts">
import { onBeforeUnmount } from "vue";
import { Modal, Switch } from "ant-design-vue";
import { useI18n } from "vue-i18n";

const props = defineProps<{ checked: boolean; disabled?: boolean }>();
const emit = defineEmits<{ "update:checked": [value: boolean] }>();
const { t } = useI18n();
let confirmation: ReturnType<typeof Modal.confirm> | undefined;

/** 开启直接更新草稿；关闭先确认，取消时不改变受控开关，更不删除已有映射。 */
function handleChange(checked: boolean | string | number) {
  if (props.disabled || confirmation) return;
  if (checked === true) {
    emit("update:checked", true);
    return;
  }
  confirmation = Modal.confirm({
    centered: true,
    width: 520,
    title: t("labelTemplate.editor.closeMatchingTitle"),
    content: t("labelTemplate.editor.closeMatchingDescription"),
    okText: t("labelTemplate.editor.confirmCloseMatching"),
    cancelText: t("labelTemplate.actions.cancel"),
    onOk: () => {
      // 确认期间若父页面进入保存态，也不能修改正在提交的草稿。
      if (!props.disabled) emit("update:checked", false);
    },
    afterClose: () => {
      confirmation = undefined;
    },
  });
}

/** 弹窗挂载在页面外，组件离开时主动销毁，避免修改已离开的模板草稿。 */
onBeforeUnmount(() => confirmation?.destroy());
</script>

<template>
  <div class="model-match-card flex-column gap-12">
    <div class="flex-between gap-12">
      <div class="flex-1">
        <div class="font-bold">
          {{ t("labelTemplate.editor.modelMatching") }}
        </div>
        <p class="mmc-hint m-t-8 m-b-0">
          {{ t("labelTemplate.editor.modelHint") }}
        </p>
      </div>
      <Switch
        :checked="checked"
        :disabled="disabled"
        :aria-label="t('labelTemplate.editor.modelMatching')"
        @change="handleChange"
      />
    </div>
    <!-- 父页编排候选加载、失败和映射内容，切换 Tab 不修改匹配开关。 -->
    <slot />
  </div>
</template>

<style scoped>
.model-match-card {
  width: 100%;
  max-width: 840px;
}
.mmc-hint {
  color: var(--dm-text-3);
  overflow-wrap: anywhere;
}
</style>
