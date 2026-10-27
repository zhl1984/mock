<script setup lang="ts">
import { computed, ref } from "vue";
import { Button } from "ant-design-vue";
import { CheckOutlined } from "@ant-design/icons-vue";
import { useI18n } from "vue-i18n";

const props = defineProps<{ value?: string; disabled?: boolean }>();
const emit = defineEmits<{ "update:value": [value: string] }>();
const { t } = useI18n();
const picker = ref<HTMLInputElement>();

// 色卡仅是页面选择项，不改变后端已保存的颜色或增加颜色必填限制。
// 蓝色与新增标签的默认色保持一致，保证新建后能够直接显示勾选。
const presets = [
  { name: "darkRed", color: "#c00000" },
  { name: "red", color: "#ff0000" },
  { name: "gold", color: "#ffc000" },
  { name: "yellow", color: "#ffff00" },
  { name: "lime", color: "#92d050" },
  { name: "green", color: "#00b050" },
  { name: "cyan", color: "#00b0f0" },
  { name: "blue", color: "#0070c0" },
  { name: "darkBlue", color: "#002060" },
  { name: "purple", color: "#662af5" },
];

// 比较时忽略大小写；不因规范化展示而主动写回草稿。
const selectedColor = computed(() => props.value?.toLowerCase());
// 预设和自定义颜色共用同一个受控值，切换标签时不会遗留其他标签的颜色。
const swatches = computed(() =>
  presets.map((preset) => ({
    ...preset,
    selected: selectedColor.value === preset.color,
    label: t(`labelTemplate.editor.colors.presets.${preset.name}`),
    style: { backgroundColor: preset.color },
  })),
);
// 非预设的后端回显和新选颜色均放在“更多”右侧，不显示色值文本。
const customColor = computed(() =>
  selectedColor.value &&
  !presets.some((item) => item.color === selectedColor.value)
    ? selectedColor.value
    : undefined,
);
const customStyle = computed(() => ({ backgroundColor: customColor.value }));
// 原生调色盘只接受六位十六进制；兜底仅用于打开调色盘，不补写业务数据。
const pickerValue = computed(() =>
  /^#[0-9a-f]{6}$/i.test(props.value ?? "") ? props.value : "#0070c0",
);

/** 统一阻止保存期间的鼠标、键盘和迟到的调色盘事件修改草稿。 */
function handleSelect(color: string) {
  if (!props.disabled) emit("update:value", color);
}

/** 通过用户点击调用浏览器原生调色盘，无额外弹层依赖。 */
function handleMore() {
  if (!props.disabled) picker.value?.click();
}

/** 将系统调色盘最终选择回传父级，颜色仍随整页手动保存。 */
function handleCustom(event: Event) {
  const input = event.target;
  if (input instanceof HTMLInputElement) handleSelect(input.value);
}
</script>

<template>
  <div class="label-color-picker items-center gap-4">
    <button
      v-for="swatch in swatches"
      :key="swatch.color"
      type="button"
      class="lcp-swatch"
      :style="swatch.style"
      :aria-label="swatch.label"
      :aria-pressed="swatch.selected"
      :disabled="disabled"
      @click="handleSelect(swatch.color)"
    >
      <CheckOutlined v-if="swatch.selected" />
    </button>
    <span class="lcp-more-anchor">
      <Button
        type="link"
        class="lcp-more"
        :disabled="disabled"
        @click="handleMore"
      >
        {{ t("labelTemplate.editor.colors.more") }}
      </Button>
      <!-- 保留调色盘输入的实际位置，display:none 会让原生弹窗锚点退回窗口原点。 -->
      <input
        ref="picker"
        class="lcp-native"
        type="color"
        :value="pickerValue"
        :disabled="disabled"
        :aria-label="t('labelTemplate.editor.colors.picker')"
        tabindex="-1"
        @change="handleCustom"
      />
    </span>
    <span class="lcp-custom-slot">
      <button
        v-if="customColor"
        type="button"
        class="lcp-swatch"
        :style="customStyle"
        :aria-label="t('labelTemplate.editor.colors.custom')"
        aria-pressed="true"
        :disabled="disabled"
        @click="handleMore"
      >
        <CheckOutlined />
      </button>
    </span>
  </div>
</template>

<style scoped>
.label-color-picker {
  min-height: 32px;
  flex-wrap: nowrap;
  width: max-content;
  max-width: 100%;
  /* 横向滚动区为选中描边留白，避免首尾色卡外轮廓被裁剪。 */
  padding: 4px;
  overflow-x: auto;
}

.lcp-swatch {
  flex-shrink: 0;
  width: 22px;
  height: 22px;
  border: 1px solid var(--dm-border-2);
  border-radius: 2px;
  padding: 0;
  color: #fff;
  text-shadow: 0 1px 2px rgb(0 0 0 / 45%);
  cursor: pointer;
}

.lcp-swatch[aria-pressed="true"],
.lcp-swatch:focus-visible {
  outline: 2px solid var(--dm-primary);
  outline-offset: 2px;
}

.lcp-swatch:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}

.lcp-more {
  padding-inline: 4px;
}

.lcp-more-anchor {
  position: relative;
  flex-shrink: 0;
}
/* 选色前后占位不变，避免新增自定义色卡把整组颜色挤到下一行。 */
.lcp-custom-slot {
  display: flex;
  flex: 0 0 22px;
}
.lcp-native {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  opacity: 0;
  pointer-events: none;
}
</style>
