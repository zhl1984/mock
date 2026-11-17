<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { Button, ConfigProvider, Popover, Switch, theme } from "ant-design-vue";

const props = defineProps<{
  light: boolean;
  qualityMode: boolean;
  timelineVisible: boolean;
  busy: boolean;
  modeLocked?: boolean;
}>();
const emit = defineEmits<{
  qualityModeChange: [enabled: boolean];
  timelineChange: [visible: boolean];
  clearData: [];
  openChange: [open: boolean];
}>();
const open = ref(false);
const trigger = ref<HTMLButtonElement>();
const workspaceBottomInset = ref(0);
// 浮层纵向固定于工作区底边，横向仍由 Popover 跟随工具按钮。
const settingsStyle = computed(() => ({
  "--aws-workspace-bottom": `${workspaceBottomInset.value}px`,
}));
let canvasObserver: ResizeObserver | undefined;

/** 跟随整个工作区和工具栏尺寸更新浮层的纵向对齐偏移。 */
function updateSettingsAlignment(): void {
  const button = trigger.value;
  const canvas = button
    ?.closest(".image-annotation-workbench")
    ?.querySelector(".iaw-stage-column");
  if (button && canvas) {
    workspaceBottomInset.value =
      window.innerHeight - canvas.getBoundingClientRect().bottom;
  }
}
const settingsPopoverClass = computed(() =>
  props.light ? "aws-popover aws-popover--light" : "aws-popover",
);
// 配置面板跟随工作台自己的主题，不继承管理端的浅色算法。
const settingsTheme = computed(() => ({
  algorithm: props.light ? theme.defaultAlgorithm : theme.darkAlgorithm,
  token: props.light
    ? {}
    : {
        colorBgElevated: "#0f1726",
        colorBgContainer: "#0b1220",
        colorText: "#dce6f5",
        colorTextDisabled: "#4f5d72",
        colorBorder: "#2a405d",
        colorPrimary: "#1677ff",
      },
}));

/** 将浮层显隐同步到工作台，打开时暂停画布工具快捷键。 */
function handleOpenChange(value: boolean): void {
  if (value) updateSettingsAlignment();
  open.value = value;
  emit("openChange", value);
}

/** 开关只发出目标模式，由工作台负责路由及权限状态。 */
function handleQualityChange(value: boolean | string | number): void {
  // 真实任务的角色由业务上下文决定，设置开关不能提升编辑权限。
  if (props.modeLocked) return;
  emit("qualityModeChange", Boolean(value));
}

/** 时间轴显示独立于当前帧，重新显示时不重置标注或游标。 */
function handleTimelineChange(value: boolean | string | number): void {
  emit("timelineChange", Boolean(value));
}

/** 关闭浮层后将键盘焦点还给配置按钮，便于连续键盘操作。 */
function handleEscape(event: KeyboardEvent): void {
  if (event.key !== "Escape" || !open.value) return;
  event.preventDefault();
  handleOpenChange(false);
  trigger.value?.focus();
}

onMounted(() => {
  updateSettingsAlignment();
  canvasObserver = new ResizeObserver(updateSettingsAlignment);
  const workspace = trigger.value?.closest(".image-annotation-workbench");
  const canvas = workspace?.querySelector(".iaw-stage-column");
  const toolbar = trigger.value?.closest(".iaw-tools");
  if (canvas) canvasObserver.observe(canvas);
  if (toolbar) canvasObserver.observe(toolbar);
  if (workspace) canvasObserver.observe(workspace);
  document.addEventListener("keydown", handleEscape);
});
onBeforeUnmount(() => {
  canvasObserver?.disconnect();
  document.removeEventListener("keydown", handleEscape);
});
</script>

