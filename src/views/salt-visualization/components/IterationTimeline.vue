<script setup lang="ts">
import text from "@/locales/messages/salt";
import { snapshots } from "../model";
import { activeSelection } from "../colors";
defineProps<{
  target: number;
  reduced?: boolean;
}>();
const emit = defineEmits<{
  go: [round: number];
}>();
const rounds = snapshots.map((snapshot) => snapshot.round);
const lastRound = snapshots.length - 1;
const roundLabels = text.roundLabels;
/** 原生范围控件将拖动吸附至整数快照。 */
function handleRange(event: Event) {
  emit("go", Number((event.target as HTMLInputElement).value));
}
</script>
<template>
  <div
    class="salt-timeline"
    :class="{ 'st-reduced': reduced }"
    :style="{
      '--iteration-red': activeSelection.color,
      '--iteration-halo': activeSelection.halo,
    }"
  >
    <div class="st-track">
      <div class="st-line">
        <span :style="{ width: `${(target / lastRound) * 100}%` }" />
        <div
          v-if="target < lastRound"
          :key="target"
          class="st-training"
          :class="{ 'st-training--static': reduced }"
          aria-hidden="true"
          :style="{
            left: `${(target / lastRound) * 100}%`,
            '--training-color': activeSelection.color,
          }"
        >
          <i />
        </div>
      </div>
      <div class="st-nodes">
        <button
          v-for="r in rounds"
          :key="r"
          :class="{
            'st-node--active': target === r,
            'st-node--past': target > r,
          }"
          :aria-label="`${roundLabels[r]} ${text.added} ${snapshots[r]!.newlySelectedIds.length} ${text.annotated} ${snapshots[r]!.annotatedIds.length}`"
          :title="`${text.added} +${snapshots[r]!.newlySelectedIds.length} · ${text.global} ${snapshots[r]!.annotatedIds.length}`"
          @click="emit('go', r)"
        >
          <i /><span>{{ roundLabels[r] }}</span>
        </button>
      </div>
      <input
        class="st-range"
        type="range"
        min="0"
        :max="lastRound"
        step="1"
        :value="target"
        :aria-label="text.timeline"
        @input="handleRange"
      />
    </div>
  </div>
</template>
<style scoped>
.salt-timeline {
  position: absolute;
  z-index: 4;
  left: 80px;
  right: 80px;
  bottom: 48px;
  height: 56px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: 28px;
  margin: 0;
  padding: 0;
  background: transparent;
}
.st-track {
  flex: 1;
  position: relative;
  margin: 0;
  padding-top: 5px;
}
.st-line {
  height: 1px;
  background: color-mix(in srgb, var(--salt-muted) 18%, transparent);
  position: absolute;
  left: 12px;
  right: 12px;
  top: 12px;
  transform: translateY(-50%);
}
.st-line span {
  display: block;
  height: 100%;
  background: var(--salt-blue);
  opacity: 0.75;
  transition: width 720ms cubic-bezier(0.4, 0, 0.2, 1);
}
/* 训练提示只占当前到下一轮的线段，不参与命中或改变轮次。 */
.st-training {
  background: color-mix(in srgb, var(--iteration-red) 24%, transparent);
  position: absolute;
  top: 50%;
  width: calc(100% / 9);
  height: 3px;
  transform: translateY(-50%);
  pointer-events: none;
  overflow: hidden;
}
/* 渐变亮带沿线变化，不使用离散圆点；固定容器不影响轴线布局。 */
.st-training i {
  display: block;
  width: 100%;
  height: 100%;
  background: linear-gradient(
    90deg,
    transparent 0%,
    color-mix(in srgb, var(--training-color) 18%, transparent) 30%,
    var(--training-color) 50%,
    color-mix(in srgb, var(--training-color) 18%, transparent) 70%,
    transparent 100%
  );
  background-size: 200% 100%;
  animation: st-training-flow 2.8s ease-in-out infinite;
}
@keyframes st-training-flow {
  0% {
    background-position: 150% 0;
    opacity: 0.25;
  }
  50% {
    opacity: 0.95;
  }
  100% {
    background-position: -50% 0;
    opacity: 0.25;
  }
}
.st-training--static i {
  animation: none;
  background-size: 100% 100%;
  background-position: center;
  opacity: 0.65;
}
.st-nodes {
  display: flex;
  justify-content: space-between;
  position: relative;
}
.st-nodes button {
  position: relative;
  z-index: 2;
  border: 0;
  background: transparent;
  color: var(--salt-muted);
  cursor: pointer;
  display: flex;
  align-items: center;
  flex-direction: column;
  gap: 7px;
  width: 24px;
  flex: 0 0 24px;
  padding: 0;
  font-size: 0.12rem;
  font-family: "SFMono-Regular", Consolas, "Liberation Mono", monospace;
  font-variant-numeric: tabular-nums;
}
.st-nodes i {
  position: relative;
  width: 14px;
  height: 14px;
  flex-shrink: 0;
  border: 3px solid var(--salt-panel);
  border-radius: 50%;
  background: var(--salt-secondary);
  box-shadow: 0 0 0 1px var(--salt-track);
}
.st-nodes .st-node--past i {
  background: var(--salt-blue);
}
.st-nodes .st-node--past {
  color: var(--salt-blue);
}
.st-nodes .st-node--active i {
  background: var(--iteration-red);
  box-shadow:
    0 0 0 1px var(--iteration-red),
    0 0 8px color-mix(in srgb, var(--iteration-red) 20%, transparent);
}
/* 呼吸只缩放独立光晕，节点中心及连线保持对齐。 */
.st-node--active i::after {
  content: "";
  position: absolute;
  inset: -9px;
  border-radius: 50%;
  background: color-mix(in srgb, var(--iteration-halo) 30%, transparent);
  pointer-events: none;
  animation: st-node-breathe 2.4s ease-in-out infinite;
}
@keyframes st-node-breathe {
  0%,
  100% {
    transform: scale(0.7);
    opacity: 0.3;
  }
  50% {
    transform: scale(1.2);
    opacity: 0.85;
  }
}
.st-reduced .st-node--active i::after {
  animation: none;
  transform: scale(1);
  opacity: 0.45;
}
.st-nodes .st-node--active {
  color: var(--iteration-red);
}
.st-nodes button > span {
  white-space: nowrap;
}
.st-nodes small {
  font-size: 0.12rem;
  margin-left: 4px;
  color: var(--salt-secondary);
}
.st-range {
  position: absolute;
  top: -3px;
  left: 0;
  width: 100%;
  height: 25px;
  opacity: 0;
  pointer-events: auto;
  z-index: 3;
}
.st-range:focus-visible {
  opacity: 0.8;
  pointer-events: auto;
}
.st-line {
  cursor: ew-resize;
}
.st-track:active .st-range {
  pointer-events: auto;
}
@media (max-width: 1300px) {
  .salt-timeline {
    gap: 12px;
    padding: 0;
  }
}
:global(.sv-reduced) .st-line span {
  transition: none;
}
</style>
