<script setup lang="ts">
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import { CalendarOutlined, SearchOutlined } from "@ant-design/icons-vue";
import type {
  WorkbenchClaimCounts,
  WorkbenchClaimProject,
} from "@/api/workbench";

const props = defineProps<{
  items: WorkbenchClaimProject[];
}>();

const { t } = useI18n();

const CLAIM_TABS = ["all", "annotation", "quality"] as const;
type ClaimTab = (typeof CLAIM_TABS)[number];

interface ClaimCardView {
  id: string;
  name: string;
  modalityLabel: string;
  deadlineLabel: string;
  taskLabel: string;
  taskCount: number;
  sampleLabel: string;
  sampleCount: number;
  progressLabel: string;
  progress: number;
}

const activeTab = ref<ClaimTab>("all");
const keyword = ref("");

/** 页签组件可能回传其他 key，不能写进当前筛选。 */
function isClaimTab(key: string | number): key is ClaimTab {
  return CLAIM_TABS.some((tab) => tab === key);
}

function handleTabChange(key: string | number) {
  if (!isClaimTab(key)) return;
  activeTab.value = key;
}

/** 进入项目尚未接入。保留项目 ID，后续再接项目页。 */
function handleEnter(_projectId: string) {
  return;
}

/** 名称和项目 ID 都参与匹配，忽略首尾空格和大小写。 */
function matchesKeyword(item: WorkbenchClaimProject, rawKeyword: string) {
  const normalized = rawKeyword.trim().toLowerCase();
  if (!normalized) return true;
  return (
    item.name.toLowerCase().includes(normalized) ||
    item.id.toLowerCase().includes(normalized)
  );
}

/** 全部页优先展示标注数量；指定页签只看对应类型。 */
function countsFor(
  item: WorkbenchClaimProject,
  tab: ClaimTab,
): { kind: "annotation" | "quality"; counts: WorkbenchClaimCounts } | null {
  if (tab === "annotation") {
    return item.annotation
      ? { kind: "annotation", counts: item.annotation }
      : null;
  }
  if (tab === "quality") {
    return item.quality ? { kind: "quality", counts: item.quality } : null;
  }
  if (item.annotation) return { kind: "annotation", counts: item.annotation };
  if (item.quality) return { kind: "quality", counts: item.quality };
  return null;
}

const searchedItems = computed(() =>
  props.items.filter((item) => matchesKeyword(item, keyword.value)),
);

const tabOptions = computed(() => {
  const annotationCount = searchedItems.value.filter(
    (item) => item.annotation,
  ).length;
  const qualityCount = searchedItems.value.filter(
    (item) => item.quality,
  ).length;
  const counts = {
    all: searchedItems.value.length,
    annotation: annotationCount,
    quality: qualityCount,
  };
  return CLAIM_TABS.map((key) => ({
    key,
    label: t(`workbench.claimable.tabs.${key}`, { count: counts[key] }),
  }));
});

/** 当前页签下的卡片。没有对应数量的项目不出现在该页签。 */
const visibleCards = computed(() =>
  searchedItems.value.flatMap((item) => {
    const selected = countsFor(item, activeTab.value);
    if (!selected) return [];
    const modalityKey = `workbench.claimable.modalities.${item.modality}`;
    const modalityLabel = t(modalityKey);
    return [
      {
        id: item.id,
        name: item.name,
        modalityLabel:
          modalityLabel === modalityKey ? item.modality : modalityLabel,
        deadlineLabel: t("workbench.claimable.deadline", {
          date: item.deadline,
        }),
        taskLabel: t(`workbench.claimable.metrics.${selected.kind}Tasks`),
        taskCount: selected.counts.taskCount,
        sampleLabel: t(`workbench.claimable.metrics.${selected.kind}Samples`),
        sampleCount: selected.counts.sampleCount,
        progressLabel: t("workbench.claimable.progress", {
          percent: item.progress,
        }),
        progress: item.progress,
      } satisfies ClaimCardView,
    ];
  }),
);
</script>

