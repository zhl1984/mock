<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { PlusOutlined } from "@ant-design/icons-vue";
import { targetStateOptions } from "@/api/embodied-annotation-workbench/options";
import type {
  TargetObject,
  TargetKeyframe,
} from "@/api/embodied-annotation-workbench/types";
import { formatTime } from "@/api/embodied-annotation-workbench/validation";

const props = defineProps<{
  targets: TargetObject[];
  targetId?: string;
  currentMs: number;
  fps: number;
  locked: boolean;
}>();
const emit = defineEmits<{
  select: [id: string];
  update: [id: string, patch: Partial<TargetObject>];
  add: [];
  seek: [ms: number];
}>();
const { t } = useI18n();
const target = computed(() =>
  props.targets.find((item) => item.id === props.targetId),
);
const options = computed(() =>
  props.targets.map((item) => ({
    label: `${item.trackId} · ${item.name}`,
    value: item.id,
  })),
);
const categoryOptions = computed(() =>
  ["targetPackage", "targetHook"].map((key) => ({
    label: t(`embodiedWorkbench.${key}`),
    value: t(`embodiedWorkbench.${key}`),
  })),
);
const stateOptions = targetStateOptions.map((value) => ({
  label: value,
  value,
}));
const keyframe = computed(() =>
  target.value?.keyframes.reduce<TargetKeyframe | undefined>(
    (previous, frame) =>
      !previous ||
      Math.abs(frame.timeMs - props.currentMs) <
        Math.abs(previous.timeMs - props.currentMs)
        ? frame
        : previous,
    undefined,
  ),
);
const boxCaption = computed(() =>
  keyframe.value ? t("embodiedWorkbench.targetBox", keyframe.value.box) : "",
);

/** 目标选择仅改变当前查看对象，不直接改变动作的关联关系。 */
function handleSelect(value: unknown) {
  if (typeof value === "string") emit("select", value);
}
/** 所有目标字段变化均由父级按 ID 统一写入草稿。 */
function handleUpdate(patch: Partial<TargetObject>) {
  if (target.value) emit("update", target.value.id, patch);
}
/** 名称事件转换留在脚本内，模板只调用具名方法。 */
function handleName(event: Event) {
  if (event.target instanceof HTMLInputElement)
    handleUpdate({ name: event.target.value });
}
/** 对象类别只接受当前可选项，避免空值进入快照。 */
function handleCategory(value: unknown) {
  if (typeof value === "string") handleUpdate({ category: value });
}
/** 恢复的状态枚举与交互选项保持相同范围。 */
function handleState(value: unknown) {
  const state = targetStateOptions.find((option) => option === value);
  if (state) handleUpdate({ state });
}
/** 遮挡比例允许 0，输入清空时回到 0。 */
function handleOcclusion(value: unknown) {
  handleUpdate({ occlusion: Math.min(100, Math.max(0, Number(value) || 0)) });
}
/** 复选框使用 change 事件的布尔状态。 */
function handleTruncated(event: { target: { checked: boolean } }) {
  handleUpdate({ truncated: event.target.checked });
}
/** 在当前帧新增或替换关键帧，复制邻近目标框并按时间排序。 */
function handleKeyframe() {
  if (!target.value) return;
  const frame = Math.round((props.currentMs * props.fps) / 1000);
  const item: TargetKeyframe = {
    frame,
    timeMs: props.currentMs,
    box: {
      ...(keyframe.value?.box ?? { x: 34, y: 24, width: 15, height: 30 }),
    },
    visible: true,
  };
  handleUpdate({
    keyframes: [
      ...target.value.keyframes.filter((item) => item.frame !== frame),
      item,
    ].sort((a, b) => a.timeMs - b.timeMs),
  });
}
/** 关键帧列表点击定位播放器，而不是只展示一个提示。 */
function handleSeek(ms: number) {
  emit("seek", ms);
}
/** 新增目标由父级创建 ID 与关联当前动作。 */
function handleAdd() {
  emit("add");
}
</script>

