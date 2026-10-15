<script setup lang="ts">
import { computed, ref } from "vue";
import { Button as AButton } from "ant-design-vue";
import { CheckOutlined } from "@ant-design/icons-vue";
import { useI18n } from "vue-i18n";

const props = defineProps<{ value: string }>();
const emit = defineEmits<{ (event: "update:value", value: string): void }>();
const { t } = useI18n();
const nativePicker = ref<HTMLInputElement | null>(null);

// 复用原十种常用色，不引入额外色卡面板。
// 只有原生选色会替换第一枚，其余九枚的颜色和位置保持固定。
const presetColors = [
  "#c00000",
  "#ff0000",
  "#ffc000",
  "#ffff00",
  "#92d050",
  "#00b050",
  "#00b0f0",
  "#0070c0",
  "#002060",
  "#662af5",
];

// 比较和原生取色器统一使用小写，读取历史值时不改写草稿。
const currentColor = computed(() => props.value.toLowerCase());
// 非预置历史颜色恢复到自定义槽；普通预置色仍按原位置选中。
const customColor = ref<string | null>(
  presetColors.includes(currentColor.value) ? null : currentColor.value,
);
const customIsSelected = ref(customColor.value !== null);
const swatches = computed(() => {
  const colors = [
    customColor.value ?? presetColors[0]!,
    ...presetColors.slice(1),
  ];
  return colors.map((color, index) => ({
    index,
    color,
    // 原生选色可与默认色重复，通过槽位区分，避免同时选中两枚。
    selected:
      color === currentColor.value &&
      (index === 0
        ? customColor.value === null || customIsSelected.value
        : !customIsSelected.value),
    label: t("labelManagement.editor.colors.choose", { color }),
  }));
});

/** 默认色选择只改变对应槽位的选中状态，不替换第一枚自定义颜色。 */
function handleSelect(color: string, index: number): void {
  customIsSelected.value = index === 0 && customColor.value !== null;
  emit("update:value", color);
}

/** 在用户点击或键盘触发时同步打开原生调色板，省去中间浮层。 */
function handleOpenPicker(): void {
  // 不经过异步调用，保留浏览器打开原生选择器所需的用户手势。
  nativePicker.value?.click();
}

/** 原生调色板选色后即时更新；浏览器负责自身的打开和关闭状态。 */
function handleCustomInput(event: Event): void {
  const input = event.target;
  // 从原生输入事件读取值，避免在模板中进行 DOM 类型断言。
  if (input instanceof HTMLInputElement) {
    customColor.value = input.value;
    customIsSelected.value = true;
    emit("update:value", input.value);
  }
}
</script>

<template>
  <div class="label-color-picker items-center gap-8">
    <div
      class="lcp-presets flex-wrap gap-4"
      role="group"
      :aria-label="t('labelManagement.editor.colors.label')"
    >
      <button
        v-for="swatch in swatches"
        :key="swatch.index"
        type="button"
        class="lcp-swatch"
        :class="{ 'lcp-swatch--selected': swatch.selected }"
        :style="{ backgroundColor: swatch.color }"
        :aria-label="swatch.label"
        :aria-pressed="swatch.selected"
        @click="handleSelect(swatch.color, swatch.index)"
      >
        <CheckOutlined v-if="swatch.selected" aria-hidden="true" />
      </button>
    </div>
    <div class="lcp-more-control">
      <AButton
        type="link"
        class="lcp-more"
        :aria-label="t('labelManagement.editor.colors.moreLabel')"
        @click="handleOpenPicker"
      >
        {{ t("labelManagement.editor.colors.more") }}
      </AButton>
      <!-- 原生输入只用于唤起调色板；可访问和键盘入口统一由“更多”按钮提供。 -->
      <input
        ref="nativePicker"
        type="color"
        class="lcp-native"
        :value="currentColor"
        tabindex="-1"
        aria-hidden="true"
        @input="handleCustomInput"
      />
    </div>
  </div>
</template>

<style scoped lang="less">
/* 预设色与更多入口同排；窄容器只换行色卡，入口仍紧随右侧。 */
.label-color-picker {
  min-height: 34px;
  min-width: 0;
  font-weight: 400;
}
.lcp-presets {
  min-width: 0;
}
.lcp-swatch {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 20px;
  width: 20px;
  height: 20px;
  padding: 0;
  border: 1px solid var(--dm-border-2);
  border-radius: 2px;
  color: #fff;
  cursor: pointer;
}
/* 外描边区分浅色的选中状态，键盘聚焦也使用同一主题强调色。 */
.lcp-swatch--selected,
.lcp-swatch:focus-visible {
  outline: 2px solid var(--dm-primary);
  outline-offset: 1px;
}
.lcp-swatch :deep(svg) {
  filter: drop-shadow(0 1px 1px #000);
}
.lcp-more-control {
  position: relative;
  flex: 0 0 auto;
}
.lcp-more {
  height: 34px;
  padding: 0;
}
/* 保留原生输入的布局位置，使浏览器调色板锚定“更多”，同时不遮挡按钮。 */
.lcp-native {
  position: absolute;
  top: 0;
  left: 0;
  width: 1px;
  height: 34px;
  opacity: 0;
  pointer-events: none;
}
</style>
