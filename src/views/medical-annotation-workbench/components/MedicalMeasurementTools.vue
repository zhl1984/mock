<script setup lang="ts">
import {
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
  type CSSProperties,
} from "vue";
import { useI18n } from "vue-i18n";
import { MEASUREMENT_TOOLS } from "../measurementGeometry";
import type { MedicalMeasurementTool } from "../types";
import MedicalMeasurementIcon from "./MedicalMeasurementIcon.vue";
const props = defineProps<{
  tool: MedicalMeasurementTool;
  active: boolean;
  busy: boolean;
  light: boolean;
  canvasElement?: HTMLElement;
}>();
const emit = defineEmits<{
  select: [tool: MedicalMeasurementTool];
  openChange: [open: boolean];
}>();
const { t } = useI18n();
const open = ref(false);
const root = ref<HTMLElement>();
const menu = ref<HTMLElement>();
const menuStyle = ref<CSSProperties>({});
let observer: ResizeObserver | undefined;
/** 按真实按钮和面板尺寸定位，窗口或工具栏滚动时仍让尖角指向按钮中心。 */
function updatePosition(): void {
  const bounds = root.value?.getBoundingClientRect();
  const canvas = props.canvasElement?.getBoundingClientRect();
  if (bounds && root.value) {
    const style = getComputedStyle(root.value);
    const height = menu.value?.offsetHeight || 316;
    const canvasTop = canvas?.top ?? 8;
    const canvasHeight = canvas?.height ?? window.innerHeight - 16;
    const center = bounds.top + bounds.height / 2;
    // 与矩形面板相同：主体围绕按钮居中，空间不足时贴画布边界。
    const top =
      canvasTop +
      Math.max(
        0,
        Math.min(center - canvasTop - height / 2, canvasHeight - height),
      );
    // 菜单传递当前工作台令牌，Teleport避免被工具栏滚动容器裁切。
    menuStyle.value = {
      left: `${canvas?.left ?? bounds.right + 12}px`,
      top: `${top}px`,
      "--mmt-content-height": `${Math.max(0, canvasHeight - 10)}px`,
      "--mmt-arrow-top": `${Math.max(12, Math.min(bounds.top + bounds.height / 2 - top, height - 12))}px`,
      ...Object.fromEntries(
        Object.entries(
          props.light
            ? {
                "--iaw-control-border": "--dm-border",
                "--iaw-card-bg": "--iaw-light-card",
                "--iaw-text": "--iaw-light-text-primary",
                "--iaw-hover-bg": "--iaw-light-background",
              }
            : {
                "--iaw-control-border": "--iaw-control-border",
                "--iaw-card-bg": "--iaw-section-bg",
                "--iaw-text": "--iaw-text",
                "--iaw-hover-bg": "--iaw-hover-bg",
              },
        ).map(([key, token]) => [key, style.getPropertyValue(token)]),
      ),
    };
  }
}
/** 打开通知宿主选中最近工具，关闭不改变选中；挂载后校正真实高度。 */
async function toggle(): Promise<void> {
  if (props.busy) return;
  if (open.value) return close();
  updatePosition();
  open.value = true;
  emit("openChange", true);
  await nextTick();
  updatePosition();
  observeLayout();
}
/** 监听画布与菜单尺寸，覆盖PRD伸缩、工具栏换行及低高度视口。 */
function observeLayout(): void {
  observer?.disconnect();
  if (!open.value || typeof ResizeObserver === "undefined") return;
  observer ??= new ResizeObserver(reposition);
  if (props.canvasElement) observer.observe(props.canvasElement);
  if (root.value) observer.observe(root.value);
  if (menu.value) observer.observe(menu.value);
}
/** 隐藏时不读取布局，避免画布滚动的无效定位开销。 */
function reposition(): void {
  if (open.value) updatePosition();
}
/** 选择后关闭并激活测量；再次点击入口仍可重选。 */
function choose(tool: MedicalMeasurementTool): void {
  emit("select", tool);
  close();
}
/** Esc及外部点击仅关闭菜单，不触发图像编辑。 */
function close(): void {
  open.value = false;
  observer?.disconnect();
  emit("openChange", false);
}
/** 捕获外部点击不影响画布随后正常的指针操作。 */
function outside(event: PointerEvent): void {
  if (
    event.target instanceof Node &&
    !root.value?.contains(event.target) &&
    !menu.value?.contains(event.target)
  )
    close();
}
/** 菜单优先消费Esc，父页不会同时取消其他输入。 */
function keydown(event: KeyboardEvent): void {
  if (open.value && event.key === "Escape") {
    event.stopPropagation();
    event.preventDefault();
    close();
  }
}
onMounted(() => {
  document.addEventListener("pointerdown", outside);
  document.addEventListener("keydown", keydown, true);
  window.addEventListener("resize", reposition);
  window.addEventListener("scroll", reposition, true);
});
onBeforeUnmount(() => {
  observer?.disconnect();
  document.removeEventListener("pointerdown", outside);
  document.removeEventListener("keydown", keydown, true);
  window.removeEventListener("resize", reposition);
  window.removeEventListener("scroll", reposition, true);
});
watch(() => props.light, reposition);
watch(
  () => props.canvasElement,
  () => {
    observeLayout();
    reposition();
  },
);
defineExpose({ toggle, close });
watch(
  () => props.busy,
  (busy) => {
    if (busy) close();
  },
);
</script>
<template>
  <button
    ref="root"
    type="button"
    class="medical-measurement-tools mmt-trigger"
    :class="{ 'iaw-tool--active': active }"
    :disabled="busy"
    :aria-label="t('medicalWorkbench.measurement.title')"
    :title="t('medicalWorkbench.measurement.title')"
    :aria-expanded="open"
    aria-haspopup="menu"
    @click="toggle"
  >
    <MedicalMeasurementIcon :tool="tool" />
    <!-- 单一按钮根节点继承宿主的共用工具样式；浮层传送到body避免裁切。 -->
    <Teleport to="body">
      <div
        v-if="open"
        ref="menu"
        class="mmt-menu font-base"
        :style="menuStyle"
        role="menu"
        :aria-label="t('medicalWorkbench.measurement.title')"
      >
        <div class="mmt-options">
          <h3 class="mmt-title">
            {{ t("medicalWorkbench.measurement.title") }}
          </h3>
          <button
            v-for="item in MEASUREMENT_TOOLS"
            :key="item"
            type="button"
            class="mmt-option"
            role="menuitemradio"
            :aria-checked="active && item === tool"
            @click="choose(item)"
          >
            <MedicalMeasurementIcon :tool="item" /><span>{{
              t(`medicalWorkbench.measurement.tools.${item}`)
            }}</span>
          </button>
        </div>
      </div>
    </Teleport>
  </button>
