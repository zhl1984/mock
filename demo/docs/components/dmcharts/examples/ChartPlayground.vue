<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from "vue";
import type { EChartsOption } from "echarts";
import DmCharts from "@/components/Charts/index.vue";
import {
  chartTypeOptions,
  cloneDefaultOption,
  getDefaultOptionText,
  isChartDemoType,
  parseChartOption,
  type ChartDemoType,
} from "./defaultOptions";

const chartType = ref<ChartDemoType>("line");
const draft = ref(getDefaultOptionText("line"));

/**
 * JSON 对象断言为图表 option。
 * 编辑器只能产生普通对象，组件属性需要 ECharts 的声明类型。
 */
function asChartOption(value: object): EChartsOption {
  return value as EChartsOption;
}

/**
 * 已应用到图表的 option。只有替换这个引用时 DmCharts 才会重绘。
 * shallowRef 不会按字段展开 EChartsOption，否则带索引签名的配置无法再传回组件。
 */
const optionSource = shallowRef<EChartsOption>(
  asChartOption(cloneDefaultOption("line")),
);
const appliedOption = computed<EChartsOption>(() => optionSource.value);
const feedback = ref("");
const feedbackFailed = ref(false);
const editorFullscreen = ref(false);
let previousBodyOverflow = "";

/** 失败提示使用危险色，成功提示使用品牌色。 */
const feedbackClass = computed(() =>
  feedbackFailed.value ? "dcp-feedback dcp-feedback--error" : "dcp-feedback",
);

/** 全屏时铺开编辑器，普通状态下编辑框与图表同高。 */
const editorClass = computed(() =>
  editorFullscreen.value ? "dcp-editor dcp-editor--fullscreen" : "dcp-editor",
);

/** 按钮文案随全屏状态切换。 */
const fullscreenLabel = computed(() =>
  editorFullscreen.value ? "退出全屏" : "全屏",
);

/** 切换类型时恢复该类型的默认 option，并立刻按默认数据重绘。 */
function handleTypeChange(value: unknown): void {
  // 下拉组件给出的值宽于三种图表，无法识别时保持当前图和编辑内容。
  if (!isChartDemoType(value)) {
    return;
  }
  chartType.value = value;
  draft.value = getDefaultOptionText(value);
  optionSource.value = asChartOption(cloneDefaultOption(value));
  feedback.value = "";
  feedbackFailed.value = false;
}

/** 解析编辑器 JSON。通过后替换 option 引用，触发图表整份更新。 */
function handleSave(): void {
  const parsed = parseChartOption(draft.value);
  // 非法内容不写入图表，避免清掉上一次已经画出的图形。
  if (!parsed.ok) {
    feedback.value = parsed.message;
    feedbackFailed.value = true;
    return;
  }
  optionSource.value = asChartOption(parsed.option);
  feedback.value = "已按当前 Option 更新图表";
  feedbackFailed.value = false;
  // 全屏里保存成功后直接回到图表旁，错误时留在全屏继续改。
  if (editorFullscreen.value) {
    editorFullscreen.value = false;
  }
}

/** 在页面内全屏和嵌入编辑之间切换，并锁定背后页面滚动。 */
function handleToggleFullscreen(): void {
  editorFullscreen.value = !editorFullscreen.value;
}

/** Esc 只退出编辑器全屏，不改动正在编辑的 JSON。 */
function handleKeydown(event: KeyboardEvent): void {
  if (event.key !== "Escape" || !editorFullscreen.value) {
    return;
  }
  editorFullscreen.value = false;
}

// 全屏期间监听 Esc，离开页面时恢复正文滚动。
watch(editorFullscreen, (active) => {
  if (active) {
    previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeydown);
    return;
  }
  document.body.style.overflow = previousBodyOverflow;
  window.removeEventListener("keydown", handleKeydown);
});

onBeforeUnmount(() => {
  document.body.style.overflow = previousBodyOverflow;
  window.removeEventListener("keydown", handleKeydown);
});
</script>

<template>
  <section class="dcp">
    <a-form layout="vertical" size="middle">
      <a-form-item label="图表类型">
        <a-select
          class="dcp-type"
          :value="chartType"
          :options="chartTypeOptions"
          @change="handleTypeChange"
        />
      </a-form-item>
    </a-form>
    <div class="dcp-body">
      <div class="dcp-stage">
        <DmCharts :option="appliedOption" />
      </div>
      <div :class="editorClass">
        <div class="dcp-editor-frame">
          <div class="dcp-input-wrap">
            <a-button
              class="dcp-fullscreen"
              size="middle"
              @click="handleToggleFullscreen"
              >{{ fullscreenLabel }}</a-button
            >
            <a-textarea v-model:value="draft" class="dcp-input" />
          </div>
        </div>
        <div class="dcp-actions">
          <a-button type="primary" @click="handleSave">保存</a-button>
          <p v-if="feedback" :class="feedbackClass">{{ feedback }}</p>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.dcp-body {
  display: grid;
  grid-template-columns: minmax(0, 1.2fr) minmax(280px, 1fr);
  gap: 16px;
  align-items: start;
}

.dcp-stage {
  box-sizing: border-box;
  height: 360px;
  /* 图例贴着画布上沿，留出空隙避免贴到图表边框。 */
  padding-top: 20px;
  /* 组件默认色按管理端浅色表面设计，调试区固定白底便于对照。 */
  background: #fff;
  border: 1px solid var(--docs-border);
  border-radius: var(--docs-radius);
}

.dcp-editor-frame {
  box-sizing: border-box;
  /* 与图表外框同高，编辑框上下边才能和图表边框对齐。 */
  height: 360px;
}

.dcp-input-wrap {
  position: relative;
  height: 100%;
}

.dcp-fullscreen {
  position: absolute;
  z-index: 1;
  top: 8px;
  right: 14px;
}

.dcp-type {
  width: 240px;
}

.dcp-input {
  box-sizing: border-box;
  display: block;
  width: 100%;
  height: 100%;
  /* 右上角留给全屏按钮，避免盖住第一行 JSON。 */
  padding-top: 8px;
  padding-right: 94px;
  resize: none;
  font-family: var(--vp-font-family-mono);
}

.dcp-actions {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 12px;
}

.dcp-editor--fullscreen {
  position: fixed;
  z-index: 1100;
  inset: 24px;
  display: flex;
  flex-direction: column;
  padding: 16px;
  background: var(--vp-c-bg);
  border: 1px solid var(--docs-border);
  border-radius: var(--docs-radius);
  box-shadow: var(--vp-shadow-4);
}

.dcp-editor--fullscreen .dcp-editor-frame {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  height: auto;
  min-height: 0;
}

.dcp-editor--fullscreen .dcp-input-wrap {
  flex: 1 1 auto;
  height: auto;
  min-height: 0;
}

.dcp-editor--fullscreen .dcp-actions {
  margin-top: 12px;
}

.dcp-feedback {
  margin: 0;
  color: var(--vp-c-brand-1);
}

.dcp-feedback--error {
  color: var(--vp-c-danger-1);
}

@media (max-width: 960px) {
  .dcp-body {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 640px) {
  .dcp-editor--fullscreen {
    inset: 8px;
  }
}
</style>
