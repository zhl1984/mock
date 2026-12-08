<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import AnnotationStructure from "@/views/prompt-template/components/AnnotationStructure.vue";
import type { AnnotationStructureModel } from "@/api/prompt-template";
import IconFont from "@/components/IconFont.vue";
import type { FormInstance } from "ant-design-vue";
import type { RuleObject } from "ant-design-vue/es/form/interface";
import {
  PROMPT_TEMPLATE_TYPES,
  type PromptTemplatePayload,
} from "@/api/prompt-template";
const model = defineModel<PromptTemplatePayload>({ required: true });
const props = defineProps<{
  locked: boolean;
  aiEnabled?: boolean;
  optimizing?: boolean;
  needsOptimization?: boolean;
  annotationStructure?: AnnotationStructureModel;
}>();
// 自动提示与 hover 共用受控状态，每轮需要校验仅自动提示一次。
const popoverOpen = ref(false);
const shouldPrompt = computed(
  () =>
    props.aiEnabled &&
    props.needsOptimization &&
    !props.optimizing &&
    !props.locked &&
    !!model.value.content.trim(),
);
let promptTimer: ReturnType<typeof setTimeout> | undefined;
watch(
  shouldPrompt,
  (needed) => {
    clearTimeout(promptTimer);
    popoverOpen.value = false;
    if (needed)
      promptTimer = setTimeout(() => {
        popoverOpen.value = true;
      }, 600);
  },
  { immediate: true },
);
/** hover 可以关闭自动提示，再次悬浮时仅在确需校验时打开。 */
function handlePopoverChange(open: boolean) {
  popoverOpen.value = open && !!shouldPrompt.value;
}
onBeforeUnmount(() => clearTimeout(promptTimer));
const contentLength = computed(() => Array.from(model.value.content).length);
const contentAutoSize = computed(() =>
  props.aiEnabled ? false : { minRows: 10, maxRows: 20 },
);
const emit = defineEmits<{ optimize: [] }>();
const wandDisabled = computed(
  () => props.locked || props.optimizing || !model.value.content.trim(),
);
const aiClasses = computed(() => ({
  "ptd-editor--optimizing": props.optimizing,
  "ptd-editor--success":
    props.aiEnabled && props.needsOptimization === false && !props.optimizing,
}));
const wandClasses = computed(() => ({
  "ptd-wand--shake":
    props.needsOptimization &&
    !props.optimizing &&
    !!model.value.content.trim(),
  "ptd-wand--busy": props.optimizing,
}));
const { t } = useI18n();
const formRef = ref<FormInstance>();
const typeOptions = computed(() =>
  PROMPT_TEMPLATE_TYPES.map((value) => ({
    value,
    label: t(`promptTemplate.types.${value}`),
  })),
);
const rules = computed<Record<string, RuleObject[]>>(() => ({
  name: [
    {
      required: true,
      whitespace: true,
      message: t("promptTemplate.form.nameRequired"),
      trigger: "blur",
    },
  ],
  types: [
    {
      required: true,
      type: "array",
      min: 1,
      message: t("promptTemplate.form.typesRequired"),
      trigger: "change",
    },
  ],
  content: [
    {
      required: true,
      whitespace: true,
      message: t("promptTemplate.form.contentRequired"),
      trigger: "change",
    },
  ],
}));

