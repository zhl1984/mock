<script setup lang="ts">
import {
  DatabaseOutlined,
  RobotOutlined,
  NodeIndexOutlined,
} from "@ant-design/icons-vue";
import { computed } from "vue";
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
  <div v-if="items.length" class="resource-grid">
    <a-card
      v-for="item in items"
      :key="item.key"
      :bordered="false"
      class="resource-card"
      :body-style="{
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        padding: '24px',
      }"
    >
      <span class="resource-icon font-xl"><component :is="icon" /></span>
      <h3 class="font-md" :title="item.name">{{ item.name }}</h3>
      <p class="font-xs">{{ item.description }}</p>
      <div class="resource-stats">
        <div v-for="stat in item.stats" :key="stat.label">
          <strong class="font-md" :title="String(stat.value)">{{
            stat.value
          }}</strong
          ><span class="font-xs">{{ tr(stat.label) }}</span>
        </div>
      </div>
      <a-space class="resource-actions" :size="16"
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
  <a-empty v-else :description="tr('empty')" class="resource-empty" />
</template>
<style scoped>
.resource-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 24px;
}
.resource-card {
  height: 332px;
  border-radius: 5px;
  min-width: 0;
}
.resource-icon {
  width: 42px;
  height: 42px;
  display: grid;
  place-items: center;
  color: var(--dm-primary);
  background: var(--dm-primary-bg);
  border-radius: 5px;
}
.resource-card h3 {
  margin: 20px 0 8px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.resource-card p {
  color: var(--dm-text-3);
  line-height: 18px;
  min-height: 36px;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  margin: 0;
}
.resource-stats {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  margin-top: 28px;
  padding-top: 12px;
}
.resource-stats strong,
.resource-stats span {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.resource-stats span {
  color: var(--dm-text-3);
  margin-top: 4px;
}
.resource-actions {
  margin-top: auto;
  padding-top: 10px;
}
.resource-actions :deep(.ant-btn) {
  padding: 0;
}
.resource-empty {
  background: var(--dm-bg-container);
  margin: 0;
  padding: 72px 0;
}
@media (max-width: 1320px) {
  .resource-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
@media (max-width: 1000px) {
  .resource-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
