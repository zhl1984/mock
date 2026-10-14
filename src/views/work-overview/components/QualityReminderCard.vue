<script setup lang="ts">
import { useRouter } from "vue-router";
import { UserOutlined } from "@ant-design/icons-vue";

import {
  WORKBENCH_QUALITY_REMINDERS as reminders,
  type QualityReminder,
} from "@/api/operator-workbench";

const router = useRouter();

const props = withDefaults(
  defineProps<{
    title?: string;
    description?: string;
  }>(),
  {
    title: "",
    description: "",
  },
);

/** 进入对应质检任务详情，处理被驳回的样本。 */
function handleProcess(item: QualityReminder): void {
  void router.push({
    name: "quality-task-detail",
    params: { id: item.id },
  });
}
</script>

<template>
  <section
    class="quality-reminder-card"
    aria-labelledby="quality-reminder-title"
  >
    <div class="qrc-heading">
      <h2 id="quality-reminder-title">
        {{ props.title || $t("workOverview.qualityReminders.title") }}
      </h2>
      <span>
        {{
          props.description || $t("workOverview.qualityReminders.description")
        }}
      </span>
    </div>
    <a-card :bordered="false" class="qrc-card">
      <div class="qrc-list">
        <div v-for="item in reminders" :key="item.id" class="qrc-item">
          <div class="qrc-avatar"><UserOutlined /></div>
          <div class="qrc-content">
            <div class="qrc-meta">
              <span>{{ item.time }}</span>
              <strong>{{ item.inspector }}</strong>
              <span>{{ $t("workOverview.qualityReminders.rejected") }}</span>
            </div>
            <div class="qrc-detail">
              {{ item.project }} / {{ item.task }} / {{ item.sample }}
            </div>
          </div>
          <a-button type="link" class="qrc-action" @click="handleProcess(item)">
            {{ $t("workOverview.qualityReminders.process") }}
          </a-button>
        </div>
      </div>
    </a-card>
  </section>
</template>

<style scoped lang="less">
.quality-reminder-card {
  box-sizing: border-box;
  display: flex;
  height: 100%;
  min-width: 0;
  min-height: 0;
  flex-direction: column;
  padding: 22px 24px 24px;
}

.qrc-heading {
  display: flex;
  align-items: baseline;
  gap: 14px;
  margin-bottom: 18px;
}

.qrc-heading h2 {
  margin: 0;
  color: var(--dm-text);
  font-size: 20px;
}

.qrc-heading span {
  color: var(--dm-text-3);
  font-size: 12px;
}

.qrc-card {
  min-height: 0;
  flex: 1;
  overflow-y: auto;
  border-radius: 8px;
  background: var(--dm-bg-container);
  box-shadow: none;
}

.qrc-card :deep(.ant-card-body) {
  padding: 0;
}

.qrc-list {
  display: flex;
  flex-direction: column;
}

.qrc-item {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 12px;
  min-height: 70px;
  padding: 10px 20px;
  border-bottom: 1px solid var(--dm-border-2);
}

.qrc-avatar {
  display: grid;
  width: 32px;
  height: 32px;
  flex: 0 0 32px;
  place-items: center;
  border-radius: 50%;
  color: #64748b;
  background: #e7edf7;
  font-size: 16px;
}

.qrc-content {
  min-width: 0;
  flex: 1;
}

.qrc-meta,
.qrc-detail {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.qrc-meta {
  display: flex;
  gap: 6px;
  color: var(--dm-text-3);
  font-size: 12px;
}

.qrc-meta strong {
  color: var(--dm-text-1);
  font-weight: 500;
}

.qrc-detail {
  margin-top: 5px;
  color: var(--dm-text);
  font-size: 13px;
}

.qrc-action {
  flex: 0 0 auto;
}

@media (max-width: 560px) {
  .quality-reminder-card {
    padding-inline: 16px;
  }

  .qrc-item {
    align-items: flex-start;
    flex-wrap: wrap;
  }

  .qrc-action {
    margin-left: 44px;
  }
}
</style>
