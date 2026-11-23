<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { ConfigProvider } from "ant-design-vue";

const props = defineProps<{
  title: string;
  light?: boolean;
  /** 显式宽度为固定外框宽度；未指定的绘制面板仍适配画布上限。 */
  width?: number;
  toolsElement?: HTMLElement;
  canvasElement?: HTMLElement;
  /** AI 使用自己的按钮定位；绘制面板沿用工具栏当前选中按钮。 */
  anchorElement?: HTMLElement;
}>();
const emit = defineEmits<{ close: [] }>();
const panel = ref<HTMLElement>();
const top = ref(0);
const arrowTop = ref(32);
const contentHeight = ref<number>();
let observer: ResizeObserver | undefined;
const panelStyle = computed(() => ({
  top: `${top.value}px`,
  width: `${props.width ?? 280}px`,
  // 百分比max-width会优先压窄width，AI须同步约束最小和最大宽度。
  minWidth: props.width === undefined ? undefined : `${props.width}px`,
  maxWidth: props.width === undefined ? "100%" : `${props.width}px`,
  "--atp-arrow-top": `${arrowTop.value}px`,
  "--atp-content-height": contentHeight.value
    ? `${contentHeight.value}px`
    : undefined,
}));
const panelTheme = computed(() => ({
  components: {
    // 工具配置共用细边框焦点和白色滑块，避免各工具出现不同控件皮肤。
    Select: { controlOutline: "transparent", controlOutlineWidth: 0 },
    Slider: {
      colorBgElevated: "#fff",
      trackBg: "#1677ff",
      trackHoverBg: "#4096ff",
      handleColor: "#1677ff",
      handleActiveColor: "#4096ff",
      railBg: props.light ? "#e8e8e8" : "#3b4657",
      railHoverBg: props.light ? "#d9d9d9" : "#4b596d",
    },
  },
  token: props.light
    ? {}
    : {
        colorBgContainer: "#111c2d",
        colorBgElevated: "#111c2d",
        colorText: "#dce6f5",
        colorTextQuaternary: "#8798b1",
        colorTextDisabled: "#4f5d72",
        colorBorder: "#2a405d",
        colorPrimary: "#1677ff",
        controlItemBgActive: "#12345a",
        controlItemBgHover: "#14243a",
      },
}));

/** 面板左边沿画布，主体限制在画布中，箭头保持对准实际按钮中心。 */
function updatePosition(): void {
  const canvas = props.canvasElement?.getBoundingClientRect();
  const anchor = (
    props.anchorElement ??
    props.toolsElement?.querySelector<HTMLElement>(".iaw-tool--active")
  )?.getBoundingClientRect();
  const height = panel.value?.getBoundingClientRect().height ?? 0;
  if (!canvas) return;
  contentHeight.value = Math.max(0, canvas.height - 2);
  const center = anchor ? anchor.top + anchor.height / 2 - canvas.top : 40;
  // 靠近上下边界时只移动主体，避免面板被画布裁切。
  top.value = Math.max(
    0,
    Math.min(center - height / 2, canvas.height - height),
  );
  arrowTop.value = Math.max(12, Math.min(center - top.value, height - 12));
}
/** 触发按钮可以重复点击；AI 切换其他工具时关闭，绘制工具保留原重开逻辑。 */
function handleOutside(event: PointerEvent): void {
  const target = event.target;
  const ignored = props.anchorElement ?? props.toolsElement;
  if (
    !(target instanceof Node) ||
    panel.value?.contains(target) ||
    ignored?.contains(target)
  )
    return;
  emit("close");
}
onMounted(() => {
  updatePosition();
  if (typeof ResizeObserver !== "undefined") {
    observer = new ResizeObserver(updatePosition);
    if (props.canvasElement) observer.observe(props.canvasElement);
    if (panel.value) observer.observe(panel.value);
  }
  props.toolsElement?.addEventListener("scroll", updatePosition);
  window.addEventListener("resize", updatePosition);
  document.addEventListener("pointerdown", handleOutside);
});
onBeforeUnmount(() => {
  observer?.disconnect();
  props.toolsElement?.removeEventListener("scroll", updatePosition);
  window.removeEventListener("resize", updatePosition);
  document.removeEventListener("pointerdown", handleOutside);
});
</script>

<template>
  <section
    ref="panel"
    class="annotation-tool-panel"
    :class="{ 'atp--light': light }"
    :style="panelStyle"
    role="dialog"
    :aria-label="title"
    @pointerdown.stop
    @wheel.stop
  >
    <ConfigProvider :theme="panelTheme">
      <div class="atp-content">
        <h3 class="atp-title">{{ title }}</h3>
        <slot />
      </div>
    </ConfigProvider>
  </section>
</template>

<style scoped>
.annotation-tool-panel {
  --atp-bg: var(--iaw-section-bg, #0f1726);
  --atp-border: var(--iaw-control-border, #2a405d);
  --atp-divider: var(--iaw-card-border, #20314a);
  position: absolute;
  z-index: 30;
  left: 0;
  box-sizing: border-box;
  max-height: 100%;
  border: 1px solid var(--atp-border);
  border-radius: 8px;
  background: var(--atp-bg);
  color: var(--iaw-text, #dce6f5);
  font-family: inherit;
  font-size: 14px;
  font-weight: 400;
  box-shadow: 0 6px 20px rgb(0 0 0 / 18%);
}
/* 两层三角形成连续的细边框，横向跨越卡片之间的 12px 间距。 */
.annotation-tool-panel::before,
.annotation-tool-panel::after {
  position: absolute;
  top: var(--atp-arrow-top);
  width: 0;
  height: 0;
  content: "";
  transform: translateY(-50%);
  border-top: 10px solid transparent;
  border-bottom: 10px solid transparent;
  border-right: var(--iaw-card-gap, 12px) solid var(--atp-border);
  left: calc(-1 * var(--iaw-card-gap, 12px));
  pointer-events: none;
}
.annotation-tool-panel::after {
  left: calc(1px - var(--iaw-card-gap, 12px));
  border-top-width: 9px;
  border-bottom-width: 9px;
  border-right-color: var(--atp-bg);
}
.atp-content {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 12px;
  max-height: var(--atp-content-height, 100%);
  padding: 12px;
  overflow-y: auto;
  scrollbar-width: none;
  border-radius: inherit;
}
.atp-content::-webkit-scrollbar {
  display: none;
}
.atp-title {
  margin: -12px -12px 0;
  padding: 12px;
  border-bottom: 1px solid var(--atp-divider);
  color: inherit;
  font-size: 16px;
  font-weight: 700;
  line-height: 22px;
}
.atp-content :deep(.atp-label),
.atp-content :deep(.aip-switch) {
  font-size: 14px;
  font-weight: 400;
  line-height: 20px;
}
.atp-content :deep(.atp-select) {
  width: 100%;
}
/* AI模型与绘制方式复用等宽分段按钮，由同一主题提供选中边框和配色。 */
.atp-content :deep(.atp-methods) {
  display: flex;
}
.atp-content :deep(.atp-methods .ant-radio-button-wrapper) {
  flex: 1;
  padding: 0 6px;
  text-align: center;
  white-space: nowrap;
  font-size: inherit;
}
.atp--light {
  --atp-bg: #fff;
  --atp-border: var(--dm-border, #d9d9d9);
  --atp-divider: var(--dm-border, #d9d9d9);
  color: var(--dm-text, #262626);
}
</style>
