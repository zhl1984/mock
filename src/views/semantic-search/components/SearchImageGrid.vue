<script setup lang="ts">
import { computed } from "vue";
import { DeleteOutlined, PlusOutlined } from "@ant-design/icons-vue";
import { RERANK_SCAN_DURATION } from "../useRerankScan";
import { resolveSearchImageUrl } from "@/api/semantic-search";
import { useSemanticSearchStore } from "@/stores/semantic-search";
import { useSearchText } from "../useText";
const props = defineProps<{
  ids: string[];
  selected: string[];
  candidateIds: string[];
  scores?: Record<string, number>;
  generated?: Record<string, number>;
  removable?: boolean;
  disabled?: boolean;
  addableIds?: string[];
  activeSampleId?: string | null;
  scanningIds?: string[];
  pendingIds?: string[];
  scoreLabel?: string;
  animate?: boolean;
}>();
const emit = defineEmits<{
  select: [id: string];
  open: [id: string];
  add: [id: string];
  remove: [id: string];
}>();
const { tr } = useSearchText();
const store = useSemanticSearchStore();
const scanStyle = { "--sig-scan-duration": `${RERANK_SCAN_DURATION}ms` };
const cards = computed(() =>
  props.ids.flatMap((id) => {
    const image = store.images.find((item) => item.id === id);
    return image
      ? [
          {
            ...image,
            url: resolveSearchImageUrl(image.url),
            selected: props.selected.includes(id),
            inPool: props.candidateIds.includes(id),
            score: props.scores?.[id],
            scoreDisplay:
              props.scores?.[id] === undefined
                ? ""
                : `${Math.round(props.scores[id]! * 100)}%`,
            generated: props.generated?.[id] ?? 0,
            scanning:
              props.scanningIds?.includes(id) ?? props.activeSampleId === id,
            pending: props.pendingIds?.includes(id) ?? false,
          },
        ]
      : [];
  }),
);
/** 图片预览与选择互相独立，复选框事件不会穿透打开详情。 */
function handleSelect(id: string) {
  emit("select", id);
}
</script>
<template>
  <TransitionGroup
    name="sig-filter"
    tag="div"
    class="search-image-grid"
    :css="!!animate"
  >
    <article
      v-for="card in cards"
      :key="card.id"
      class="sig-card"
      :class="{ 'sig-card--selected': card.selected }"
    >
      <div
        v-if="card.pending"
        class="sig-pending-mask"
        role="status"
        :aria-label="tr('rerankWaiting')"
      />
      <div
        v-if="card.scanning"
        class="sig-scan"
        :style="scanStyle"
        aria-hidden="true"
      >
        <span class="sig-scan-line" />
      </div>
      <div class="sig-media" :aria-busy="activeSampleId === card.id">
        <button
          class="sig-open"
          type="button"
          :aria-label="tr('view') + ' ' + card.name"
          @click="emit('open', card.id)"
        >
          <img :src="card.url" :alt="card.name" loading="lazy" />
        </button>
        <a-checkbox
          :disabled="disabled"
          class="sig-checkbox"
          :checked="card.selected"
          :aria-label="tr('selected', { count: 1 }) + ' ' + card.name"
          @change="handleSelect(card.id)"
        />
        <span
          v-if="card.score !== undefined"
          class="sig-score font-sm"
          :aria-label="(scoreLabel || tr('score')) + ' ' + card.scoreDisplay"
          :title="scoreLabel || tr('score')"
          >{{ card.scoreDisplay }}</span
        >
      </div>
      <div class="sig-caption items-center gap-8 pd-12">
        <div class="sig-name flex-1">
          <strong
            class="font-base"
            :class="{ 'sig-name--candidate': card.inPool }"
            :title="card.name"
            >{{ card.name }}</strong
          ><span v-if="removable" class="sig-muted font-xs">{{
            card.generated
              ? tr("generated") + " · " + card.generated
              : tr("notGenerated")
          }}</span>
        </div>
        <a-tooltip
          v-if="removable || !card.inPool"
          :title="removable ? tr('remove') : tr('add')"
          ><a-button
            type="text"
            :danger="removable"
            :disabled="
              disabled ||
              (!removable &&
                (card.inPool ||
                  (!!addableIds && !addableIds.includes(card.id))))
            "
            :aria-label="removable ? tr('remove') : tr('add')"
            @click="removable ? emit('remove', card.id) : emit('add', card.id)"
            ><template #icon
              ><DeleteOutlined v-if="removable" /><PlusOutlined
                v-else /></template></a-button
        ></a-tooltip>
      </div>
    </article>
  </TransitionGroup>
