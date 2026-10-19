<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from "vue";
import { useI18n } from "vue-i18n";
import { message } from "ant-design-vue";
import {
  PlayCircleFilled,
  PauseOutlined,
  StepBackwardOutlined,
  StepForwardOutlined,
  FullscreenOutlined,
  EyeOutlined,
  OneToOneOutlined,
  ExpandOutlined,
  ClockCircleOutlined,
  EditOutlined,
} from "@ant-design/icons-vue";
import type { BoundingBox, ClipAnnotation } from "../domain/model";
import type { MediaSession } from "../composables/useMediaLibrary";
import { frameAtPresentedTime } from "../domain/frames";
import { displayGeometry } from "../media/geometry";
import { formatTimestamp } from "../utils";
const props = defineProps<{
  session?: MediaSession;
  clip?: ClipAnnotation;
  targetId: string;
  editing: boolean;
}>();
const emit = defineEmits<{
  frame: [index: number];
  busy: [value: boolean];
  box: [id: string, bbox: BoundingBox];
  selectTarget: [id: string];
  locate: [];
  edit: [];
}>();
const { t } = useI18n();
const root = ref<HTMLElement>();
const stage = ref<HTMLElement>();
const canvas = ref<HTMLCanvasElement>();
const video = ref<HTMLVideoElement>();
const frame = ref(0);
const busy = ref(false);
const playing = ref(false);
const showCanvas = ref(true);
const layer = ref(true);
const mode = ref<"contain" | "cover">("cover");
const speed = ref(1);
const size = ref({ width: 1, height: 1 });
const failure = ref("");
const draftBox = ref<BoundingBox>();
let request = 0;
let callback = 0;
let observer: ResizeObserver | undefined;
let playedFrame = 0;
let drag:
  | { id: string; origin: [number, number]; box?: BoundingBox; handle: string }
  | undefined;
