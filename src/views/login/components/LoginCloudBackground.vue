<script setup lang="ts">
import { onMounted, onUnmounted, ref } from "vue";

const paused = ref(false);
/** 标签页隐藏时冻结云团，避免后台持续合成。 */
function handleVisibilityChange(): void {
  paused.value = document.hidden;
}
onMounted(() => {
  handleVisibilityChange();
  document.addEventListener("visibilitychange", handleVisibilityChange);
});
onUnmounted(() => {
  document.removeEventListener("visibilitychange", handleVisibilityChange);
});
</script>

<template>
  <div
    class="login-cloud-background"
    :class="{ 'lcb--paused': paused }"
    aria-hidden="true"
  >
    <div class="lcb-cloud lcb-cloud--blue"></div>
    <div class="lcb-cloud lcb-cloud--mist"></div>
    <div class="lcb-cloud lcb-cloud--cyan"></div>
    <div class="lcb-cloud lcb-cloud--mint"></div>
    <div class="lcb-cloud lcb-cloud--blue-soft"></div>
    <div class="lcb-cloud lcb-cloud--cyan-soft"></div>
  </div>
</template>

<style scoped lang="less">
/* 固定浅色画布，仅负责登录背景。 */
.login-cloud-background {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
  background: #f3f8ff;
  isolation: isolate;
}
/* 固定的中央柔光覆盖所有云团阶段，边缘保留浓色并向中心连续淡化。 */
.login-cloud-background::after {
  content: "";
  position: absolute;
  inset: 0;
  background: radial-gradient(
    ellipse at 50% 48%,
    #f7faff 0%,
    rgb(247 250 255 / 96%) 23%,
    rgb(247 250 255 / 68%) 43%,
    rgb(247 250 255 / 15%) 67%,
    transparent 90%
  );
}
/* 径向渐变形成柔边，避免整屏模糊。 */
.lcb-cloud {
  position: absolute;
  width: 62%;
  height: 72%;
  animation: lcb-gather 20s ease-in-out infinite alternate;
  border-radius: 42% 58% 63% 37% / 52% 39% 61% 48%;
  filter: blur(32px);
  will-change: transform, opacity;
}
.lcb-cloud--blue {
  top: -12%;
  left: -25%;
  background: radial-gradient(
    ellipse at 25% 45%,
    #c5d9ff 0%,
    rgb(198 219 255 / 70%) 38%,
    transparent 72%
  );
}
.lcb-cloud--mist {
  bottom: -14%;
  left: -24%;
  background: radial-gradient(ellipse, #cfe0ff 0%, transparent 70%);
  animation-duration: 26s;
  animation-delay: -17s;
}
.lcb-cloud--cyan {
  top: -10%;
  right: -25%;
  background: radial-gradient(
    ellipse at 75% 45%,
    #bde8ec 0%,
    rgb(186 231 235 / 65%) 40%,
    transparent 72%
  );
  animation-duration: 24s;
  animation-delay: -11s;
  animation-direction: alternate-reverse;
}
.lcb-cloud--mint {
  right: -24%;
  bottom: -14%;
  background: radial-gradient(ellipse, #bcebdc 0%, transparent 70%);
  animation-duration: 24s;
  animation-delay: -8s;
}
/* 色团错位呼吸与漂移形成聚散。 */
/* 云团沿边缘聚散，限制横向漂移，避免浓色进入中央亮区。 */
@keyframes lcb-gather {
  0% {
    transform: translate3d(-5%, -10%, 0) scale(1.1, 0.9) rotate(-10deg);
    opacity: 0.55;
  }
  50% {
    transform: translate3d(7%, 10%, 0) scale(0.8, 1.08) rotate(8deg);
    opacity: 0.95;
  }
  100% {
    transform: translate3d(-3%, -12%, 0) scale(1.22, 0.95) rotate(-5deg);
    opacity: 0.65;
  }
}
/* 内侧小云团制造多层轮廓，避免四个巨大色斑退化成平铺渐变。 */
.lcb-cloud--blue-soft {
  top: 24%;
  left: -16%;
  width: 38%;
  height: 46%;
  background: radial-gradient(
    ellipse at 35% 40%,
    rgb(166 198 252 / 48%),
    transparent 67%
  );
  animation-duration: 18s;
  animation-delay: -9s;
  animation-direction: alternate-reverse;
}
.lcb-cloud--cyan-soft {
  top: 35%;
  right: -17%;
  width: 42%;
  height: 52%;
  background: radial-gradient(
    ellipse at 55% 45%,
    rgb(157 222 217 / 45%),
    transparent 68%
  );
  animation-duration: 22s;
  animation-delay: -5s;
}
.lcb--paused .lcb-cloud {
  animation-play-state: paused;
}
/* 减少动态效果时保留静态云团。 */
@media (prefers-reduced-motion: reduce) {
  .lcb-cloud {
    animation: none;
    will-change: auto;
  }
}
</style>