<template>
  <div class="target-properties flex flex-column gap-16">
    <div class="flex-between">
      <strong>{{ t("embodiedWorkbench.targetTab") }}</strong
      ><a-button type="link" :disabled="locked" @click="handleAdd"
        ><template #icon><PlusOutlined /></template
        >{{ t("embodiedWorkbench.addTarget") }}</a-button
      >
    </div>
    <a-select
      v-if="targets.length"
      :value="targetId"
      :options="options"
      :aria-label="t('embodiedWorkbench.targetTab')"
      @change="handleSelect"
    />
    <template v-if="target">
      <div class="tp-grid">
        <label class="flex flex-column gap-6"
          ><span>{{ t("embodiedWorkbench.targetCategory") }}</span
          ><a-select
            :value="target.category"
            :options="categoryOptions"
            :disabled="locked"
            @change="handleCategory"
        /></label>
        <label class="flex flex-column gap-6"
          ><span>{{ t("embodiedWorkbench.trackId") }}</span
          ><a-input :value="target.trackId" disabled
        /></label>
      </div>
      <label class="flex flex-column gap-6"
        ><span>{{ t("embodiedWorkbench.targetName") }}</span
        ><a-input :value="target.name" :disabled="locked" @change="handleName"
      /></label>
      <div class="tp-grid">
        <label class="flex flex-column gap-6"
          ><span>{{ t("embodiedWorkbench.targetState") }}</span
          ><a-select
            :value="target.state"
            :options="stateOptions"
            :disabled="locked"
            @change="handleState"
        /></label>
        <label class="flex flex-column gap-6"
          ><span>{{ t("embodiedWorkbench.occlusion") }}</span
          ><a-input-number
            :value="target.occlusion"
            :min="0"
            :max="100"
            addon-after="%"
            :disabled="locked"
            @change="handleOcclusion"
        /></label>
      </div>
      <a-checkbox
        :checked="target.truncated"
        :disabled="locked"
        @change="handleTruncated"
        >{{ t("embodiedWorkbench.truncated") }}</a-checkbox
      >
      <div class="tp-keyframes pd-t-12">
        <div class="flex-between gap-6 m-b-8">
          <strong>{{ t("embodiedWorkbench.keyframes") }}</strong
          ><a-button :disabled="locked" @click="handleKeyframe">{{
            t("embodiedWorkbench.addKeyframe")
          }}</a-button>
        </div>
        <button
          v-for="frame in target.keyframes"
          :key="frame.frame"
          type="button"
          class="tp-keyframe flex-between pd-y-8 w-full"
          @click="handleSeek(frame.timeMs)"
        >
          <span
            >{{ t("embodiedWorkbench.frame", { frame: frame.frame }) }} ·
            {{ formatTime(frame.timeMs) }}</span
          ><a-tag :color="frame.visible ? 'success' : 'default'">{{
            t(
              frame.visible
                ? "embodiedWorkbench.visible"
                : "embodiedWorkbench.invisible",
            )
          }}</a-tag>
        </button>
      </div>
      <a-alert v-if="keyframe" type="info" show-icon :message="boxCaption" />
    </template>
    <a-empty v-else :description="t('embodiedWorkbench.noTarget')" />
  </div>
</template>

<style scoped>
.tp-title {
  font-weight: 600;
}
.tp-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}
.target-properties label > span {
  color: var(--dm-text);
  font-weight: 600;
}
.tp-grid :deep(.ant-select),
.tp-grid :deep(.ant-input-number) {
  width: 100%;
}
.tp-keyframes {
  border-top: 1px solid var(--dm-border-2);
}
.tp-keyframe {
  background: transparent;
  border: 0;
  border-bottom: 1px solid var(--dm-border-2);
  text-align: left;
  color: var(--dm-text-2);
  cursor: pointer;
}
</style>