const geometry = computed(() =>
  displayGeometry(
    size.value.width,
    size.value.height,
    props.session?.video.width ?? 16,
    props.session?.video.height ?? 9,
    mode.value,
  ),
);
const sceneStyle = computed(() => ({
  left: `${geometry.value.left}px`,
  top: `${geometry.value.top}px`,
  width: `${geometry.value.width}px`,
  height: `${geometry.value.height}px`,
}));
const editingAllowed = computed(
  () =>
    !!props.session &&
    !busy.value &&
    !playing.value &&
    props.clip?.keyframe?.index === frame.value &&
    props.editing &&
    layer.value,
);
const boxes = computed(() =>
  !layer.value ||
  playing.value ||
  busy.value ||
  props.clip?.keyframe?.index !== frame.value
    ? []
    : props.clip.targets.flatMap((target) => {
        const box =
          target.id === props.targetId && draftBox.value
            ? draftBox.value
            : target.bbox;
        return box
          ? [
              {
                ...target,
                box,
                style: {
                  left: `${box[0] * 100}%`,
                  top: `${box[1] * 100}%`,
                  width: `${box[2] * 100}%`,
                  height: `${box[3] * 100}%`,
                },
              },
            ]
          : [];
      }),
);
const showDraftBox = computed(
  () =>
    draftBox.value &&
    !boxes.value.some((target) => target.id === props.targetId),
);
const stamp = computed(() =>
  formatTimestamp(
    (props.session?.video.table.frames[frame.value]?.ptsTicks ?? 0) /
      (props.session?.video.table.timescale ?? 1),
  ),
);
const handles = ["nw", "ne", "sw", "se"];
// 播放器按钮、提示浮层与倍速菜单共享深蓝半透明底色。
const playerOverlayColor = "rgba(15, 32, 57, 0.82)";
// 倍速浮层使用独立令牌，避免深色菜单影响工作台其他选择器。
const speedMenuTheme = {
  token: {
    colorBgElevated: playerOverlayColor,
    colorText: "#fff",
    // Select 展开时使用占位文字令牌显示当前值，保持播放器入口白字。
    colorTextPlaceholder: "#fff",
    controlItemBgHover: "rgba(255, 255, 255, 0.12)",
    controlItemBgActive: "transparent",
    controlItemBgActiveHover: "rgba(255, 255, 255, 0.12)",
    borderRadiusLG: 6,
    fontSize: 12,
  },
};
const speedOptions = [0.5, 1, 1.5, 2].map((value) => ({
  value,
  label: `${value}×`,
}));
/** Canvas真正完成绘制后才发布确认帧，旧请求关闭位图但不更新画面。 */
async function seek(index: number): Promise<number> {
  const session = props.session;
  if (!session) throw new Error(t("embodiedWorkspace.unbound"));
  const current = ++request;
  busy.value = true;
  emit("busy", true);
  video.value?.pause();
  playing.value = false;
  const target = Math.max(
    0,
    Math.min(session.video.table.frames.length - 1, index),
  );
  try {
    const bitmap = await session.client.seek(target);
    try {
      if (current !== request || session !== props.session) return frame.value;
      await nextTick();
      if (!canvas.value) throw new Error("Canvas unavailable");
      canvas.value.width = session.video.width;
      canvas.value.height = session.video.height;
      canvas.value.getContext("2d")!.drawImage(bitmap, 0, 0);
      showCanvas.value = true;
      frame.value = target;
      playedFrame = target;
      emit("frame", target);
      failure.value = "";
    } finally {
      bitmap.close();
    }
    return target;
  } catch (error) {
    if (current === request) {
      failure.value = error instanceof Error ? error.message : String(error);
      throw error;
    }
    return frame.value;
  } finally {
    if (current === request) {
      busy.value = false;
      emit("busy", false);
    }
  }
}
/** 播放后的暂停以最后已呈现mediaTime映射，再执行精确源帧解码。 */
async function freeze(): Promise<number> {
  return await seek(playing.value ? playedFrame : frame.value);
}
/** 逐帧在真实呈现索引上前后移动，不按固定秒增量。 */
async function step(delta: number): Promise<void> {
  const current = await freeze();
  await seek(current + delta);
}
/** 普通播放仅用真实媒体时钟，不按业务时长比例拉伸时间。 */
async function togglePlay(): Promise<void> {
  if (!video.value || !props.session || busy.value) return;
  if (playing.value) {
    await freeze();
    return;
  }
  video.value.currentTime =
    props.session.video.table.frames[frame.value]!.ptsTicks /
    props.session.video.table.timescale;
  video.value.playbackRate = speed.value;
  try {
    playing.value = true;
    await video.value.play();
  } catch (error) {
    playing.value = false;
    message.error(String(error));
  }
}
/** 帧回调只同步真实已呈现画面；timeupdate不作为标注真值。 */
function observePlayback(): void {
  if (!video.value) return;
  callback = video.value.requestVideoFrameCallback((_now, metadata) => {
    if (playing.value && props.session) {
      playedFrame = frameAtPresentedTime(
        props.session.video.table,
        metadata.mediaTime,
      );
      frame.value = playedFrame;
      emit("frame", playedFrame);
      showCanvas.value = false;
    }
    observePlayback();
  });
}
/** 全屏覆盖整个播放器和标注控件，失败反馈而不是伪造全屏态。 */
async function fullscreen(): Promise<void> {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await root.value?.requestFullscreen();
  } catch (error) {
    message.error(String(error));
  }
}
/** 把指针映射回源图像归一化坐标，黑边起笔拒绝，拖动中钳制。 */
function point(event: PointerEvent, clamp = true): [number, number] | null {
  const rect = stage.value!.getBoundingClientRect();
  const g = geometry.value;
  const x = (event.clientX - rect.left - g.left) / g.width;
  const y = (event.clientY - rect.top - g.top) / g.height;
  if (!clamp && (x < 0 || y < 0 || x > 1 || y > 1)) return null;
  return [Math.max(0, Math.min(1, x)), Math.max(0, Math.min(1, y))];
}
/** 已有框仅移动选中目标；空白起笔为当前目标绘制真实框。 */
function start(
  event: PointerEvent,
  id = props.targetId,
  handle = "draw",
): void {
  if (id) emit("selectTarget", id);
  if (!editingAllowed.value || !id) return;
  const origin = point(event, false);
  if (!origin) return;
  event.preventDefault();
  event.stopPropagation();
  stage.value!.setPointerCapture(event.pointerId);
  const box = props.clip?.targets.find((target) => target.id === id)?.bbox;
  drag = { id, origin, box: box ? [...box] : undefined, handle };
}
/** 缩放下限为源图一像素；每次pointermove只改变局部预览，不写历史。 */
function move(event: PointerEvent): void {
  if (!drag || !props.session) return;
  const position = point(event)!;
  const [x, y] = position;
  const [ox, oy] = drag.origin;
  const minW = 1 / props.session.video.width,
    minH = 1 / props.session.video.height;
  if (drag.handle === "draw" || !drag.box) {
    draftBox.value = [
      Math.min(x, ox),
      Math.min(y, oy),
      Math.abs(x - ox),
      Math.abs(y - oy),
    ];
    return;
  }
  const [bx, by, bw, bh] = drag.box;
  const dx = x - ox,
    dy = y - oy;
  if (drag.handle === "move") {
    draftBox.value = [
      Math.max(0, Math.min(1 - bw, bx + dx)),
      Math.max(0, Math.min(1 - bh, by + dy)),
      bw,
      bh,
    ];
    return;
  }
  let left = bx,
    top = by,
    right = bx + bw,
    bottom = by + bh;
  if (drag.handle.includes("w"))
    left = Math.max(0, Math.min(right - minW, bx + dx));
  if (drag.handle.includes("e"))
    right = Math.min(1, Math.max(left + minW, right + dx));
  if (drag.handle.includes("n"))
    top = Math.max(0, Math.min(bottom - minH, by + dy));
  if (drag.handle.includes("s"))
    bottom = Math.min(1, Math.max(top + minH, bottom + dy));
  draftBox.value = [left, top, right - left, bottom - top];
}
/** 一次拖动释放产生一次业务命令，取消不修改原目标。 */
function finish(event: PointerEvent): void {
  if (
    drag &&
    draftBox.value &&
    props.session &&
    event.type !== "pointercancel" &&
    draftBox.value[2] >= 1 / props.session.video.width &&
    draftBox.value[3] >= 1 / props.session.video.height
  )
    emit("box", drag.id, draftBox.value);
  if (stage.value?.hasPointerCapture(event.pointerId))
    stage.value.releasePointerCapture(event.pointerId);
  drag = undefined;
  draftBox.value = undefined;
}
/** UI命令统一捕获错误，避免异步点击产生未处理拒绝。 */
function action(command: () => Promise<unknown>): void {
  void command().catch((error: unknown) => message.error(String(error)));
}
function previous(): void {
  action(() => step(-1));
}
function next(): void {
  action(() => step(1));
}
function play(): void {
  action(togglePlay);
}
function ended(): void {
  action(() => seek((props.session?.video.table.frames.length ?? 1) - 1));
}
function changeSpeed(value: number): void {
  speed.value = value;
  if (video.value) video.value.playbackRate = value;
}
watch(
  () => props.session,
  async () => {
    request++;
    frame.value = 0;
    playing.value = false;
    failure.value = "";
    busy.value = false;
    emit("busy", false);
    if (props.session) {
      await nextTick();
      action(() =>
        seek(props.clip?.keyframe?.index ?? props.clip?.startFrame ?? 0),
      );
    }
  },
  { immediate: true },
);
watch(
  () => props.clip?.id,
  () => {
    drag = undefined;
    draftBox.value = undefined;
  },
);
onMounted(() => {
  observer = new ResizeObserver((entries) => {
    const r = entries[0]!.contentRect;
    size.value = { width: r.width, height: r.height };
  });
  observer.observe(stage.value!);
  observePlayback();
});
onBeforeUnmount(() => {
  request++;
  observer?.disconnect();
  video.value?.cancelVideoFrameCallback(callback);
  video.value?.pause();
});
defineExpose({ seek, freeze, step, togglePlay });
</script>
<template>
  <section
    ref="root"
    class="embodied-video-workspace"
    :style="{ '--evw-overlay-bg': playerOverlayColor }"
    :aria-label="session?.file.name || t('embodiedWorkspace.rgb')"
  >
    <div
      ref="stage"
      class="evw-stage"
      @pointerdown="start"
      @pointermove="move"
      @pointerup="finish"
      @pointercancel="finish"
    >
      <div class="evw-scene" :style="sceneStyle">
        <video
          ref="video"
          :src="session?.url"
          muted
          playsinline
          preload="auto"
          @ended="ended"
        />
        <canvas v-show="showCanvas" ref="canvas" class="evw-canvas" />
        <div
          v-for="target in boxes"
          :key="target.id"
          class="evw-box"
          :class="{ 'evw-box--selected': target.id === targetId }"
          :style="target.style"
          @pointerdown.stop="start($event, target.id, 'move')"
        >
          <span class="evw-target-label">{{
            target.name || t("embodiedWorkspace.target")
          }}</span>
          <i
            v-for="handle in handles"
            v-show="editingAllowed && target.id === targetId"
            :key="handle"
            class="evw-handle"
            :class="`evw-handle--${handle}`"
            @pointerdown.stop="start($event, target.id, handle)"
          />
        </div>
        <div
          v-if="showDraftBox && draftBox"
          class="evw-draft"
          :style="{
            left: `${draftBox[0] * 100}%`,
            top: `${draftBox[1] * 100}%`,
            width: `${draftBox[2] * 100}%`,
            height: `${draftBox[3] * 100}%`,
          }"
        />
      </div>
      <div class="evw-camera-info">
        <span>{{ t("embodiedWorkspace.camera") }}</span
        ><span v-if="session"
          >{{ session.video.width }} × {{ session.video.height }} ·
          {{
            t("embodiedWorkspace.frameTotal", {
              total: session.video.table.frames.length,
            })
          }}</span
        >
      </div>
      <div class="evw-target-tools" @pointerdown.stop>
        <a-tooltip
          :color="playerOverlayColor"
          :title="t('embodiedWorkspace.locate')"
          ><a-button
            type="text"
            class="evw-control-button"
            :disabled="!session || !clip?.keyframe"
            :aria-label="t('embodiedWorkspace.locate')"
            @click="emit('locate')"
            ><ClockCircleOutlined /></a-button
        ></a-tooltip>
        <a-tooltip
          :color="playerOverlayColor"
          :title="t('embodiedWorkspace.editBox')"
          ><a-button
            type="text"
            class="evw-control-button"
            :class="{ 'evw-control-button--active': editing }"
            :disabled="!session || !clip?.keyframe || !targetId"
            :aria-label="t('embodiedWorkspace.editBox')"
            @click="emit('edit')"
            ><EditOutlined /></a-button
        ></a-tooltip>
      </div>
      <div v-if="!session || failure" class="evw-error">
        <span>{{ failure || t("embodiedWorkspace.videoPlaceholder") }}</span>
      </div>
      <div v-if="busy" class="evw-decoding">
        {{ t("embodiedWorkspace.decoding") }}
      </div>
    </div>
    <footer class="evw-controls">
      <div class="evw-playback">
        <a-tooltip
          :color="playerOverlayColor"
          :title="t('embodiedWorkspace.previousFrame')"
          ><a-button
            type="text"
            class="evw-control-button"
            :disabled="!session || busy || frame === 0"
            :aria-label="t('embodiedWorkspace.previousFrame')"
            @click="previous"
            ><StepBackwardOutlined /></a-button
        ></a-tooltip>
        <a-tooltip
          :color="playerOverlayColor"
          :title="
            t(playing ? 'embodiedWorkspace.pause' : 'embodiedWorkspace.play')
          "
          ><a-button
            type="text"
            class="evw-control-button"
            :disabled="!session || busy"
            :aria-label="
              t(playing ? 'embodiedWorkspace.pause' : 'embodiedWorkspace.play')
            "
            @click="play"
            ><PauseOutlined v-if="playing" /><PlayCircleFilled
              v-else /></a-button
        ></a-tooltip>
        <a-tooltip
          :color="playerOverlayColor"
          :title="t('embodiedWorkspace.nextFrame')"
          ><a-button
            type="text"
            class="evw-control-button"
            :disabled="
              !session ||
              busy ||
              frame >= (session?.video.table.frames.length ?? 1) - 1
            "
            :aria-label="t('embodiedWorkspace.nextFrame')"
            @click="next"
            ><StepForwardOutlined /></a-button
        ></a-tooltip>
      </div>
      <span class="evw-clock"
        >{{ stamp }} ·
        {{
          t("embodiedWorkspace.framePosition", {
            current: frame,
            total: session?.video.table.frames.length ?? 0,
          })
        }}</span
      >
      <div class="evw-view-tools">
        <a-config-provider :theme="speedMenuTheme">
          <a-select
            class="evw-speed"
            :show-arrow="false"
            :bordered="false"
            :value="speed"
            :options="speedOptions"
            :dropdown-match-select-width="56"
            :aria-label="t('embodiedWorkspace.speed')"
            placement="topRight"
            @update:value="changeSpeed"
          >
            <template #option="option">
              <span
                class="evw-speed-option"
                :class="{
                  'evw-speed-option--selected': option.value === speed,
                }"
                >{{ option.label }}</span
              >
            </template>
          </a-select>
        </a-config-provider>
        <a-tooltip
          :color="playerOverlayColor"
          :title="t('embodiedWorkspace.fit')"
          ><a-button
            type="text"
            class="evw-control-button"
            :aria-label="t('embodiedWorkspace.fit')"
            @click="mode = 'contain'"
            ><OneToOneOutlined /></a-button
        ></a-tooltip>
        <a-tooltip
          :color="playerOverlayColor"
          :title="t('embodiedWorkspace.cover')"
          ><a-button
            type="text"
            class="evw-control-button"
            :aria-label="t('embodiedWorkspace.cover')"
            @click="mode = 'cover'"
            ><ExpandOutlined /></a-button
        ></a-tooltip>
        <a-tooltip
          :color="playerOverlayColor"
          :title="t('embodiedWorkspace.showLayer')"
          ><a-button
            type="text"
            class="evw-control-button"
            :aria-label="t('embodiedWorkspace.showLayer')"
            :aria-pressed="layer"
            @click="layer = !layer"
            ><EyeOutlined /></a-button
        ></a-tooltip>
        <a-tooltip
          :color="playerOverlayColor"
          :title="t('embodiedWorkspace.fullscreen')"
          ><a-button
            type="text"
            class="evw-control-button"
            :aria-label="t('embodiedWorkspace.fullscreen')"
            @click="fullscreen"
            ><FullscreenOutlined /></a-button
        ></a-tooltip>
      </div>
    </footer>
  </section>
