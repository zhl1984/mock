<script setup lang="ts">
import {
  DatabaseOutlined,
  RobotOutlined,
  NodeIndexOutlined,
} from "@ant-design/icons-vue";
import { computed } from "vue";
import StatisticValue from "@/components/StatisticValue.vue";
import { useText } from "../useText";
export interface CardItem {
  key: string;
  name: string;
  description: string;
  stats: { label: string; value: string | number }[];
}
const props = defineProps<{ kind: string; items: CardItem[] }>();
const emit = defineEmits<{ open: [key: string]; action: [key: string] }>();
const { tr } = useText();
// 卡片角色和操作文案由资源类型决定，不混用生产操作。
const icon = computed(() =>
  props.kind === "assets"
    ? DatabaseOutlined
    : props.kind === "models"
      ? RobotOutlined
      : NodeIndexOutlined,
);
const openLabel = computed(() =>
  props.kind === "assets"
    ? "viewAsset"
    : props.kind === "models"
      ? "viewModel"
      : "viewFlow",
);
const actionLabel = computed(() =>
  props.kind === "models" ? "deploy" : "run",
);
</script>
<template>
  <div v-if="items.length" class="workbench-resource-cards">
    <a-card
      v-for="item in items"
      :key="item.key"
      :bordered="false"
      class="wrc-card"
      :body-style="{
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        padding: '20px',
      }"
    >
      <span class="wrc-icon font-xl"><component :is="icon" /></span>
      <h3 class="font-md" :title="item.name">{{ item.name }}</h3>
      <p class="font-xs">{{ item.description }}</p>
      <div :class="['wrc-stats', { 'wrc-stats--asset': kind === 'assets' }]">
        <div v-for="stat in item.stats" :key="stat.label">
          <strong :title="String(stat.value)"
            ><StatisticValue :value="stat.value" /></strong
          ><span class="statistic-card-title font-xs">{{
            tr(stat.label)
          }}</span>
        </div>
      </div>
      <a-space class="wrc-actions" :size="16"
        ><a-button type="link" size="small" @click="emit('open', item.key)">{{
          tr(openLabel)
        }}</a-button
        ><a-button
          v-if="kind !== 'assets'"
          type="link"
          size="small"
          @click="emit('action', item.key)"
          >{{ tr(actionLabel) }}</a-button
        ></a-space
      >
    </a-card>
  </div>
  <a-empty v-else :description="tr('empty')" class="wrc-empty" />
</template>
<style scoped>
.workbench-resource-cards {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 24px;
}
.wrc-card {
  min-height: 300px;
  border-radius: 8px;
  border: 1px solid var(--dm-border-2);
  min-width: 0;
}
.wrc-icon {
  width: 42px;
  height: 42px;
  display: grid;
  place-items: center;
  color: var(--dm-primary);
  background: var(--dm-primary-bg);
  border-radius: 5px;
}
.wrc-card h3 {
  margin: 20px 0 8px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.wrc-card p {
  color: var(--dm-text-3);
  line-height: 18px;
  min-height: 36px;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  margin: 0;
}
.wrc-stats {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  margin-top: 28px;
  padding-top: 12px;
}
.wrc-stats--asset {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
.wrc-stats > div > strong,
.wrc-stats > div > span {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.wrc-stats > div > span {
  color: var(--dm-text-3);
  margin-top: 4px;
}
.wrc-actions {
  margin-top: auto;
  padding-top: 10px;
}
.wrc-actions :deep(.ant-btn) {
  padding: 0;
}
.wrc-empty {
  background: var(--dm-bg-container);
  margin: 0;
  padding: 72px 0;
}
@media (max-width: 1320px) {
  .workbench-resource-cards {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
@media (max-width: 1000px) {
  .workbench-resource-cards {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>

<style scoped>
@media (max-width: 700px) {
  .workbench-resource-cards {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
