<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { Button, ConfigProvider, Popover, Switch, theme } from "ant-design-vue";

const props = defineProps<{
  light: boolean;
  qualityMode: boolean;
  timelineVisible: boolean;
  busy: boolean;
}>();
const emit = defineEmits<{
  qualityModeChange: [enabled: boolean];
  timelineChange: [visible: boolean];
  clearData: [];
  openChange: [open: boolean];
}>();
const open = ref(false);
const trigger = ref<HTMLButtonElement>();
// 配置面板跟随工作台自己的主题，不继承管理端的浅色算法。
const settingsTheme = computed(() => ({
  algorithm: props.light ? theme.defaultAlgorithm : theme.darkAlgorithm,
  token: props.light
    ? {}
    : {
        colorBgElevated: "#162337",
        colorBgContainer: "#0d1829",
        colorText: "#dbe7f6",
        colorTextDisabled: "#8297b0",
        colorBorder: "#304763",
        colorPrimary: "#1677ff",
      },
}));

/** 将浮层显隐同步到工作台，打开时暂停画布工具快捷键。 */
function handleOpenChange(value: boolean): void {
  open.value = value;
  emit("openChange", value);
}

/** 开关只发出目标模式，由工作台负责路由及权限状态。 */
function handleQualityChange(value: boolean | string | number): void {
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

onMounted(() => document.addEventListener("keydown", handleEscape));
onBeforeUnmount(() => document.removeEventListener("keydown", handleEscape));
</script>

<template>
  <div class="annotation-workbench-settings" :class="{ 'aws--light': light }">
    <ConfigProvider :theme="settingsTheme">
      <Popover
        :open="open"
        trigger="click"
        placement="rightBottom"
        @open-change="handleOpenChange"
      >
        <template #content>
          <div class="aws-panel" role="dialog" aria-label="工作台配置">
            <div class="aws-row">
              <label for="aws-quality-mode" class="font-sm">审核模式</label>
              <Switch
                id="aws-quality-mode"
                :checked="qualityMode"
                :disabled="busy"
                size="small"
                @change="handleQualityChange"
              />
            </div>
            <div class="aws-row">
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
              :disabled="busy"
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
            width="20"
            height="20"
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
  margin-top: auto;
  padding-top: 12px;
}
.aws-trigger {
  display: grid;
  width: 32px;
  height: 32px;
  place-items: center;
  border: 1px solid transparent;
  border-radius: 4px;
  background: transparent;
  color: #91a5bd;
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
  padding: 2px 4px 4px;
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
