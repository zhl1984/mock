<script setup lang="ts">
import { computed, ref, watch } from "vue";
import type { CodeExample } from "./codeExamples";
const props = defineProps<{
  examples: Record<string, CodeExample>;
  active: string;
}>();
const emit = defineEmits<{ select: [key: string] }>();
const fullscreen = ref(false);
const copied = ref(false);
const copyError = ref(false);
const current = computed(
  () => props.examples[props.active] || props.examples.init,
);
const options = computed(() =>
  Object.entries(props.examples).map(([value, example]) => ({
    value,
    label: example.title,
  })),
);
/** 操作切换时重置反馈，复制状态不改变按钮宽度。 */
watch(
  () => props.active,
  () => {
    copied.value = false;
    copyError.value = false;
  },
);
/** 只复制展示文本，不执行任何示例或正式写入代码。 */
async function handleCopy() {
  try {
    await navigator.clipboard.writeText(current.value?.code || "");
    copied.value = true;
    copyError.value = false;
  } catch {
    copyError.value = true;
  }
}
/** 下拉选择用于独立阅读，操作按钮也可以驱动相同的选中状态。 */
function handleSelect(value: string) {
  emit("select", value);
}
</script>
<template>
  <section
    class="scenario-code"
    :class="{ 'sc-panel--fullscreen': fullscreen }"
    @keydown.esc="fullscreen = false"
  >
    <header class="sc-toolbar">
      <div>
        <strong>操作与代码讲解</strong>
        <p class="sc-hint">点击操作自动切换；代码只展示，不执行。</p>
      </div>
      <a-space
        ><a-button @click="handleCopy">复制</a-button
        ><a-button @click="fullscreen = !fullscreen">{{
          fullscreen ? "退出全屏" : "全屏"
        }}</a-button></a-space
      >
    </header>
    <a-select
      :value="active"
      :options="options"
      class="sc-select"
      aria-label="选择代码讲解"
      @change="handleSelect"
    />
    <span class="sc-feedback" role="status">{{
      copied ? "已复制" : copyError ? "复制失败，请手动选择代码" : ""
    }}</span>
    <pre class="sc-code"><code>{{ current?.code }}</code></pre>
  </section>
</template>
<style scoped>
.scenario-code {
  border: 1px solid var(--vp-c-divider);
  border-radius: 8px;
  padding: 16px;
  min-width: 0;
  background: var(--vp-c-bg);
}
.sc-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.sc-hint {
  margin: 4px 0 12px;
  font-size: 0.75rem;
  color: var(--vp-c-text-2);
}
.sc-select {
  width: 100%;
}
.sc-feedback {
  display: block;
  min-height: 24px;
  font-size: 0.75rem;
  color: var(--vp-c-brand-1);
}
.sc-code {
  height: 430px;
  overflow: auto;
  padding: 16px;
  margin: 0;
  border-radius: 8px;
  background: var(--vp-code-block-bg);
  font-size: 0.8125rem;
  line-height: 1.8;
  tab-size: 2;
}
.sc-panel--fullscreen {
  position: fixed;
  inset: 24px;
  z-index: 1100;
  display: flex;
  flex-direction: column;
  box-shadow: var(--vp-shadow-4);
}
.sc-panel--fullscreen .sc-code {
  flex: 1;
  height: auto;
}
@media (max-width: 640px) {
  .sc-panel--fullscreen {
    inset: 8px;
  }
}
</style>
