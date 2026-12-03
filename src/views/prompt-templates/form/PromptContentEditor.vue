<script setup lang="ts">
import { computed, nextTick, ref } from "vue";
import { useI18n } from "vue-i18n";
import {
  extractPromptVariables,
  PROMPT_SYSTEM_VARIABLES,
  splitPromptHighlightSegments,
} from "./prompt-variables";

const props = withDefaults(
  defineProps<{
    modelValue: string;
    disabled?: boolean;
    required?: boolean;
  }>(),
  {
    disabled: false,
    required: true,
  },
);

const emit = defineEmits<{
  "update:modelValue": [value: string];
}>();

const { t } = useI18n();
const textareaRef = ref<HTMLTextAreaElement>();
const gutterRef = ref<HTMLDivElement>();
const backdropRef = ref<HTMLPreElement>();

const charCount = computed(() => Array.from(props.modelValue).length);
const detectedVariables = computed(() =>
  extractPromptVariables(props.modelValue),
);
const lineCount = computed(() =>
  props.modelValue ? props.modelValue.split("\n").length : 1,
);
const lineNumbers = computed(() =>
  Array.from({ length: lineCount.value }, (_, index) => index + 1),
);
const segments = computed(() => splitPromptHighlightSegments(props.modelValue));
// 末尾换行在 pre 中需要额外占位字符，否则最后一行空行高度会塌陷。
const trailingNewline = computed(() => props.modelValue.endsWith("\n"));

/** 同步文本域、行号列及高亮背景层的滚动位置，保证行高与光标对齐。 */
function handleScroll(): void {
  const target = textareaRef.value;
  if (!target) return;
  if (gutterRef.value) {
    gutterRef.value.scrollTop = target.scrollTop;
  }
  if (backdropRef.value) {
    backdropRef.value.scrollTop = target.scrollTop;
    backdropRef.value.scrollLeft = target.scrollLeft;
  }
}

/** 受控透传用户输入，保留原有换行与缩进排版。 */
function handleInput(event: Event): void {
  if (!(event.target instanceof HTMLTextAreaElement)) return;
  emit("update:modelValue", event.target.value);
}

/** 在当前光标处插入系统变量占位并恢复焦点，便于编辑期快速对齐标准字段。 */
function insertVariable(token: string): void {
  if (props.disabled) return;
  const textarea = textareaRef.value;
  const current = props.modelValue;
  if (!textarea) {
    emit("update:modelValue", current ? `${current}\n${token}` : token);
    return;
  }
  const start = textarea.selectionStart ?? current.length;
  const end = textarea.selectionEnd ?? start;
  const next = `${current.slice(0, start)}${token}${current.slice(end)}`;
  emit("update:modelValue", next);
  const caret = start + token.length;
  void nextTick(() => {
    textarea.focus();
    textarea.setSelectionRange(caret, caret);
    handleScroll();
  });
}

defineExpose({ insertVariable });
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
      <span class="pce-header-meta font-xs">
        {{ t("promptTemplates.editor.placeholderHint") }} ·
        {{
          t("promptTemplates.editor.summary", {
            chars: charCount,
            vars: detectedVariables.length,
          })
        }}
      </span>
    </header>

    <div v-if="!disabled" class="pce-toolbar items-center gap-8">
      <span class="pce-toolbar-label font-xs">{{
        t("promptTemplates.editor.insertVariable")
      }}</span>
      <button
        v-for="item in PROMPT_SYSTEM_VARIABLES"
        :key="item.key"
        type="button"
        class="pce-chip font-xs"
        @click="insertVariable(item.token)"
      >
        + {{ item.token }}
      </button>
    </div>

    <div class="pce-surface" :class="{ 'pce-surface--disabled': disabled }">
      <div class="pce-code-stage">
        <div ref="gutterRef" class="pce-gutter" aria-hidden="true">
          <div v-for="line in lineNumbers" :key="line" class="pce-line-no">
            {{ line }}
          </div>
        </div>
        <div class="pce-editor-wrap">
          <pre
            ref="backdropRef"
            class="pce-backdrop"
            aria-hidden="true"
          ><template
              v-for="(segment, index) in segments"
              :key="index"
            ><span
                v-if="segment.variable"
                class="pce-token"
                :class="
                  segment.variable === 'system'
                    ? 'pce-token--system'
                    : 'pce-token--custom'
                "
                >{{ segment.text }}</span
              ><template v-else>{{ segment.text }}</template></template><template v-if="trailingNewline"> </template></pre>
          <textarea
            ref="textareaRef"
            data-prompt-editor="true"
            class="pce-textarea"
            :value="modelValue"
            :disabled="disabled"
            :placeholder="t('promptTemplates.editor.placeholder')"
            :aria-label="t('promptTemplates.prompt')"
            spellcheck="false"
            wrap="off"
            @input="handleInput"
            @scroll="handleScroll"
          />
        </div>
      </div>

      <footer class="pce-footer flex-between items-center font-xs">
        <span>
          {{
            t("promptTemplates.editor.summary", {
              chars: charCount,
              vars: detectedVariables.length,
            })
          }}
        </span>
        <span>{{
          t("promptTemplates.editor.lines", { count: lineCount })
        }}</span>
      </footer>
    </div>
  </section>
</template>

<style scoped>
.prompt-content-editor {
  width: 100%;
}

.pce-header {
  flex-wrap: wrap;
  margin-bottom: 12px;
}

.pce-title-wrap {
  display: inline-flex;
}

.pce-required {
  color: var(--dm-error);
  font-weight: 600;
}

.pce-heading {
  line-height: 22px;
  font-weight: 600;
  color: var(--dm-text);
}

.pce-header-meta {
  color: var(--dm-text-3);
}

.pce-toolbar {
  display: flex;
  flex-wrap: wrap;
  margin-bottom: 10px;
}

.pce-toolbar-label {
  color: var(--dm-text-3);
}

.pce-chip {
  padding: 2px 8px;
  border: 1px solid var(--dm-border);
  border-radius: 4px;
  background: var(--dm-bg-layout);
  color: var(--dm-primary);
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  line-height: 20px;
  cursor: pointer;
  transition:
    border-color 0.2s,
    background-color 0.2s;
}

.pce-chip:hover {
  border-color: var(--dm-primary);
  background: var(--dm-bg-container);
}

.pce-surface {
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
  display: flex;
  height: 308px;
  min-height: 220px;
}

.pce-gutter {
  flex: 0 0 46px;
  overflow: hidden;
  padding: 14px 10px 14px 8px;
  border-right: 1px solid #252c3b;
  background: #131720;
  color: #64748b;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 13px;
  line-height: 22px;
  text-align: right;
  user-select: none;
}

.pce-line-no {
  height: 22px;
}

.pce-editor-wrap {
  position: relative;
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
}

.pce-backdrop,
.pce-textarea {
  box-sizing: border-box;
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  margin: 0;
  padding: 14px 16px;
  border: 0;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 13px;
  line-height: 22px;
  letter-spacing: 0;
  tab-size: 2;
  white-space: pre;
}

.pce-backdrop {
  overflow: auto;
  color: #e2e8f0;
  pointer-events: none;
  scrollbar-width: none;
}

.pce-backdrop::-webkit-scrollbar {
  display: none;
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
  padding: 8px 16px;
  border-top: 1px solid #252c3b;
  background: #141923;
  color: #94a3b8;
}
</style>
