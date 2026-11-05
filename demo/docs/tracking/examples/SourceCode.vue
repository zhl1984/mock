<script setup lang="ts">
import { ref, watch } from "vue";
import { text } from "./content";

const props = defineProps<{ code: string }>();
const copied = ref(false);
const copyError = ref(false);
// 表单改变后旧的复制结果不再对应当前代码。
watch(
  () => props.code,
  () => {
    copied.value = false;
    copyError.value = false;
  },
);
/** 复制只处理当前源码，不执行输入；失败时保留文本供手动选中。 */
async function handleCopy(code: string) {
  try {
    await navigator.clipboard.writeText(code);
    copied.value = true;
    copyError.value = false;
  } catch {
    // 不安全上下文可能没有剪贴板权限，提示手动复制。
    copyError.value = true;
  }
}
</script>

<template>
  <details class="tracking-source">
    <summary>{{ text.source }}</summary>
    <div class="ts-toolbar">
      <a-button size="small" @click="handleCopy(code)">{{
        copied ? text.copied : text.copy
      }}</a-button>
      <span v-if="copyError" role="status">{{ text.copyFailed }}</span>
    </div>
    <pre class="ts-code"><code>{{ code }}</code></pre>
  </details>
</template>

<style scoped>
.tracking-source {
  border-top: 1px solid var(--vp-c-divider);
  margin-top: 24px;
  padding-top: 16px;
}
.tracking-source summary {
  cursor: pointer;
  color: var(--vp-c-text-2);
}
.ts-toolbar {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 0;
}
.ts-code {
  overflow: auto;
  padding: 16px;
  border-radius: 8px;
  background: var(--vp-code-block-bg);
  font-size: 0.8125rem;
  line-height: 1.7;
}
</style>
