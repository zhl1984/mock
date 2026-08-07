<script setup lang="ts">
import { ref } from "vue";
import { useI18n } from "vue-i18n";
import {
  ApartmentOutlined,
  PlusOutlined,
  TeamOutlined,
} from "@ant-design/icons-vue";
import AddMemberModal from "./components/AddMemberModal.vue";
import AddGroupModal from "./components/AddGroupModal.vue";
import MembersPermissionsPanel from "./components/MembersPermissionsPanel.vue";
import WorkGroupsPanel from "./components/WorkGroupsPanel.vue";
import { members, type RoleKey } from "./data";

const { t } = useI18n();
const activeTab = ref<"members" | "groups">("members");
const activeRole = ref<RoleKey>("admin");
const memberModalOpen = ref(false);
const groupModalOpen = ref(false);

/** 打开添加成员弹窗，并让弹窗沿用当前角色作为默认角色。 */
function handleOpenMemberModal(): void {
  memberModalOpen.value = true;
}

/** 根据当前页签打开对应的新增弹窗。 */
function handlePrimaryAction(): void {
  if (activeTab.value === "members") {
    handleOpenMemberModal();
    return;
  }
  groupModalOpen.value = true;
}

/** 接收成员弹窗提交事件；接口接入前保持演示数据不变。 */
function handleSubmitMember(): void {
  memberModalOpen.value = false;
}

/** 接收分组弹窗提交事件；接口接入前保持演示数据不变。 */
function handleSubmitGroup(): void {
  groupModalOpen.value = false;
}
</script>

<template>
  <div class="member-page">
    <a-card :bordered="false" class="member-hero"
      ><div>
        <div class="eyebrow">{{ t("memberManagement.eyebrow") }}</div>
        <div class="title-row">
          <h1>{{ t("memberManagement.title") }}</h1>
          <a-tag color="blue">{{
            t("memberManagement.memberCount", { count: members.length })
          }}</a-tag>
        </div>
        <p>{{ t("memberManagement.description") }}</p>
      </div>
      <a-button type="primary" size="large" @click="handlePrimaryAction"
        ><template #icon><PlusOutlined /></template
        >{{
          activeTab === "members"
            ? t("memberManagement.addMember")
            : t("memberManagement.addGroup")
        }}</a-button
      ></a-card
    >
    <a-card :bordered="false" class="member-tabs"
      ><button
        :class="{ active: activeTab === 'members' }"
        type="button"
        @click="activeTab = 'members'"
      >
        <TeamOutlined />{{ t("memberManagement.tabs.members") }}</button
      ><button
        :class="{ active: activeTab === 'groups' }"
        type="button"
        @click="activeTab = 'groups'"
      >
        <ApartmentOutlined />{{ t("memberManagement.tabs.groups") }}
      </button></a-card
    >
    <MembersPermissionsPanel
      v-if="activeTab === 'members'"
      @role-change="activeRole = $event"
    />
    <WorkGroupsPanel v-else />
    <AddMemberModal
      v-model:open="memberModalOpen"
      :default-role="activeRole"
      @submit="handleSubmitMember"
    />
    <AddGroupModal v-model:open="groupModalOpen" @submit="handleSubmitGroup" />
  </div>
</template>

<style scoped lang="less">
.member-page {
  display: grid;
  gap: 16px;
  color: var(--dm-text);
}
.member-hero,
.member-tabs {
  border-radius: 0.12rem;
  background: var(--dm-bg-container);
  box-shadow: 0 1px 4px rgb(15 23 42 / 3%);
}
.member-hero :deep(.ant-card-body) {
  display: flex;
  justify-content: space-between;
  gap: 24px;
  align-items: center;
  height: 142px;
  padding: 24px 26px;
}
.member-hero :deep(.ant-card-body)::before,
.member-hero :deep(.ant-card-body)::after,
.member-tabs :deep(.ant-card-body)::before,
.member-tabs :deep(.ant-card-body)::after {
  display: none;
}
.eyebrow {
  color: #2563eb;
  font-weight: 600;
}
.title-row {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 8px;
}
.title-row h1 {
  margin: 0;
  font-size: 0.28rem;
}
.title-row .ant-tag {
  margin: 0;
}
.member-hero p {
  margin: 10px 0 0;
  color: var(--dm-text-2);
}
.member-tabs :deep(.ant-card-body) {
  display: flex;
  gap: 10px;
  padding: 12px 14px;
}
.member-tabs button {
  display: flex;
  gap: 9px;
  align-items: center;
  height: 42px;
  padding: 0 18px;
  border: 0;
  border-radius: 0.06rem;
  background: transparent;
  color: var(--dm-text-2);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}
.member-tabs button.active {
  background: #2f63d9;
  color: #fff;
  box-shadow: 0 5px 10px rgb(47 99 217 / 18%);
}
@media (max-width: 720px) {
  .member-hero :deep(.ant-card-body) {
    align-items: flex-start;
    flex-direction: column;
    height: auto;
  }
  .member-hero .ant-btn {
    width: 100%;
  }
}
</style>
