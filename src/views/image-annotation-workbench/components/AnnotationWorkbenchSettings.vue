<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import {
  Button,
  ConfigProvider,
  Popover,
  Slider,
  Switch,
  theme,
} from "ant-design-vue";
import { useI18n } from "vue-i18n";
import { SettingOutlined } from "@ant-design/icons-vue";
import AnnotationLabelDisplaySettings from "./AnnotationLabelDisplaySettings.vue";
import { useSettingsPopoverPosition } from "../useSettingsPopoverPosition";
import type { LabelDisplaySelection, LabelDisplayField } from "../labelDisplay";
import {
  createAnnotationDisplaySettings,
  type AnnotationDisplaySettings,
} from "../displaySettings";

const props = defineProps<{
  light: boolean;
  medical?: boolean;
  qualityMode: boolean;
  timelineVisible: boolean;
  continuousAnnotation?: boolean;
  showTrackId?: boolean;
  busy: boolean;
  clearDisabled?: boolean;
  displaySettings?: AnnotationDisplaySettings;
  showLabels?: boolean;
  showMeasurement?: boolean;
  modeLocked?: boolean;
}>();
const emit = defineEmits<{
  qualityModeChange: [enabled: boolean];
  timelineChange: [visible: boolean];
  continuousAnnotationChange: [enabled: boolean];
  clearData: [];
  openChange: [open: boolean];
  displaySettingsChange: [settings: AnnotationDisplaySettings];
  showLabelsChange: [visible: boolean];
  showMeasurementChange: [visible: boolean];
}>();
const { t } = useI18n();
const display = computed(
  () => props.displaySettings ?? createAnnotationDisplaySettings(),
);
// 行配置统一滑块范围和右侧读数，避免在模板里做数值转换。
const sliderGroups = computed(() =>
  [
    {
      key: "image",
      rows: [
        {
          key: "brightness",
          min: -100,
          max: 100,
          step: 1,
          value: display.value.brightness,
          text: String(display.value.brightness),
        },
        {
          key: "contrast",
          min: -100,
          max: 100,
          step: 1,
          value: display.value.contrast,
          text: String(display.value.contrast),
        },
      ],
    },
    {
      key: "result",
      rows: [
        {
          key: "opacity",
          min: 0,
          max: 1,
          step: 0.01,
          value: display.value.opacity,
          text: display.value.opacity.toFixed(2),
        },
        {
          key: "borderWidth",
          min: 1,
          max: 6,
          step: 1,
          value: display.value.borderWidth,
          text: `${display.value.borderWidth}px`,
        },
      ],
    },
  ].filter((group) => !props.medical || group.key !== "image"),
);
/** 数字滑块仅更新当前显示配置，不改变标注数据或保存状态。 */
function handleSliderChange(key: string, value: number | number[]): void {
  if (Array.isArray(value)) return;
  emit("displaySettingsChange", { ...display.value, [key]: value });
}
/** 平滑只调整底图采样，标签及辅助线仍保持清晰。 */
function handleSmoothingChange(value: boolean | string | number): void {
  emit("displaySettingsChange", {
    ...display.value,
    imageSmoothing: Boolean(value),
  });
}
/** 与工作台 M 快捷键共用同一显示状态。 */
function handleLabelsChange(value: boolean | string | number): void {
  emit("showLabelsChange", Boolean(value));
}
/** N键与开关共用显示配置，不写入对象自身的显隐状态。 */
function handleOnlySelectedChange(value: boolean | string | number): void {
  emit("displaySettingsChange", {
    ...display.value,
    onlySelected: Boolean(value),
  });
}
/** 与工作台 Y 快捷键共用同一白色十字辅助线。 */
function handleMeasurementChange(value: boolean | string | number): void {
  emit("showMeasurementChange", Boolean(value));
}
const open = ref(false);
const labelSettingsOpen = ref(false);
const trigger = ref<HTMLButtonElement>();
const { style: settingsStyle, update: updateSettingsAlignment } =
  useSettingsPopoverPosition(
    trigger,
    () =>
      trigger.value
        ?.closest(".annotation-workbench")
        ?.querySelector(".iaw-stage-column, .maw-canvas-column"),
    () => trigger.value?.closest(".iaw-tools"),
  );
