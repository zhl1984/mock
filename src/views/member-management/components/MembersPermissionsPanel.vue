<script setup lang="ts">
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import {
  ApartmentOutlined,
  LeftOutlined,
  MailOutlined,
  MoreOutlined,
  PhoneOutlined,
  RightOutlined,
  SearchOutlined,
} from "@ant-design/icons-vue";
import { getPermissions, members, roles, type RoleKey } from "../data";

const { t } = useI18n();
const emit = defineEmits<{ (event: "roleChange", role: RoleKey): void }>();
const activeRole = ref<RoleKey>("admin");
const searchKeyword = ref("");
const roleName = computed(() =>
  t(`memberManagement.roles.${activeRole.value}.name`),
);
const permissions = computed(() => getPermissions(activeRole.value));

/** 统计当前角色成员数，为角色卡和列表摘要提供统一数据。 */
function getRoleCount(role: RoleKey): number {
  return members.filter((member) => member.role === role).length;
}

/** 按角色和姓名、账号、邮箱、手机号过滤成员。 */
const filteredMembers = computed(() => {
  const keyword = searchKeyword.value.trim().toLowerCase();
  return members.filter(
    (member) =>
      member.role === activeRole.value &&
      (!keyword ||
        [member.name, member.account, member.email, member.phone].some(
          (value) => value.toLowerCase().includes(keyword),
        )),
  );
});

/** 切换角色时清空旧搜索词，避免角色切换后出现误导性空结果。 */
function handleRoleChange(role: RoleKey): void {
  activeRole.value = role;
  searchKeyword.value = "";
  emit("roleChange", role);
}
</script>

<template>
  <div class="members-panel">
    <div class="role-grid">
      <a-card
        v-for="role in roles"
        :key="role.key"
        :class="['role-card', role.color, { active: activeRole === role.key }]"
        :bordered="false"
        @click="handleRoleChange(role.key)"
      >
        <div class="role-top">
          <span><component :is="role.icon" /></span
          ><strong>{{ getRoleCount(role.key) }}</strong>
        </div>
        <h2>{{ t(`memberManagement.roles.${role.key}.name`) }}</h2>
        <p>{{ t(`memberManagement.roles.${role.key}.description`) }}</p>
      </a-card>
    </div>
    <div class="member-content">
      <a-card :bordered="false" class="permission-card"
        ><div class="card-heading">
          <h2>
            {{ t("memberManagement.permissionTitle", { role: roleName }) }}
          </h2>
          <p>{{ t("memberManagement.permissionDescription") }}</p>
        </div>
        <div class="permission-list">
          <div
            v-for="permission in permissions"
            :key="permission.nameKey"
            class="permission-row"
          >
            <div>
              <strong>{{ t(`navigation.menus.${permission.nameKey}`) }}</strong
              ><span>{{ t(`navigation.groups.${permission.moduleKey}`) }}</span>
            </div>
            <a-tag :class="permission.allowed ? 'allow' : 'deny'">{{
              t(
                permission.allowed
                  ? "memberManagement.allowed"
                  : "memberManagement.denied",
              )
            }}</a-tag>
          </div>
        </div></a-card
      >
      <a-card :bordered="false" class="member-list-card"
        ><div class="list-heading">
          <div>
            <h2>{{ t("memberManagement.listTitle", { role: roleName }) }}</h2>
            <span>{{
              t("memberManagement.listCount", {
                filtered: filteredMembers.length,
                total: getRoleCount(activeRole),
              })
            }}</span>
          </div>
          <a-input
            v-model:value="searchKeyword"
            allow-clear
            :placeholder="t('memberManagement.searchPlaceholder')"
            ><template #prefix><SearchOutlined /></template
          ></a-input>
        </div>
        <div v-if="filteredMembers.length" class="member-list">
          <div
            v-for="member in filteredMembers"
            :key="member.id"
            class="member-row"
          >
            <a-avatar class="member-avatar">{{
              member.name.slice(0, 1)
            }}</a-avatar>
            <div class="member-copy">
              <div class="member-name">
                <strong>{{ member.name }}</strong
                ><a-tag class="role-tag">{{ roleName }}</a-tag
                ><a-tag :class="['status-tag', member.status]">{{
                  t(`memberManagement.status.${member.status}`)
                }}</a-tag>
              </div>
              <div class="member-meta">
                <span><MailOutlined />{{ member.email }}</span
                ><span><PhoneOutlined />{{ member.phone }}</span
                ><span><ApartmentOutlined />{{ member.group }}</span>
              </div>
            </div>
            <a-button class="more-button" type="text" aria-label="更多操作"
              ><MoreOutlined
            /></a-button>
          </div>
        </div>
        <a-empty v-else :description="t('memberManagement.emptySearch')" />
        <div class="list-footer">
          <span>{{
            t("memberManagement.range", { count: filteredMembers.length })
          }}</span>
          <div>
            <a-button type="text"><LeftOutlined /></a-button
            ><a-button type="primary">1</a-button
            ><a-button type="text"><RightOutlined /></a-button>
          </div></div
      ></a-card>
    </div>
  </div>
