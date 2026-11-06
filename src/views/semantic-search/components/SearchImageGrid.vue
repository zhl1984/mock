<script setup lang="ts">
import { computed } from "vue";
import {
  CheckCircleFilled,
  DeleteOutlined,
  PlusOutlined,
} from "@ant-design/icons-vue";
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
}>();
const emit = defineEmits<{
  select: [id: string];
  open: [id: string];
  add: [id: string];
  remove: [id: string];
}>();
const { tr } = useSearchText();
const store = useSemanticSearchStore();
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
  <div class="search-image-grid">
    <article
      v-for="card in cards"
      :key="card.id"
      class="sig-card"
      :class="{ 'sig-card--selected': card.selected }"
    >
      <div class="sig-media">
        <button
          class="sig-open"
          type="button"
          :aria-label="tr('view') + ' ' + card.name"
          @click="emit('open', card.id)"
        >
          <img :src="card.url" :alt="card.name" loading="lazy" />
        </button>
        <a-checkbox
          class="sig-checkbox"
          :checked="card.selected"
          :aria-label="tr('selected', { count: 1 }) + ' ' + card.name"
          @change="handleSelect(card.id)"
        />
        <!-- 候选库内省略重复身份标记，外部检索结果仍显示入池状态。 -->
        <span v-if="card.inPool && !removable" class="sig-in font-xs"
          ><CheckCircleFilled /> {{ tr("in") }}</span
        >
        <span
          v-if="card.score !== undefined"
          class="sig-score font-sm"
          :aria-label="tr('score') + ' ' + card.scoreDisplay"
          >{{ card.scoreDisplay }}</span
        >
      </div>
      <div class="sig-caption items-center gap-8 pd-12">
        <div class="sig-name flex-1">
          <strong class="font-base" :title="card.name">{{ card.name }}</strong
          ><span v-if="removable" class="sig-muted font-xs">{{
            card.generated
              ? tr("generated") + " · " + card.generated
              : tr("notGenerated")
          }}</span>
        </div>
        <a-tooltip :title="removable ? tr('remove') : tr('add')"
          ><a-button
            type="text"
            :danger="removable"
            :disabled="!removable && card.inPool"
            :aria-label="removable ? tr('remove') : tr('add')"
            @click="removable ? emit('remove', card.id) : emit('add', card.id)"
            ><template #icon
              ><DeleteOutlined v-if="removable" /><PlusOutlined
                v-else /></template></a-button
        ></a-tooltip>
      </div>
    </article>
  </div>
</template>
<style scoped>
.search-image-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 16px;
}
.sig-card {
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
.sig-in,
.sig-score {
  position: absolute;
  bottom: 8px;
  padding: 3px 7px;
  border-radius: 4px;
  background: rgb(0 0 0 / 65%);
  color: white;
  pointer-events: none;
}
.sig-in {
  left: 8px;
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