</template>
<style scoped>
.medical-measurement-tools {
  position: relative;
}
.mmt-menu {
  position: fixed;
  z-index: 30;
  top: 0;
  left: 46px;
  box-sizing: border-box;
  width: 280px;
  max-width: calc(100vw - 84px);
  border: 1px solid var(--iaw-control-border);
  border-radius: 8px;
  background: var(--iaw-card-bg);
  color: var(--iaw-text);
  font-family: Avenir, Helvetica, Arial, sans-serif;
  font-size: 14px;
  font-weight: 400;
  box-shadow: 0 6px 20px rgb(0 0 0 / 18%);
}
.mmt-options {
  box-sizing: border-box;
  max-height: var(--mmt-content-height);
  padding: 12px;
  overflow-y: auto;
  scrollbar-width: none;
  border-radius: inherit;
}
.mmt-options::-webkit-scrollbar {
  display: none;
}
.mmt-title {
  margin: -12px -12px 12px;
  padding: 12px;
  border-bottom: 1px solid var(--iaw-control-border);
  color: inherit;
  font-size: 16px;
  font-weight: 700;
  line-height: 22px;
}
/* 和矩形面板相同的双层三角，保留连续边框与主题背景。 */
.mmt-menu::before,
.mmt-menu::after {
  position: absolute;
  content: "";
  top: var(--mmt-arrow-top);
  left: -10px;
  width: 0;
  height: 0;
  transform: translateY(-50%);
  border-top: 10px solid transparent;
  border-bottom: 10px solid transparent;
  border-right: 10px solid var(--iaw-control-border);
  pointer-events: none;
}
.mmt-menu::after {
  left: -9px;
  border-top-width: 9px;
  border-bottom-width: 9px;
  border-right-color: var(--iaw-card-bg);
}
.mmt-menu .mmt-option {
  display: flex;
  width: 100%;
  height: 34px;
  min-height: 34px;
  flex-direction: row;
  justify-content: flex-start;
  align-items: center;
  gap: 12px;
  padding: 0 8px;
  border: 0;
  border-radius: 3px;
  color: var(--iaw-text);
  background: transparent;
  cursor: pointer;
  text-align: left;
  font: inherit;
}
.mmt-option:hover,
.mmt-option[aria-checked="true"] {
  background: var(--iaw-hover-bg);
  color: var(--dm-primary-hover);
}
</style>
