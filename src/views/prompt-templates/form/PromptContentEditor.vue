<script setup lang="ts">
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import { splitPromptHighlightSegments } from "./prompt-variables";
import PromptMatrixOverlay from "./PromptMatrixOverlay.vue";

const props = withDefaults(
  defineProps<{
    modelValue: string;
    disabled?: boolean;
    required?: boolean;
    optimizing?: boolean;
  }>(),
  {
    disabled: false,
    required: true,
    optimizing: false,
  },
);

const emit = defineEmits<{
  "update:modelValue": [value: string];
}>();

const { t } = useI18n();
const textareaRef = ref<HTMLTextAreaElement>();
const backdropRef = ref<HTMLDivElement>();

const charCount = computed(() => Array.from(props.modelValue).length);
const lines = computed(() =>
  props.modelValue.split(/\r?\n/).map(splitPromptHighlightSegments),
);

/** 同步文本域、行号列及高亮背景层的滚动位置，保证行高与光标对齐。 */
function handleScroll(): void {
  const target = textareaRef.value;
  if (!target) return;
  if (backdropRef.value) {
    backdropRef.value.scrollTop = target.scrollTop;
  }
}

/** 受控透传用户输入，保留原有换行与缩进排版。 */
function handleInput(event: Event): void {
  if (!(event.target instanceof HTMLTextAreaElement)) return;
  emit("update:modelValue", event.target.value);
}
</script>

<template>
  <section
    class="prompt-content-editor"
    :aria-label="t('promptTemplates.promptContent')"
  >
    <header class="pce-header flex-between items-center gap-12">
      <div class="pce-title-wrap items-center gap-8">
        <span v-if="required" class="pce-required" aria-hidden="true">*</span>
        <h2 class="pce-heading font-md m-0">
          {{ t("promptTemplates.promptContent") }}
        </h2>
      </div>
    </header>

    <div class="pce-surface" :class="{ 'pce-surface--disabled': disabled }">
      <div class="pce-code-stage">
        <div class="pce-gutter" aria-hidden="true"></div>
        <div ref="backdropRef" class="pce-backdrop" aria-hidden="true">
          <div
            v-for="(segments, lineIndex) in lines"
            :key="lineIndex"
            class="pce-line"
          >
            <span class="pce-line-no">{{ lineIndex + 1 }}</span
            ><template v-for="(segment, index) in segments" :key="index"
              ><span
                v-if="segment.variable"
                class="pce-token"
                :class="
                  segment.variable === 'system'
                    ? 'pce-token--system'
                    : 'pce-token--custom'
                "
                >{{ segment.text }}</span
              ><template v-else>{{ segment.text }}</template></template
            >
          </div>
        </div>
        <textarea
          ref="textareaRef"
          data-prompt-editor="true"
          class="pce-textarea"
          :value="modelValue"
          :disabled="disabled"
          :placeholder="t('promptTemplates.editor.placeholder')"
          :aria-label="t('promptTemplates.prompt')"
          spellcheck="false"
          wrap="soft"
          @input="handleInput"
          @scroll="handleScroll"
        />
        <PromptMatrixOverlay :active="optimizing" />
      </div>

      <footer class="pce-footer flex-between items-center font-xs">
        <span>
          {{
            t("promptTemplates.editor.summary", {
              chars: charCount,
            })
          }}
        </span>
        <span>{{
          t("promptTemplates.editor.lines", { count: lines.length })
        }}</span>
      </footer>
    </div>
  </section>
</template>

<style scoped>
.prompt-content-editor {
  width: 100%;
}

/* 与标注信息结构、测试样本、模型输出保持一致的标题行高（24px）与 8px 下间距。 */
.pce-header {
  flex-wrap: wrap;
  height: 24px;
  min-height: 24px;
  margin-bottom: 8px;
}

.pce-title-wrap {
  display: inline-flex;
}

.pce-required {
  color: var(--dm-error);
  font-weight: 600;
}

.pce-heading {
  line-height: 24px;
  font-weight: 600;
  color: var(--dm-text);
}

/* 主体与另外三块面板统一为 520px 边框盒高度，代码区弹性撑满剩余空间。 */
.pce-surface {
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  height: 520px;
  overflow: hidden;
  border: 1px solid #2b3446;
  border-radius: 8px;
  background: #171c26;
  color: #e2e8f0;
}

.pce-surface--disabled {
  opacity: 0.92;
}

.pce-code-stage {
  position: relative;
  flex: 1;
  min-height: 0;
  height: auto;
  --pce-gutter-width: 46px;
}

.pce-gutter {
  position: absolute;
  inset: 0 auto 0 0;
  box-sizing: border-box;
  width: var(--pce-gutter-width);
  border-right: 1px solid #252c3b;
  background: #131720;
  color: #64748b;
}

.pce-line {
  position: relative;
  min-height: 22px;
}

.pce-line-no {
  position: absolute;
  right: calc(100% + 26px);
  top: 0;
  color: #64748b;
  user-select: none;
}

.pce-backdrop,
.pce-textarea {
  box-sizing: border-box;
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  margin: 0;
  padding: 14px 16px 14px calc(var(--pce-gutter-width) + 16px);
  border: 0;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 13px;
  line-height: 22px;
  letter-spacing: 0;
  tab-size: 2;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  scrollbar-gutter: stable;
}

.pce-backdrop {
  overflow: hidden;
  color: #e2e8f0;
  pointer-events: none;
}

.pce-textarea {
  overflow: auto;
  background: transparent;
  color: transparent;
  caret-color: #f8fafc;
  resize: none;
  outline: none;
}

.pce-textarea::placeholder {
  color: #64748b;
}

.pce-textarea:disabled {
  cursor: not-allowed;
}

.pce-token {
  border-radius: 3px;
}

.pce-token--system {
  background: rgba(59, 130, 246, 0.22);
  box-shadow: 0 0 0 1px rgba(96, 165, 250, 0.85);
  color: #93c5fd;
}

.pce-token--custom {
  background: rgba(245, 158, 11, 0.2);
  box-shadow: 0 0 0 1px rgba(251, 191, 36, 0.8);
  color: #fcd34d;
}

.pce-footer {
  flex-shrink: 0;
  padding: 8px 16px;
  border-top: 1px solid #252c3b;
  background: #141923;
  color: #94a3b8;
}
</style>
