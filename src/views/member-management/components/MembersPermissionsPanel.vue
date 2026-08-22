<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import {
  ApartmentOutlined,
  MailOutlined,
  MoreOutlined,
  PhoneOutlined,
  SearchOutlined,
} from "@ant-design/icons-vue";
import {
  getMemberListApi,
  getRoleListApi,
  type MemberRecordDto,
  type RoleDto,
} from "@/api/member-management";
import {
  getPermissions,
  roles,
  type MemberRecord,
  type PermissionRecord,
  type RoleKey,
} from "../data";

const { t } = useI18n();
const emit = defineEmits<{
  (event: "roleChange", role: RoleKey): void;
  (event: "detail", member: MemberRecord): void;
  (event: "memberCount", count: number): void;
}>();
const props = defineProps<{ refreshKey?: number }>();
const activeRole = ref<RoleKey>("admin");
const searchKeyword = ref("");
const members = ref<MemberRecord[]>([]);
const roleList = ref<RoleDto[]>([]);
const permissions = computed<PermissionRecord[]>(() =>
  getPermissions(activeRole.value),
);
const statistics = ref({
  annotatorNum: 0,
  projectManagerNum: 0,
  qualityInspectorNum: 0,
  systemAdminNum: 0,
  totalMemberNum: 0,
});
const total = ref(0);
const loading = ref(false);
const pageNo = ref(1);
const pageSize = ref(10);
const pageSizeOptions = [5, 10, 20, 50, 100].map(String);
const roleName = computed(
  () =>
    roleList.value.find((role) => role.id === getRoleId(activeRole.value))
      ?.roleName ?? t(`memberManagement.roles.${activeRole.value}.name`),
);

/** 将页面角色键映射为 OpenAPI 约定的角色 ID。 */
function getRoleId(role: RoleKey): number {
  return { admin: 1, manager: 2, annotator: 3, reviewer: 4 }[role];
}

/** 将接口成员转换为页面列表需要的展示结构。 */
function mapMember(member: MemberRecordDto): MemberRecord {
  return {
    id: String(member.id),
    name: member.userName,
    account: member.loginName,
    email: member.email,
    phone: member.phone,
    group: member.workGroupName ?? t("memberManagement.unassignedGroup"),
    role:
      ({ 1: "admin", 2: "manager", 3: "annotator", 4: "reviewer" } as const)[
        member.roleId
      ] ?? "admin",
    responsibility: member.jobDescription ?? "-",
    status: "active",
  };
}

/** 获取当前角色的成员列表，失败时保留空状态并提示用户。 */
async function loadMembers(): Promise<void> {
  loading.value = true;
  try {
    const result = await getMemberListApi({
      keyword: searchKeyword.value.trim() || undefined,
      pageNo: pageNo.value,
      pageSize: pageSize.value,
      roleId: getRoleId(activeRole.value),
    });
    members.value = result.list.map(mapMember);
    total.value = result.total;
    statistics.value = result.stat;
    emit("memberCount", result.stat.totalMemberNum);
  } catch {
    members.value = [];
    total.value = 0;
  } finally {
    loading.value = false;
  }
}

/** 公开刷新方法，供创建成员成功后重新加载接口数据。 */
async function reload(): Promise<void> {
  await loadMembers();
}
defineExpose({ reload });

onMounted(reload);
watch(() => props.refreshKey, reload);

/** 统计当前角色成员数，为角色卡和列表摘要提供统一数据。 */
function getRoleCount(role: RoleKey): number {
  return {
    admin: statistics.value.systemAdminNum,
    manager: statistics.value.projectManagerNum,
    annotator: statistics.value.annotatorNum,
    reviewer: statistics.value.qualityInspectorNum,
  }[role];
}

/** 按角色和姓名、账号、邮箱、手机号过滤成员。 */
const filteredMembers = computed(() => members.value);

/** 切换角色时清空旧搜索词，避免角色切换后出现误导性空结果。 */
function handleRoleChange(role: RoleKey): void {
  activeRole.value = role;
  searchKeyword.value = "";
  pageNo.value = 1;
  emit("roleChange", role);
  void reload();
}

/** 搜索条件变化后重新请求当前角色成员。 */
function handleSearch(): void {
  pageNo.value = 1;
  void loadMembers();
}