</template>
<style scoped>
.search-image-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 16px;
}
.sig-card {
  position: relative;
  min-width: 0;
  border: 1px solid var(--dm-border-2);
  border-radius: 8px;
  overflow: hidden;
  background: var(--dm-bg-container);
  transition: border-color 0.15s;
}
.sig-card:hover,
.sig-card--selected {
  border-color: var(--dm-primary);
}
.sig-media {
  position: relative;
  aspect-ratio: 16/9;
  background: var(--dm-bg-layout);
}
.sig-open {
  display: block;
  width: 100%;
  height: 100%;
  border: 0;
  padding: 0;
  cursor: pointer;
  background: transparent;
}
.sig-open img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.sig-checkbox {
  position: absolute;
  left: 10px;
  top: 10px;
  padding: 3px;
  border-radius: 4px;
  opacity: 0.6667;
}
.sig-score {
  position: absolute;
  bottom: 8px;
  padding: 3px 7px;
  border-radius: 4px;
  background: rgb(0 0 0 / 65%);
  color: white;
  pointer-events: none;
}
/* 圆形百分比只格式化显示，不改写原始相似度。 */
.sig-score {
  top: 10px;
  right: 10px;
  bottom: auto;
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  padding: 0;
  border-radius: 50%;
  background: rgb(0 0 0 / 30%);
  font-weight: 600;
}
.sig-name {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.sig-name strong {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  font-weight: 500;
}
/* 候选身份用文件名颜色表达，保持原名称与预览行为。 */
.sig-name--candidate {
  color: var(--dm-primary);
}
.sig-muted {
  color: var(--dm-text-3);
}
/* 与数据集详情保持相同断点，少量结果仍占固定列宽。 */
@media (max-width: 1400px) {
  .search-image-grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}
@media (max-width: 992px) {
  .search-image-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
@media (max-width: 768px) {
  .search-image-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>

<style scoped>
/* 整卡遮罩标示本批待处理项，完成后移除，不改变永久卡片布局。 */
.sig-pending-mask {
  position: absolute;
  inset: 0;
  z-index: 1;
  pointer-events: none;
  background: color-mix(in srgb, var(--dm-error) 30%, transparent);
}
/* 白色柔光扫描覆盖整卡，独立收尾不改变整卡遮罩和选中效果。 */
.sig-scan {
  position: absolute;
  inset: 0;
  z-index: 2;
  pointer-events: none;
  overflow: hidden;
}
.sig-scan-line {
  position: absolute;
  left: 0;
  right: 0;
  top: -32%;
  height: 32%;
  background: linear-gradient(
    to bottom,
    transparent,
    rgb(255 255 255 / 6%) 35%,
    rgb(255 255 255 / 30%) 90%,
    rgb(255 255 255 / 48%)
  );
  -webkit-mask-image: linear-gradient(
    to right,
    transparent,
    black 8%,
    black 92%,
    transparent
  );
  mask-image: linear-gradient(
    to right,
    transparent,
    black 8%,
    black 92%,
    transparent
  );
  animation: sig-scan-pass var(--sig-scan-duration) linear infinite;
}
/* 细亮前沿与向上渐隐的短尾形成常见扫描光束，避免网格和实色硬边。 */
.sig-scan-line::after {
  content: "";
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 2px;
  background: linear-gradient(
    to right,
    rgb(255 255 255 / 75%),
    white,
    rgb(255 255 255 / 75%)
  );
  box-shadow: 0 0 10px 2px rgb(255 255 255 / 65%);
}
@keyframes sig-scan-pass {
  0% {
    transform: translateY(0);
    opacity: 0;
  }
  10%,
  92% {
    opacity: 1;
  }
  92% {
    transform: translateY(312.5%);
  }
  100% {
    transform: translateY(412.5%);
    opacity: 0;
  }
}
/* 低分卡片淡出后立即补位，保留项使用原卡片样式。 */
.sig-filter-leave-active {
  transition:
    opacity 0.18s,
    transform 0.18s;
}
.sig-filter-leave-to {
  opacity: 0;
  transform: scale(0.96);
}
@media (prefers-reduced-motion: reduce) {
  .sig-scan-line {
    animation: none;
    top: 34%;
  }
  .sig-filter-leave-active {
    transition: none;
  }
}
</style>
