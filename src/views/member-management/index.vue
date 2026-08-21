<script setup lang="ts">
import { ref } from "vue";
import { useI18n } from "vue-i18n";
import { message } from "ant-design-vue";
import {
  ApartmentOutlined,
  PlusOutlined,
  TeamOutlined,
} from "@ant-design/icons-vue";
import AddGroupModal from "./components/AddGroupModal.vue";
import MemberModal from "./components/MemberModal.vue";
import MembersPermissionsPanel from "./components/MembersPermissionsPanel.vue";
import WorkGroupsPanel from "./components/WorkGroupsPanel.vue";
import {
  createMemberApi,
  createWorkGroupApi,
  updateWorkGroupApi,
} from "@/api/member-management";
import type { AddGroupForm } from "./components/AddGroupModal.vue";
import type { MemberForm } from "./components/MemberModal.vue";
import { type MemberRecord, type RoleKey } from "./data";

const { t } = useI18n();
const activeTab = ref<"members" | "groups">("members");
const activeRole = ref<RoleKey>("admin");
const memberModalOpen = ref(false);
const groupModalOpen = ref(false);
const detailModalOpen = ref(false);
const selectedMember = ref<MemberRecord | null>(null);
const memberCount = ref(0);
const memberRefreshKey = ref(0);
const groupRefreshKey = ref(0);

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

/** 将页面表单转换为 OpenAPI 参数并创建成员。 */
async function handleSubmitMember(form: MemberForm): Promise<void> {
  try {
    await createMemberApi({
      email: form.email,
      jobDescription: form.responsibility || undefined,
      loginName: form.account,
      loginPassword: form.password,
      phone: form.phone,
      roleId: { admin: 1, manager: 2, annotator: 3, reviewer: 4 }[form.role],
      userName: form.name,
    });
    message.success(t("memberManagement.feedback.memberCreated"));
    memberModalOpen.value = false;
    memberRefreshKey.value += 1;
  } catch (error: unknown) {
    message.error(error instanceof Error ? error.message : t("memberManagement.feedback.operationFailed"));
  }
}

/** 将添加分组表单转换为 OpenAPI 参数并刷新分组列表。 */
async function handleSubmitGroup(form: AddGroupForm): Promise<void> {
  const input = {
    description: form.description || undefined,
    groupName: form.name,
    groupType: form.usage === "annotation" ? "ANNOTATION" : "QUALITY",
  } as const;
  try {
    const group = await createWorkGroupApi(input);
    if (form.memberIds.length) {
      await updateWorkGroupApi(group.id, {
        ...input,
        memberIds: form.memberIds.map(Number),
      });
    }
    groupModalOpen.value = false;
    groupRefreshKey.value += 1;
    message.success(t("memberManagement.feedback.groupSaved"));
  } catch (error: unknown) {
    message.error(error instanceof Error ? error.message : t("memberManagement.feedback.operationFailed"));
  }
}

/** 打开当前成员的只读详情弹窗，并保留列表上下文。 */
function handleOpenMemberDetail(member: MemberRecord): void {
  selectedMember.value = member;
  detailModalOpen.value = true;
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
            t("memberManagement.memberCount", { count: memberCount })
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
      :refresh-key="memberRefreshKey"
      v-if="activeTab === 'members'"
      @role-change="activeRole = $event"
      @detail="handleOpenMemberDetail"
      @member-count="memberCount = $event"
    />
    <WorkGroupsPanel v-else :refresh-key="groupRefreshKey" />
    <MemberModal
      v-model:open="memberModalOpen"
      :default-role="activeRole"
      @submit="handleSubmitMember"
    />
    <AddGroupModal v-model:open="groupModalOpen" @submit="handleSubmitGroup" />
    <MemberModal
      v-model:open="detailModalOpen"
      mode="detail"
      :member="selectedMember"
    />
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