<template>
  <div class="workbench-claimable">
    <div class="wc-toolbar">
      <a-tabs class="wc-tabs" :active-key="activeTab" @change="handleTabChange">
        <a-tab-pane v-for="tab in tabOptions" :key="tab.key" :tab="tab.label" />
      </a-tabs>
      <a-input
        v-model:value="keyword"
        class="wc-search"
        allow-clear
        :placeholder="$t('workbench.claimable.search')"
      >
        <template #prefix><SearchOutlined /></template>
      </a-input>
    </div>
    <p v-if="!visibleCards.length" class="wc-empty font-sm">
      {{ $t("workbench.claimable.empty") }}
    </p>
    <ul v-else class="wc-grid">
      <li v-for="item in visibleCards" :key="item.id" class="wc-card">
        <div class="wc-head">
          <span class="wc-name font-md">{{ item.name }}</span>
          <span class="wc-modality font-xs">{{ item.modalityLabel }}</span>
        </div>
        <p class="wc-id font-xs">{{ item.id }}</p>
        <p class="wc-deadline font-base">
          <CalendarOutlined />
          <span>{{ item.deadlineLabel }}</span>
        </p>
        <div class="wc-stats">
          <div>
            <p class="wc-stat-label font-base">{{ item.taskLabel }}</p>
            <p class="wc-stat-value font-xxl">{{ item.taskCount }}</p>
          </div>
          <div>
            <p class="wc-stat-label font-base">{{ item.sampleLabel }}</p>
            <p class="wc-stat-value font-xxl">{{ item.sampleCount }}</p>
          </div>
        </div>
        <div class="wc-footer">
          <div class="wc-progress">
            <span class="wc-progress-text font-xs">{{
              item.progressLabel
            }}</span>
            <a-progress
              :percent="item.progress"
              :show-info="false"
              size="small"
            />
          </div>
          <a-button type="primary" @click="handleEnter(item.id)">
            {{ $t("workbench.claimable.enter") }}
          </a-button>
        </div>
      </li>
    </ul>
  </div>
</template>

<style scoped lang="less">
.wc-toolbar {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
}

.wc-tabs {
  flex: 1;
  min-width: 0;
}

.wc-tabs :deep(.ant-tabs-nav) {
  margin-bottom: 0;
}

.wc-tabs :deep(.ant-tabs-content-holder) {
  display: none;
}

/* 只去掉页签栏通栏底线，选中项指示条仍保留。 */
.wc-tabs :deep(.ant-tabs-nav::before) {
  border-bottom: 0;
}

.wc-search {
  width: 260px;
  flex: 0 0 260px;
  margin-bottom: 8px;
}

.wc-empty {
  margin: 16px 0 0;
  color: var(--dm-text-3);
}

.wc-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
  margin: 16px 0 0;
  padding: 0;
  list-style: none;
}

.wc-card {
  display: flex;
  min-width: 0;
  flex-direction: column;
  padding: 16px 16px 14px;
  border: 1px solid var(--dm-border-2);
  border-radius: 8px;
  background: var(--dm-bg-container);
}

.wc-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.wc-name {
  overflow: hidden;
  color: var(--dm-text);
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.wc-modality {
  flex: 0 0 auto;
  align-items: center;
  padding: 0 8px;
  height: 22px;
  border: 1px solid #d9d9d9;
  border-radius: 11px;
  color: rgba(0, 0, 0, 0.88);
  background: rgba(0, 0, 0, 0.02);
}

.wc-id,
.wc-deadline,
.wc-stat-label,
.wc-stat-value,
.wc-progress-text {
  margin: 0;
}

.wc-id {
  margin-top: 6px;
  color: var(--dm-text-3);
}

.wc-deadline {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 10px;
  color: var(--dm-text-3);
}

.wc-stats {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  margin-top: 16px;
}

.wc-stat-label {
  color: var(--dm-text-3);
}

.wc-stat-value {
  margin-top: 4px;
  color: var(--dm-text);
  font-weight: 500;
  line-height: 1.2;
}

.wc-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-top: 16px;
  padding-top: 12px;
  border-top: 1px solid var(--dm-border-2);
}

.wc-progress {
  flex: 1;
  min-width: 0;
}

.wc-progress-text {
  display: block;
  margin-bottom: 6px;
  color: var(--dm-text-3);
}

.wc-progress :deep(.ant-progress) {
  margin: 0;
}

.wc-progress :deep(.ant-progress-outer) {
  margin-inline-end: 0;
}

@media (max-width: 1100px) {
  .wc-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 720px) {
  .wc-toolbar {
    align-items: stretch;
    flex-direction: column;
  }

  .wc-search {
    width: 100%;
    flex-basis: auto;
    margin-bottom: 0;
  }

  .wc-grid {
    grid-template-columns: 1fr;
  }
}
</style>
