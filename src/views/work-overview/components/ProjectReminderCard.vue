<script setup lang="ts">
import { useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import {
  ExclamationCircleFilled,
  FolderOpenFilled,
  PauseCircleFilled,
  StopFilled,
} from "@ant-design/icons-vue";
import type { Component } from "vue";

type ProjectReminderAction = "deadline" | "created" | "paused" | "ended";

type ProjectReminder = {
  id: string;
  action: ProjectReminderAction;
  projectName: string;
  time: string;
  icon: Component;
  tone: "warning" | "info" | "neutral" | "danger";
  days?: number;
  sampleCount?: number;
  operator?: string;
};

const router = useRouter();
const { t } = useI18n();

// 项目动态使用稳定 Mock 数据，后续接入接口时替换该数据源即可。
const reminders: ProjectReminder[] = [
  {
    id: "deadline-medical",
    action: "deadline",
    projectName: "医学影像项目",
    time: "今天",
    icon: ExclamationCircleFilled,
    tone: "warning",
    days: 2,
  },
  {
    id: "batch-customer-service",
    action: "created",
    projectName: "客服文本项目",
    time: "昨天",
    icon: FolderOpenFilled,
    tone: "info",
    sampleCount: 200,
  },
  {
    id: "paused-city-cloud",
    action: "paused",
    projectName: "城市点云项目",
    time: "3 天前",
    icon: PauseCircleFilled,
    tone: "neutral",
    operator: "项目经理",
  },
  {
    id: "closed-voice",
    action: "ended",
    projectName: "语音采集项目",
    time: "5 天前",
    icon: StopFilled,
    tone: "danger",
  },
];

/** 根据变更动作生成统一的第一行文案。 */
function getReminderTitle(item: ProjectReminder): string {
  return `${t(`workOverview.projectReminders.actions.${item.action}`)} ${item.projectName}`;
}

/** 根据变更动作生成对应的第二行说明。 */
function getReminderDescription(item: ProjectReminder): string {
  if (item.action === "deadline") {
    return t("workOverview.projectReminders.contents.deadline", {
      days: item.days ?? 0,
    });
  }
  if (item.action === "created") {
    return t("workOverview.projectReminders.contents.created", {
      count: item.sampleCount ?? 0,
    });
  }
  if (item.action === "paused") {
    return t("workOverview.projectReminders.contents.paused", {
      operator:
        item.operator ?? t("workOverview.projectReminders.defaultOperator"),
    });
  }
  return t("workOverview.projectReminders.contents.ended");
}

/** 进入任务管理查看全部项目动态。 */
function handleViewAll(): void {
  void router.push({ name: "task-management" });
}
</script>

<template>
  <section
    class="project-reminder-card"
    aria-labelledby="project-reminder-title"
  >
    <div class="prc-heading">
      <h2 id="project-reminder-title">
        {{ $t("workOverview.projectReminders.title") }}
      </h2>
      <span>{{ $t("workOverview.projectReminders.description") }}</span>
    </div>
    <a-card :bordered="false" class="prc-card">
      <div class="prc-list">
        <div v-for="item in reminders" :key="item.id" class="prc-item">
          <div class="prc-icon" :class="`prc-icon--${item.tone}`">
            <component :is="item.icon" />
          </div>
          <div class="prc-content">
            <div class="prc-title">{{ getReminderTitle(item) }}</div>
            <div class="prc-description">
              {{ getReminderDescription(item) }}
            </div>
          </div>
          <time class="prc-time">{{ item.time }}</time>
        </div>
      </div>
      <a-button type="link" class="prc-view-all" @click="handleViewAll">
        {{ $t("workOverview.projectReminders.viewAll") }}
      </a-button>
    </a-card>
  </section>
</template>

<style scoped lang="less">
.project-reminder-card {
  box-sizing: border-box;
  display: flex;
  height: 100%;
  min-width: 0;
  min-height: 0;
  flex-direction: column;
  padding: 22px 24px 24px;
}

.prc-heading {
  display: flex;
  align-items: baseline;
  gap: 14px;
  margin-bottom: 18px;
}

.prc-heading h2 {
  margin: 0;
  color: var(--dm-text);
  font-size: 20px;
}

.prc-heading span {
  color: var(--dm-text-3);
  font-size: 12px;
}

.prc-card {
  display: flex;
  flex-direction: column;
  min-height: 0;
  flex: 1;
  overflow: hidden;
  border-radius: 8px;
  background: var(--dm-bg-container);
  box-shadow: none;
}

.prc-card :deep(.ant-card-body) {
  display: flex;
  min-height: 0;
  flex: 1;
  flex-direction: column;
  overflow: hidden;
  padding: 0;
}

.prc-list {
  display: flex;
  min-height: 0;
  flex: 1;
  flex-direction: column;
  overflow-y: auto;
}

.prc-item {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 16px;
  min-height: 64px;
  padding: 9px 20px;
  border-bottom: 1px solid var(--dm-border-2);
}

.prc-icon {
  display: grid;
  width: 34px;
  height: 34px;
  flex: 0 0 34px;
  place-items: center;
  border-radius: 10px;
  font-size: 17px;
}

.prc-icon--warning {
  color: #d97706;
  background: #fff7e6;
}

.prc-icon--info {
  color: #1677ff;
  background: #eaf3ff;
}

.prc-icon--neutral {
  color: #64748b;
  background: #eef2f6;
}

.prc-icon--danger {
  color: #dc2626;
  background: #fff1f2;
}

.prc-content {
  min-width: 0;
  flex: 1;
}

.prc-title,
.prc-description {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.prc-title {
  color: var(--dm-text);
  font-size: 14px;
  font-weight: 500;
}

.prc-description {
  margin-top: 3px;
  color: var(--dm-text-2);
  font-size: 12px;
}

.prc-time {
  flex: 0 0 auto;
  align-self: flex-start;
  padding-top: 2px;
  color: var(--dm-text-3);
  font-size: 12px;
  white-space: nowrap;
}

.prc-view-all {
  display: block;
  box-sizing: border-box;
  width: 100%;
  height: 25px;
  min-height: 25px;
  flex: 0 0 25px;
  margin: 0;
  padding-block: 0;
}

@media (max-width: 560px) {
  .project-reminder-card {
    padding-inline: 16px;
  }
}
</style>