const settingsPopoverClass = computed(() =>
  props.light ? "aws-popover aws-popover--light" : "aws-popover",
);
// 配置面板跟随工作台自己的主题，不继承管理端的浅色算法。
const settingsTheme = computed(() => ({
  algorithm: props.light ? theme.defaultAlgorithm : theme.darkAlgorithm,
  // 参考图使用高对比蓝轨道和白色滑块，避免深色算法把可操作控件压暗。
  components: {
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
  emit("openChange", value || labelSettingsOpen.value);
}

/** 从显示标签行打开居中配置，切换浮层时继续暂停画布快捷键。 */
function handleLabelSettingsOpen(): void {
  labelSettingsOpen.value = true;
  handleOpenChange(false);
}

/** 取消、关闭和 Esc 只销毁草稿，恢复画布快捷键。 */
function handleLabelSettingsCancel(): void {
  labelSettingsOpen.value = false;
  emit("openChange", open.value);
}

/** 将已确认的各类标签字段应用到共享显示配置，不触发标注保存。 */
function handleLabelSettingsConfirm(
  selection: LabelDisplaySelection,
  showAttributeNames: boolean,
  commonLabelFields: LabelDisplayField[],
): void {
  emit("displaySettingsChange", {
    ...display.value,
    labelFields: selection,
    showAttributeNames,
    commonLabelFields,
  });
  handleLabelSettingsCancel();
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
  if (event.key !== "Escape") return;
  // 从 Popover 切换到 Modal 时焦点可能仍在原按钮，显式让 Esc 放弃标签草稿。
  if (labelSettingsOpen.value) {
    event.preventDefault();
    handleLabelSettingsCancel();
    trigger.value?.focus();
    return;
  }
  if (!open.value) return;
  event.preventDefault();
  handleOpenChange(false);
  trigger.value?.focus();
}

onMounted(() => {
  updateSettingsAlignment();
  document.addEventListener("keydown", handleEscape);
});
onBeforeUnmount(() => {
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
          <div
            class="aws-panel"
            role="dialog"
            :aria-label="t('imageAnnotationSettings.panel')"
          >
            <header class="aws-title">
              {{ t("imageAnnotationSettings.title") }}
            </header>
            <section
              v-for="group in sliderGroups"
              :key="group.key"
              class="aws-section"
            >
              <h3 class="font-sm">
                {{ t(`imageAnnotationSettings.${group.key}`) }}
              </h3>
              <div v-if="group.key === 'image'" class="aws-row">
                <label for="aws-smoothing" class="font-sm">{{
                  t("imageAnnotationSettings.smoothing")
                }}</label>
                <Switch
                  id="aws-smoothing"
                  :checked="display.imageSmoothing"
                  size="small"
                  @change="handleSmoothingChange"
                />
              </div>
              <div
                v-for="row in group.rows"
                :key="row.key"
                class="annotation-slider-row font-sm"
                :class="{ 'annotation-slider-row--light': light }"
              >
                <label :id="`aws-${row.key}-label`">{{
                  t(`imageAnnotationSettings.${row.key}`)
                }}</label>
                <Slider
                  :aria-label-for-handle="
                    t(`imageAnnotationSettings.${row.key}`)
                  "
                  :value="row.value"
                  :min="row.min"
                  :max="row.max"
                  :step="row.step"
                  :aria-label="t(`imageAnnotationSettings.${row.key}`)"
                  @change="handleSliderChange(row.key, $event)"
                />
                <output :aria-labelledby="`aws-${row.key}-label`">{{
                  row.text
                }}</output>
              </div>
              <div v-if="group.key === 'result'" class="aws-row">
                <label for="aws-labels" class="aws-shortcut-label font-sm"
                  >{{ t("imageAnnotationSettings.showLabels") }}
                  <kbd>M</kbd></label
                >
                <div class="aws-label-controls">
                  <button
                    type="button"
                    class="aws-label-settings"
                    :title="t('imageAnnotationSettings.labelSettings')"
                    :aria-label="t('imageAnnotationSettings.labelSettings')"
                    @click="handleLabelSettingsOpen"
                  >
                    <SettingOutlined />
                  </button>
                  <Switch
                    id="aws-labels"
                    :checked="showLabels !== false"
                    size="small"
                    @change="handleLabelsChange"
                  />
                </div>
              </div>
              <div v-if="group.key === 'result'" class="aws-row">
                <label
                  for="aws-only-selected"
                  class="aws-shortcut-label font-sm"
                  >{{ t("imageAnnotationSettings.onlySelected") }}
                  <kbd>N</kbd></label
                >
                <Switch
                  id="aws-only-selected"
                  :checked="Boolean(display.onlySelected)"
                  size="small"
                  @change="handleOnlySelectedChange"
                />
              </div>
            </section>
            <section class="aws-section">
              <h3 class="font-sm">{{ t("imageAnnotationSettings.other") }}</h3>
              <div v-if="!medical" class="aws-row">
                <label for="aws-measurement" class="aws-shortcut-label font-sm"
                  >{{ t("imageAnnotationSettings.measurement") }}
                  <kbd>Y</kbd></label
                >
                <Switch
                  id="aws-measurement"
                  :checked="showMeasurement"
                  size="small"
                  @change="handleMeasurementChange"
                />
              </div>
              <div v-if="continuousAnnotation !== undefined" class="aws-row">
                <label for="aws-continuous-annotation" class="font-sm">{{
                  t("imageAnnotationSettings.continuousAnnotation")
                }}</label>
                <Switch
                  id="aws-continuous-annotation"
                  :checked="continuousAnnotation"
                  size="small"
                  @change="emit('continuousAnnotationChange', Boolean($event))"
                />
              </div>
            </section>
            <section class="aws-section">
              <h3 class="font-sm">
                {{ t("imageAnnotationSettings.testGroup") }}
              </h3>
              <div class="aws-row">
                <label for="aws-quality-mode" class="font-sm">{{
                  t("imageAnnotationSettings.testQuality")
                }}</label>
                <Switch
                  id="aws-quality-mode"
                  :checked="qualityMode"
                  :disabled="busy"
                  size="small"
                  @change="handleQualityChange"
                />
              </div>
              <div v-if="!medical" class="aws-row">
                <label for="aws-timeline" class="font-sm">{{
                  t("imageAnnotationSettings.testTimeline")
                }}</label>
                <Switch
                  id="aws-timeline"
                  :checked="timelineVisible"
                  size="small"
                  @change="handleTimelineChange"
                />
              </div>
              <Button
                class="aws-clear font-sm"
                :disabled="busy || clearDisabled"
                block
                @click="emit('clearData')"
                >{{ t("imageAnnotationSettings.testClear") }}</Button
              >
            </section>
          </div>
        </template>
        <button
          ref="trigger"
          type="button"
          class="aws-trigger iaw-settings-trigger"
          :class="{ 'iaw-settings-trigger--active': open }"
          :title="t('imageAnnotationSettings.panel')"
          :aria-label="t('imageAnnotationSettings.panel')"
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
      <AnnotationLabelDisplaySettings
        :open="labelSettingsOpen"
        :light="light"
        :selection="display.labelFields"
        :show-attribute-names="display.showAttributeNames"
        :common-fields="display.commonLabelFields"
        :show-track-id="showTrackId"
        @cancel="handleLabelSettingsCancel"
        @confirm="handleLabelSettingsConfirm"
      />
    </ConfigProvider>
  </div>
</template>

<style scoped lang="less">
@import "../annotation-slider.less";
.annotation-workbench-settings {
  flex-shrink: 0;
  margin-top: auto;
  padding-top: 12px;
}
.aws-panel {
  width: 100%;
  max-height: calc(var(--wsp-height, 100dvh - 76px) - 2px);
  font-size: 14px;
  font-weight: 400;
  overflow-y: auto;
  scrollbar-width: none;
}
.aws-panel::-webkit-scrollbar {
  display: none;
}
.aws-title {
  text-align: left;
  padding: 12px;
  border-bottom: 1px solid var(--aws-panel-border);
  font-size: 16px;
  font-weight: 700;
  line-height: 22px;
}
.aws-section {
  padding: 12px;
}
.aws-section + .aws-section {
  border-top: 1px solid var(--aws-panel-border);
}
.aws-section h3 {
  margin: 0 0 4px;
  color: inherit;
  font-weight: 600;
  font-size: 14px;
  line-height: 22px;
}
.aws-row label,
.aws-section .annotation-slider-row > label {
  font-size: 14px;
  font-weight: 400;
}
.aws-shortcut-label {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}
.aws-shortcut-label kbd {
  color: var(--dm-text-secondary, #8c9bb1);
  font: inherit;
}
.aws-row {
  padding-left: 8px;
  display: flex;
  min-height: 34px;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
}
.aws-clear {
  margin-top: 12px;
}
.aws-label-controls {
  display: flex;
  align-items: center;
  gap: 8px;
}
.aws-label-settings {
  display: grid;
  width: 24px;
  height: 24px;
  place-items: center;
  padding: 0;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: inherit;
  cursor: pointer;
}
.aws-label-settings:hover,
.aws-label-settings:focus-visible {
  background: color-mix(in srgb, var(--dm-primary) 12%, transparent);
  color: var(--dm-primary);
}
</style>

<!-- 浮层挂在body下，样式仅作用于本设置面板，避免影响其他Popover。 -->
<style>
.aws-popover {
  --aws-panel-bg: #0f1726;
  --aws-panel-border: #20314a;
  position: fixed !important;
  top: auto !important;
  left: var(--wsp-left) !important;
  right: auto !important;
  bottom: var(--wsp-bottom) !important;
  padding: 0 !important;
  font-family: Avenir, Helvetica, Arial, sans-serif;
  font-size: 14px;
  font-weight: 400;
}
.aws-popover--light {
  --aws-panel-bg: #fff;
  --aws-panel-border: var(--dm-border, #d9d9d9);
}
.aws-popover .ant-popover-inner {
  position: relative;
  box-sizing: border-box;
  width: min(280px, calc(100vw - var(--wsp-left, 72px) - 12px));
  padding: 0;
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
  top: calc(100% - var(--wsp-arrow-bottom, 24px));
  left: calc(-1 * var(--wsp-arrow-width, 12px));
  width: 0;
  height: 0;
  content: "";
  transform: translateY(-50%);
  border-top: 10px solid transparent;
  border-bottom: 10px solid transparent;
  border-right: var(--wsp-arrow-width, 12px) solid var(--aws-panel-border);
  pointer-events: none;
}
.aws-popover .ant-popover-inner::after {
  left: calc(1px - var(--wsp-arrow-width, 12px));
  border-top-width: 9px;
  border-bottom-width: 9px;
  border-right-color: var(--aws-panel-bg);
}
</style>