/** 按指定字段校验；测试仅传类型和正文，保存不传参数以校验全部必填项。 */
async function validate(fields?: Array<keyof PromptTemplatePayload>) {
  await formRef.value?.validate(fields);
}
/** Reset field validation when switching records. */
function clearValidate() {
  formRef.value?.clearValidate();
}
/** 图标入口统一拦截禁用状态，兼容鼠标和键盘操作。 */
function handleOptimize() {
  clearTimeout(promptTimer);
  popoverOpen.value = false;
  if (!wandDisabled.value) emit("optimize");
}
defineExpose({ validate, clearValidate });
</script>
<template>
  <a-form
    ref="formRef"
    class="ptd-form secondary-form"
    layout="vertical"
    :model="model"
    :rules="rules"
    :disabled="locked"
    size="middle"
  >
    <a-form-item name="name" :label="t('promptTemplate.table.name')">
      <a-input
        v-model:value="model.name"
        size="middle"
        :placeholder="t('promptTemplate.form.namePlaceholder')"
      />
    </a-form-item>
    <a-form-item name="types" :label="t('promptTemplate.table.types')">
      <a-select
        v-model:value="model.types"
        mode="multiple"
        size="middle"
        :options="typeOptions"
        :placeholder="t('promptTemplate.form.typesPlaceholder')"
      />
    </a-form-item>
    <template v-if="aiEnabled">
      <a-form-item
        name="description"
        :label="t('promptTemplate.table.description')"
      >
        <a-textarea
          v-model:value="model.description"
          size="middle"
          :rows="1"
          :auto-size="{ minRows: 1, maxRows: 3 }"
          :placeholder="t('promptTemplate.form.descriptionPlaceholder')"
        /> </a-form-item
    ></template>
    <div
      class="ptd-content-row"
      :class="{ 'ptd-content-row--edit': aiEnabled }"
    >
      <a-form-item
        name="content"
        class="ptd-content"
        :label="t('promptTemplate.form.content')"
      >
        <div class="ptd-editor" :class="aiClasses">
          <a-popover
            v-if="aiEnabled"
            :content="t('promptTemplate.ai.hint')"
            :open="popoverOpen"
            trigger="hover"
            @open-change="handlePopoverChange"
            ><span
              role="button"
              class="ptd-wand"
              :class="wandClasses"
              :aria-label="t('promptTemplate.ai.hint')"
              :aria-disabled="wandDisabled"
              :tabindex="wandDisabled ? -1 : 0"
              @click="handleOptimize"
              @keydown.enter.prevent="handleOptimize"
              @keydown.space.prevent="handleOptimize"
              ><IconFont name="mofabang" /></span
          ></a-popover>
          <a-textarea
            v-model:value="model.content"
            :readonly="optimizing"
            size="middle"
            :rows="10"
            :auto-size="contentAutoSize"
            :placeholder="t('promptTemplate.form.contentPlaceholder')"
          />
          <span v-if="aiEnabled" class="ptd-count">{{
            t("promptTemplate.form.characterCount", { count: contentLength })
          }}</span>
        </div>
      </a-form-item>
      <AnnotationStructure v-if="aiEnabled" :structure="annotationStructure" />
    </div>
    <template v-if="!aiEnabled">
      <a-form-item
        name="description"
        :label="t('promptTemplate.table.description')"
      >
        <a-textarea
          v-model:value="model.description"
          size="middle"
          :rows="1"
          :auto-size="{ minRows: 1, maxRows: 3 }"
          :placeholder="t('promptTemplate.form.descriptionPlaceholder')"
        /> </a-form-item
    ></template>
  </a-form>
