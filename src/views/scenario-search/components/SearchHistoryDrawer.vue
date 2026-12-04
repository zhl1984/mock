<script setup lang="ts">
import { h } from "vue";
import { useI18n } from "vue-i18n";
import { Modal } from "ant-design-vue";
import { ExclamationCircleFilled } from "@ant-design/icons-vue";
import type { SearchHistoryEntry } from "@/api/scenario-search";
import { formatDateTime } from "@/utils/format";

const props = defineProps<{
  open: boolean;
  entries: SearchHistoryEntry[];
  remove: (id: number) => Promise<void>;
}>();
const emit = defineEmits<{ close: []; view: [id: number] }>();
const { t } = useI18n();

/** 空检索词对应“全部”，确认框与卡片使用同一名称。 */
function keyword(entry: SearchHistoryEntry) {
  return entry.query.keyword || t("scenarioSearch.all");
}

/** 确认后才调用删除接口，Modal 等待异步完成后关闭。 */
function handleDelete(entry: SearchHistoryEntry) {
  Modal.confirm({
    class: "app-delete-confirm",
    centered: true,
    width: 416,
    title: t("scenarioSearch.historyDeleteTitle"),
    content: keyword(entry),
    icon: h(ExclamationCircleFilled, { style: { color: "var(--dm-error)" } }),
    cancelText: t("common.cancel"),
    okText: t("common.confirmAction"),
    okType: "primary",
    okButtonProps: { danger: true },
    onOk: () => props.remove(entry.id),
  });
}
</script>
<template>
  <a-drawer
    :open="open"
    width="min(600px, 100vw)"
    :title="t('scenarioSearch.history')"
    @close="emit('close')"
  >
    <div class="search-history-drawer flex-column gap-12">
      <a-empty
        v-if="!entries.length"
        :description="t('scenarioSearch.noHistory')"
      />
      <article
        v-for="entry in entries"
        :key="entry.id"
        class="shd-card pd-16 flex-column gap-8"
      >
        <div class="flex-between gap-12">
          <strong class="shd-keyword flex-1">{{ keyword(entry) }}</strong>
          <div class="flex gap-8">
            <a-button
              type="link"
              size="small"
              @click="emit('view', entry.id)"
              >{{ t("scenarioSearch.historyView") }}</a-button
            >
            <a-button
              type="link"
              size="small"
              danger
              @click="handleDelete(entry)"
              >{{ t("scenarioSearch.historyDelete") }}</a-button
            >
          </div>
        </div>
        <div class="shd-detail font-xs">
          {{ formatDateTime(entry.searchedAt) }} ·
          {{
            t("scenarioSearch.historyCounts", {
              recall: entry.recallCount,
              samples: entry.sampleCount,
            })
          }}
        </div>
        <div
          class="shd-detail font-xs"
          :aria-label="t('scenarioSearch.datasets')"
        >
          {{ entry.datasetNames.join(t("scenarioSearch.datasetSeparator")) }}
        </div>
      </article>
    </div>
  </a-drawer>
</template>
<style scoped>
.shd-card {
  border: 1px solid var(--dm-border-2);
  border-radius: 8px;
}
.shd-keyword,
.shd-detail {
  overflow-wrap: anywhere;
}
.shd-detail {
  color: var(--dm-text-3);
}
.shd-card .ant-btn-link {
  padding-inline: 0;
}
</style>