</template>
<style scoped>
.embodied-video-workspace {
  position: relative;
  display: flex;
  flex-direction: column;
  height: 100%;
  color: #fff;
  background: #111827;
  border-radius: 8px;
  overflow: hidden;
}
.evw-stage {
  position: relative;
  flex: 1;
  min-height: 0;
  overflow: hidden;
  touch-action: none;
}
.evw-scene {
  position: absolute;
}
.evw-scene video,
.evw-canvas {
  position: absolute;
  width: 100%;
  height: 100%;
  inset: 0;
}
.evw-box,
.evw-draft {
  position: absolute;
  border: 2px solid #60a5fa;
  box-sizing: border-box;
  cursor: move;
}
.evw-draft {
  pointer-events: none;
}
.evw-box--selected {
  border-color: #38bdf8;
}
.evw-target-label {
  position: absolute;
  bottom: calc(100% + 5px);
  left: -2px;
  background: #0284c7;
  padding: 2px 6px;
  white-space: nowrap;
}
.evw-handle {
  position: absolute;
  width: 8px;
  height: 8px;
  background: white;
  border: 1px solid #0284c7;
}
.evw-handle--nw {
  left: -5px;
  top: -5px;
  cursor: nwse-resize;
}
.evw-handle--ne {
  right: -5px;
  top: -5px;
  cursor: nesw-resize;
}
.evw-handle--sw {
  left: -5px;
  bottom: -5px;
  cursor: nesw-resize;
}
.evw-handle--se {
  right: -5px;
  bottom: -5px;
  cursor: nwse-resize;
}
.evw-camera-info {
  position: absolute;
  left: 12px;
  top: 12px;
  display: flex;
  flex-direction: row;
  gap: 12px;
  pointer-events: none;
  text-shadow: 0 1px 4px #0008;
  background: transparent;
  padding: 4px 6px;
  border-radius: 4px;
}
.evw-target-tools {
  position: absolute;
  right: 8px;
  top: 8px;
  display: flex;
}
.evw-controls {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  z-index: 3;
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: end;
  min-height: 64px;
  padding: 16px 4px 8px 8px;
  background: linear-gradient(transparent, rgba(0, 0, 0, 0.65));
}
.evw-clock {
  grid-column: 1;
  grid-row: 1;
  align-self: center;
  font-size: 0.12rem;
}
.evw-playback {
  grid-column: 2;
  grid-row: 1;
  display: flex;
}
.evw-view-tools {
  justify-self: end;
  grid-column: 3;
  grid-row: 1;
  display: flex;
  justify-content: flex-end;
}
.evw-view-tools .evw-speed {
  order: 2;
}
.evw-speed {
  border-radius: 6px;
}
.evw-speed:not(.ant-select-disabled):hover,
.evw-speed:not(.ant-select-disabled):focus-within {
  background: var(--evw-overlay-bg);
}
.evw-speed-option {
  display: block;
  text-align: center;
  color: #fff;
  font-weight: 400;
}
.evw-speed-option--selected {
  color: var(--dm-primary);
}
.evw-speed :deep(.ant-select-selector) {
  background: transparent !important;
  border: 0 !important;
  color: white;
  box-shadow: none !important;
}
@media (max-width: 1500px) {
  .evw-controls {
    grid-template-columns: 1fr auto;
    row-gap: 2px;
  }
  .evw-clock {
    grid-column: 1 / -1;
    grid-row: 1;
  }
  .evw-playback {
    grid-column: 1;
    grid-row: 2;
  }
  .evw-view-tools {
    grid-column: 2;
    grid-row: 2;
  }
}
.evw-control-button {
  width: 36px;
  height: 36px;
  flex: none;
  padding: 0;
  color: #fff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 6px;
}
.evw-control-button :deep(svg) {
  width: 16px;
  height: 16px;
}
.evw-control-button:not(:disabled):hover,
.evw-control-button:not(:disabled):focus-visible,
.evw-control-button--active {
  color: #fff;
  background: var(--evw-overlay-bg);
}
.evw-control-button:disabled {
  color: #64748b;
}
.evw-clock {
  white-space: nowrap;
  margin: 0 4px;
}
.evw-speed {
  width: 40px;
  flex: none;
}
.evw-error {
  position: absolute;
  inset: 0;
  display: grid;
  place-content: center;
  padding: 24px;
  background: #111827;
  color: #cbd5e1;
}
.evw-decoding {
  position: absolute;
  bottom: 12px;
  left: 12px;
  background: rgba(0, 0, 0, 0.6);
  padding: 4px 8px;
}
</style>