<template>
  <div class="annotation-workbench-settings" :class="{ 'aws--light': light }">
    <ConfigProvider :theme="settingsTheme">
      <Popover
        :open="open"
        trigger="click"
        placement="rightBottom"
        :overlay-style="settingsStyle"
        :overlay-class-name="settingsPopoverClass"
        @open-change="handleOpenChange"
      >
        <template #content>
          <div class="aws-panel" role="dialog" aria-label="工作台配置">
            <div class="aws-row">
              <label for="aws-quality-mode" class="font-sm">审核模式</label>
              <Switch
                id="aws-quality-mode"
                :checked="qualityMode"
                :disabled="busy || modeLocked"
                size="small"
                @change="handleQualityChange"
              />
            </div>
            <div v-if="!modeLocked" class="aws-row">
              <label for="aws-timeline" class="font-sm">时间轴</label>
              <Switch
                id="aws-timeline"
                :checked="timelineVisible"
                size="small"
                @change="handleTimelineChange"
              />
            </div>
            <Button
              class="aws-clear font-sm"
              :disabled="busy || modeLocked"
              block
              @click="emit('clearData')"
              >清除数据</Button
            >
          </div>
        </template>
        <button
          ref="trigger"
          type="button"
          class="aws-trigger"
          :class="{ 'aws-trigger--active': open }"
          title="工作台配置"
          aria-label="工作台配置"
          :aria-expanded="open"
          aria-haspopup="dialog"
        >
          <svg
            width="21"
            height="21"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.5"
            stroke-linecap="round"
            aria-hidden="true"
          >
            <path d="M2 5h5m4 0h11M2 12h12m4 0h4M2 19h3m4 0h13" />
            <circle cx="9" cy="5" r="2" />
            <circle cx="16" cy="12" r="2" />
            <circle cx="7" cy="19" r="2" />
          </svg>
        </button>
      </Popover>
    </ConfigProvider>
  </div>
</template>

<style scoped>
.annotation-workbench-settings {
  flex-shrink: 0;
  margin-top: auto;
  padding-top: 12px;
}
.aws-trigger {
  box-sizing: border-box;
  display: grid;
  width: 36px;
  height: 36px;
  place-items: center;
  border: 1px solid transparent;
  border-radius: 8px;
  background: transparent;
  color: var(--iaw-tool-text, #a7b5c9);
  cursor: pointer;
}
.aws--light .aws-trigger {
  color: #595959;
}
.aws-trigger:hover,
.aws-trigger:focus-visible,
.aws-trigger.aws-trigger--active {
  background: color-mix(in srgb, var(--dm-primary) 12%, transparent);
  color: var(--dm-primary);
}
.aws-panel {
  width: 216px;
  max-width: calc(100vw - 96px);
}
.aws-row {
  display: flex;
  min-height: 40px;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
}
.aws-clear {
  margin-top: 12px;
}
</style>

<!-- 浮层挂在body下，样式仅作用于本设置面板，避免影响其他Popover。 -->
<style>
.aws-popover {
  --aws-panel-bg: #0f1726;
  --aws-panel-border: #2a405d;
  position: fixed !important;
  top: auto !important;
  bottom: var(--aws-workspace-bottom);
}
.aws-popover.ant-popover-placement-rightBottom {
  padding-left: 15px;
}
.aws-popover--light {
  --aws-panel-bg: #fff;
  --aws-panel-border: var(--dm-border, #d9d9d9);
}
.aws-popover .ant-popover-inner {
  position: relative;
  box-sizing: border-box;
  padding: 16px;
  border: 1px solid var(--aws-panel-border);
  border-radius: 8px;
  background: var(--aws-panel-bg);
  box-shadow: 0 6px 20px rgb(0 0 0 / 18%);
}
.aws-popover .ant-popover-arrow {
  display: none;
}
/* 同工具配置面板的双层三角，外框不会被内容区裁切。 */
.aws-popover .ant-popover-inner::before,
.aws-popover .ant-popover-inner::after {
  position: absolute;
  top: calc(100% - 18px);
  left: -10px;
  width: 0;
  height: 0;
  content: "";
  transform: translateY(-50%);
  border-top: 10px solid transparent;
  border-bottom: 10px solid transparent;
  border-right: 10px solid var(--aws-panel-border);
  pointer-events: none;
}
.aws-popover .ant-popover-inner::after {
  left: -9px;
  border-top-width: 9px;
  border-bottom-width: 9px;
  border-right-color: var(--aws-panel-bg);
}
</style>