</template>

<style scoped lang="less">
.members-panel {
  display: grid;
  gap: 16px;
}
.role-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px;
}
.role-card,
.permission-card,
.member-list-card {
  border-radius: 0.12rem;
  background: var(--dm-bg-container);
  box-shadow: 0 1px 4px rgb(15 23 42 / 3%);
}
.role-card {
  cursor: pointer;
  transition: 0.18s ease;
}
.role-card:hover {
  transform: translateY(-1px);
}
.role-card.active {
  outline: 1px solid #a5b7f5;
}
.role-card :deep(.ant-card-body) {
  min-height: 142px;
  padding: 20px;
}
.role-top {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
}
.role-top span {
  display: grid;
  width: 30px;
  height: 30px;
  place-items: center;
  border: 1px solid var(--dm-border-2);
  border-radius: 0.06rem;
}
.role-top strong {
  font-size: 0.18rem;
}
.role-card h2 {
  margin: 20px 0 4px;
  font-size: 0.16rem;
}
.role-card p {
  margin: 0;
  color: var(--dm-text-2);
  font-size: 0.13rem;
}
.violet .role-top span {
  color: #7857e9;
}
.amber .role-top span {
  color: #d88a2d;
}
.green .role-top span {
  color: #2f8f67;
}
.rose .role-top span {
  color: #d66574;
}
.member-content {
  display: grid;
  grid-template-columns: 320px minmax(0, 1fr);
  gap: 16px;
  align-items: start;
}
.permission-card :deep(.ant-card-body),
.member-list-card :deep(.ant-card-body) {
  padding: 0;
}
.card-heading,
.list-heading {
  padding: 20px;
  border-bottom: 1px solid var(--dm-border-2);
}
.card-heading h2,
.list-heading h2 {
  margin: 0;
  font-size: 0.16rem;
}
.card-heading p,
.list-heading > div > span {
  display: block;
  margin: 5px 0 0;
  color: var(--dm-text-2);
  font-size: 0.12rem;
}
.permission-list {
  padding: 4px 20px 8px;
}
.permission-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  min-height: 68px;
  border-bottom: 1px solid var(--dm-border-2);
}
.permission-row:last-child {
  border: 0;
}
.permission-row > div {
  display: grid;
  gap: 4px;
}
.permission-row span {
  color: var(--dm-text-2);
  font-size: 0.12rem;
}
.permission-row .ant-tag {
  margin: 0;
  border: 0;
}
.permission-row .allow {
  background: #edf8f1;
  color: #2f8f67;
}
.permission-row .deny {
  background: #fff0f1;
  color: #d66574;
}
.list-heading {
  display: flex;
  justify-content: space-between;
  gap: 20px;
  align-items: center;
}
.list-heading .ant-input-affix-wrapper {
  width: min(420px, 55%);
  height: 40px;
}
.member-row {
  display: grid;
  grid-template-columns: 42px minmax(0, 1fr) 34px;
  gap: 14px;
  align-items: center;
  min-height: 80px;
  padding: 14px 20px;
  border-bottom: 1px solid var(--dm-border-2);
}
.member-avatar {
  background: #edf8f1;
  color: #4f6fe2;
  font-weight: 700;
}
.member-copy {
  display: grid;
  gap: 8px;
  min-width: 0;
}
.member-name,
.member-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}
.member-name .ant-tag {
  margin: 0;
  border: 0;
}
.role-tag,
.status-tag.active {
  background: #edf8f1;
  color: #2f8f67;
}
.status-tag.busy {
  background: #fff6e8;
  color: #c48a2a;
}
.member-meta {
  gap: 18px;
  color: var(--dm-text-2);
  font-size: 0.12rem;
}
.member-meta span {
  display: inline-flex;
  gap: 6px;
  align-items: center;
}
.more-button {
  border: 1px solid var(--dm-border-2);
}
.list-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  min-height: 64px;
  padding: 0 20px;
  color: var(--dm-text-2);
  font-size: 0.12rem;
}
.list-footer > div {
  display: flex;
  gap: 8px;
}
.list-footer .ant-btn {
  width: 32px;
  padding: 0;
}
@media (max-width: 1100px) {
  .role-grid {
    grid-template-columns: repeat(2, 1fr);
  }
  .member-content {
    grid-template-columns: 1fr;
  }
  .permission-list {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    column-gap: 24px;
  }
}
@media (max-width: 720px) {
  .role-grid,
  .permission-list {
    grid-template-columns: 1fr;
  }
  .list-heading {
    align-items: flex-start;
    flex-direction: column;
  }
  .list-heading .ant-input-affix-wrapper {
    width: 100%;
  }
}
</style>