</template>
<style scoped>
.ptd-form :deep(.ant-form-item) {
  width: 400px;
  max-width: 100%;
}
.ptd-form :deep(.ptd-content) {
  width: 100%;
  max-width: 816px;
}
.ptd-form :deep(.ant-form-item-label > label) {
  font-weight: 600;
}
.ptd-editor {
  position: relative;
  border-radius: 6px;
}
.ptd-editor :deep(textarea) {
  padding-right: 44px;
}
.ptd-wand {
  position: absolute;
  right: 6px;
  top: 6px;
  z-index: 2;
  padding: 6px;
  cursor: pointer;
  color: var(--dm-primary);
}
/* 动画仅作用于独立边框层，正文及魔法棒不参与裁剪。 */
.ptd-editor--optimizing::after {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
  padding: 2px;
  pointer-events: none;
  background: repeating-conic-gradient(
    from var(--ptd-angle),
    transparent 0deg 30deg,
    color-mix(in srgb, var(--dm-primary) 8%, transparent) 50deg,
    color-mix(in srgb, var(--dm-primary) 25%, transparent) 85deg,
    color-mix(in srgb, var(--dm-primary) 50%, transparent) 120deg,
    color-mix(in srgb, var(--dm-primary) 80%, transparent) 155deg,
    var(--dm-primary) 170deg,
    transparent 180deg
  );
  clip-path: inset(0 round 6px);
  mask:
    linear-gradient(#fff 0 0) content-box,
    linear-gradient(#fff 0 0);
  -webkit-mask-composite: xor;
  mask-composite: exclude;
  animation: ptd-flow 3s linear infinite;
}
/* 交互状态只沿用当前校验状态色，不使用组件默认品牌色光圈。 */
.ptd-editor {
  --ptd-border-color: var(--dm-border);
  box-shadow:
    0 0 0 1px color-mix(in srgb, var(--ptd-border-color) 18%, transparent),
    0 2px 8px color-mix(in srgb, var(--ptd-border-color) 16%, transparent);
  transition: box-shadow 240ms ease;
}
.ptd-editor--optimizing {
  box-shadow:
    0 0 0 1px color-mix(in srgb, var(--dm-primary) 20%, transparent),
    0 0 14px color-mix(in srgb, var(--dm-primary) 18%, transparent);
}
.ptd-editor--success {
  --ptd-border-color: var(--dm-success);
}
.ptd-editor :deep(textarea.ant-input),
.ptd-editor :deep(textarea.ant-input:hover),
.ptd-editor :deep(textarea.ant-input:focus),
.ptd-editor :deep(textarea.ant-input:focus-visible) {
  border-color: var(--ptd-border-color);
  box-shadow: none;
  outline: none;
}
@property --ptd-angle {
  syntax: "<angle>";
  initial-value: 0deg;
  inherits: false;
}
.ptd-wand--shake {
  animation: ptd-shake 3s ease-in-out infinite;
}
.ptd-wand--busy {
  animation: ptd-breathe 1.6s ease-in-out infinite;
}
.ptd-ai-status {
  margin-top: 8px;
  color: var(--dm-primary);
}
@keyframes ptd-shake {
  0%,
  12%,
  100% {
    transform: rotate(0);
  }
  3%,
  9% {
    transform: rotate(-12deg);
  }
  6% {
    transform: rotate(12deg);
  }
}
@keyframes ptd-breathe {
  50% {
    opacity: 0.45;
  }
}
@keyframes ptd-flow {
  from {
    --ptd-angle: 0deg;
  }
  to {
    --ptd-angle: 360deg;
  }
}
@media (prefers-reduced-motion: reduce) {
  .ptd-editor--optimizing::after,
  .ptd-wand--shake,
  .ptd-wand--busy {
    animation: none;
  }
}
.ptd-content-row--edit {
  display: flex;
  flex-wrap: wrap;
  gap: 24px;
  align-items: stretch;
}
.ptd-content-row--edit :deep(.ptd-content) {
  flex: 0 0 816px;
  width: 816px;
  max-width: none;
}
.ptd-structure {
  flex: 0 0 816px;
  width: 816px;
  display: flex;
  flex-direction: column;
  margin-bottom: 24px;
}
.ptd-structure-label {
  display: block;
  padding-bottom: 8px;
  font-weight: 600;
  line-height: 22px;
}
.ptd-structure-output {
  box-sizing: border-box;
  height: 520px;
  flex: none;
  overflow: auto;
  padding: 12px;
  margin: 0;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  border: 1px solid var(--dm-border);
  border-radius: 6px;
  font-family: inherit;
}
/* 编辑正文固定高度，计数不随正文内容滚动，预留底部空间。 */
.ptd-content-row--edit .ptd-editor :deep(textarea.ant-input) {
  height: 520px;
  min-height: 520px;
  max-height: 520px;
  resize: none;
  overflow-y: auto;
  padding-bottom: 32px;
}
.ptd-count {
  position: absolute;
  right: 12px;
  bottom: 8px;
  z-index: 2;
  padding: 0 4px;
  background: var(--dm-bg-container);
  color: var(--dm-text-3);
  pointer-events: none;
}
</style>