/** 使用 Ant Design 分页组件切换页码或每页条数。 */
function handlePaginationChange(page: number, size: number): void {
  pageNo.value = page;
  pageSize.value = size;
  void loadMembers();
}

/** 使用 Ant Design 分页器提供的范围，生成当前页的中文总数文案。 */
function renderPaginationTotal(
  totalCount: number,
  range: [number, number],
): string {
  return t("memberManagement.paginationTotal", {
    end: range[1],
    start: range[0],
    total: totalCount,
  });
}

/** 将成员详情操作交给页面入口，由页面统一控制详情弹窗生命周期。 */
function handleDetail(member: MemberRecord): void {
  emit("detail", member);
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
    <a-spin :spinning="loading">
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
                <strong>{{
                  t(`navigation.menus.${permission.nameKey}`)
                }}</strong
                ><span>{{
                  t(`navigation.groups.${permission.moduleKey}`)
                }}</span>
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
              @change="handleSearch"
              ><template #prefix><SearchOutlined /></template
            ></a-input>
          </div>
          <a-spin :spinning="loading">
            <div v-if="filteredMembers.length" class="member-list">
              <div
                v-for="member in filteredMembers"
                :key="member.id"
                class="member-row"
              >
                <a-avatar :class="['member-avatar', member.role]">{{
                  member.name.slice(0, 1)
                }}</a-avatar>
                <div class="member-copy">
                  <div class="member-name">
                    <strong>{{ member.name }}</strong
                    ><a-tag :class="['role-tag', member.role]">{{
                      roleName
                    }}</a-tag>
                  </div>
                  <div class="member-meta">
                    <span><MailOutlined />{{ member.email }}</span
                    ><span><PhoneOutlined />{{ member.phone }}</span
                    ><span><ApartmentOutlined />{{ member.group }}</span>
                  </div>
                </div>
                <a-button
                  class="more-button"
                  type="text"
                  :aria-label="t('memberManagement.detailModal.open')"
                  @click="handleDetail(member)"
                  ><MoreOutlined
                /></a-button>
              </div>
            </div>
            <a-empty v-else :description="t('memberManagement.emptySearch')" />
          </a-spin>
          <div class="list-footer">
            <a-pagination
              :current="pageNo"
              :page-size="pageSize"
              :total="total"
              :page-size-options="pageSizeOptions"
              show-size-changer
              :show-total="renderPaginationTotal"
              size="small"
              @change="handlePaginationChange"
            />
          </div>
        </a-card>
      </div>
    </a-spin>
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
  border: 1px solid transparent;
  border-radius: 0.06rem;
  font-size: 0.15rem;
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
  border-color: #dbe5ff;
  background: #f1f5ff;
  color: #7857e9;
}
.amber .role-top span {
  border-color: #f7e7c9;
  background: #fff8ed;
  color: #d88a2d;
}
.green .role-top span {
  border-color: #d8efe4;
  background: #effaf4;
  color: #2f8f67;
}
.rose .role-top span {
  border-color: #f5dce0;
  background: #fff3f4;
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
  grid-template-columns: 36px minmax(0, 1fr) 34px;
  gap: 14px;
  align-items: center;
  min-height: 78px;
  padding: 13px 20px;
  border-bottom: 1px solid var(--dm-border-2);
}
.member-avatar {
  width: 32px;
  height: 32px;
  font-size: 0.14rem;
  font-weight: 700;
}
.member-avatar.admin {
  background: #edf3ff;
  color: #4f6fe2;
}
.member-avatar.manager {
  background: #fff5e7;
  color: #d88a2d;
}
.member-avatar.annotator {
  background: #edf8f1;
  color: #2f8f67;
}
.member-avatar.reviewer {
  background: #fff0f1;
  color: #d66574;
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
.role-tag {
  border: 0;
}
.role-tag.admin {
  background: #edf3ff;
  color: #4f6fe2;
}
.role-tag.manager {
  background: #fff5e7;
  color: #d88a2d;
}
.role-tag.annotator {
  background: #edf8f1;
  color: #2f8f67;
}
.role-tag.reviewer {
  background: #fff0f1;
  color: #d66574;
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
  justify-content: flex-end;
  align-items: center;
  min-height: 64px;
  padding: 0 20px;
  color: var(--dm-text-2);
  font-size: 0.12rem;
}
.list-footer :deep(.ant-pagination) {
  margin: 0;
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
