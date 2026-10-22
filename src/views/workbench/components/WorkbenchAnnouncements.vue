<script setup lang="ts">
import { computed, onScopeDispose, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import type { WorkbenchAnnouncement } from "@/api/workbench";
import { formatDate } from "@/utils/format";

const props = defineProps<{
  items: WorkbenchAnnouncement[];
}>();

const { t } = useI18n();

/** 两条公告之间的停留时间，不含滚动本身。 */
const SWITCH_INTERVAL_MS = 8000;
/** 与样式过渡时长对齐，过渡事件丢失时仍切到下一条。 */
const SLIDE_FALLBACK_MS = 500;

interface AnnouncementView extends WorkbenchAnnouncement {
  tag: string;
  publishedAtDisplay: string;
}

interface AnnouncementSlide extends AnnouncementView {
  slideKey: string;
}

const expanded = ref(false);
const currentIndex = ref(0);
const sliding = ref(false);
let timerId = 0;
let slideFallbackId = 0;

/** 置顶与普通公告使用不同标签，正文仍取接口原文。 */
function resolveTag(pinned: boolean): string {
  return pinned
    ? t("workbench.announcements.pinned")
    : t("workbench.announcements.normal");
}

/** 发布时间只展示年月日；空值或非法日期回退为占位符。 */
function resolvePublishedAtDisplay(publishedAt: string): string {
  return formatDate(publishedAt);
}

/** 补齐标签和发布日期，收起轮播与展开列表共用。 */
function toAnnouncementView(item: WorkbenchAnnouncement): AnnouncementView {
  return {
    ...item,
    tag: resolveTag(item.pinned),
    publishedAtDisplay: resolvePublishedAtDisplay(item.publishedAt),
  };
}

/** 当前条和下一条例在视口里上下排列，滚动时只露出下一条。 */
const slideItems = computed<AnnouncementSlide[]>(() => {
  const list = props.items;
  if (!list.length) return [];
  const current = list[currentIndex.value] ?? list[0];
  const upcoming = list[(currentIndex.value + 1) % list.length] ?? current;
  // 下标落空时不排两条，避免把空公告送进视图。
  if (!current || !upcoming) return [];
  // 槽位 key 固定，切条时只换文案并复位位移，避免节点重建造成闪动。
  return [current, upcoming].map((item, index) => ({
    ...toAnnouncementView(item),
    slideKey: index === 0 ? "current" : "next",
  }));
});

/** 展开列表沿用同一套标签和发布日期。 */
const listItems = computed(() =>
  props.items.map((item) => toAnnouncementView(item)),
);

function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function stopTimer() {
  if (!timerId) return;
  window.clearInterval(timerId);
  timerId = 0;
}

function clearSlideFallback() {
  if (!slideFallbackId) return;
  window.clearTimeout(slideFallbackId);
  slideFallbackId = 0;
}

/**
 * 滚动结束后改当前下标，并立刻取消位移动画。
 * 下标和动画在同一次渲染里更新，视口会停在新的当前条，而不是停在半截。
 */
function commitSlide() {
  if (!sliding.value) return;
  const total = props.items.length;
  // 列表在滚动中被清空时只结束动画，避免对 0 取余。
  if (total > 0) {
    currentIndex.value = (currentIndex.value + 1) % total;
  }
  sliding.value = false;
  clearSlideFallback();
}

/** 切到下一条。减少动态效果时直接换文案；正在滚动时本轮跳过。 */
function playNext() {
  if (expanded.value || document.hidden || props.items.length < 2) return;
  if (prefersReducedMotion()) {
    currentIndex.value = (currentIndex.value + 1) % props.items.length;
    return;
  }
  if (sliding.value) return;
  sliding.value = true;
  clearSlideFallback();
  slideFallbackId = window.setTimeout(commitSlide, SLIDE_FALLBACK_MS);
}

/** 只接受轨道自身的位移动画结束，避免子元素冒泡把下标多加一次。 */
function handleSlideEnd(event: TransitionEvent) {
  if (event.target !== event.currentTarget) return;
  if (event.propertyName !== "transform") return;
  commitSlide();
}

/** 展开后停住轮播，当前下标留给收起时继续使用。 */
function handleExpand() {
  expanded.value = true;
  sliding.value = false;
  clearSlideFallback();
  stopTimer();
}

/** 回到单条展示，从离开时的那一条重新计 8 秒。 */
function handleCollapse() {
  expanded.value = false;
  startTimer();
}

/** 展开或不足两条时不轮播。重复调用会先清掉旧计时器。 */
function startTimer() {
  stopTimer();
  if (expanded.value || props.items.length < 2) return;
  timerId = window.setInterval(playNext, SWITCH_INTERVAL_MS);
}

// 条数变化时把下标收回范围内，并按最新状态决定是否继续轮播。
watch(
  [() => props.items.length, expanded],
  () => {
    if (currentIndex.value >= props.items.length) currentIndex.value = 0;
    startTimer();
  },
  { immediate: true },
);

onScopeDispose(() => {
  stopTimer();
  clearSlideFallback();
});
</script>

<template>
  <section
    v-if="items.length"
    class="workbench-announcements"
    :aria-label="$t('workbench.announcements.label')"
  >
    <div v-if="!expanded" class="wa-row">
      <div class="wa-viewport">
        <div
          class="wa-track"
          :class="{ 'wa-track--sliding': sliding }"
          @transitionend="handleSlideEnd"
        >
          <p v-for="item in slideItems" :key="item.slideKey" class="wa-line">
            <span class="wa-tag font-xs">{{ item.tag }}</span>
            <span class="wa-text font-base">{{ item.content }}</span>
            <time class="wa-time font-base" :datetime="item.publishedAt">{{
              item.publishedAtDisplay
            }}</time>
          </p>
        </div>
      </div>
      <button
        type="button"
        class="wa-action font-base"
        :aria-expanded="false"
        @click="handleExpand"
      >
        {{ $t("workbench.announcements.viewAll") }}
      </button>
    </div>
    <div v-else class="wa-expanded">
      <ul class="wa-list">
        <li v-for="item in listItems" :key="item.id" class="wa-item">
          <span class="wa-tag font-xs">{{ item.tag }}</span>
          <span class="wa-text wa-text--wrap font-base">{{
            item.content
          }}</span>
          <time class="wa-time font-base" :datetime="item.publishedAt">{{
            item.publishedAtDisplay
          }}</time>
        </li>
      </ul>
      <button
        type="button"
        class="wa-action wa-action--overlay font-base"
        :aria-expanded="true"
        @click="handleCollapse"
      >
        {{ $t("workbench.announcements.collapse") }}
      </button>
    </div>
  </section>
</template>

<style scoped lang="less">
.workbench-announcements {
  --wa-line: 32px;

  position: relative;
  border-radius: 8px;
  margin-bottom: 12px;
  background: var(--dm-bg-container);
}

.wa-row {
  display: flex;
  align-items: center;
  gap: 16px;
  min-height: 48px;
  padding: 12px 16px;
}

.wa-viewport {
  flex: 1;
  height: var(--wa-line);
  min-width: 0;
  overflow: hidden;
}

.wa-track--sliding {
  transform: translateY(calc(var(--wa-line) * -1));
  transition: transform 0.4s ease;
}

.wa-line,
.wa-item {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
  height: var(--wa-line);
  margin: 0;
}

.wa-tag {
  flex: 0 0 auto;
  align-items: center;
  padding: 0 8px;
  border-radius: 11px;
  border: 1px solid #91caff;
  color: var(--dm-primary);
  background: #e6f4ff;
  height: 22px;
}

.wa-text {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  color: var(--dm-text);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.wa-time {
  flex: 0 0 auto;
  color: var(--dm-text-3);
  line-height: 22px;
  white-space: nowrap;
}

.wa-text--wrap {
  white-space: normal;
  line-height: 22px;
}

.wa-action {
  flex: 0 0 auto;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--dm-primary);
  line-height: 22px;
  cursor: pointer;
}

.wa-action:hover {
  color: var(--dm-primary-hover);
}

.wa-list {
  max-height: 200px;
  margin: 0;
  padding: 8px 96px 8px 16px;
  overflow: auto;
  list-style: none;
}

.wa-item {
  align-items: flex-start;
  height: auto;
  min-height: 36px;
  padding: 6px 0;
}

.wa-action--overlay {
  position: absolute;
  top: 14px;
  right: 16px;
}

@media (prefers-reduced-motion: reduce) {
  .wa-track--sliding {
    transition: none;
  }
}
</style>
