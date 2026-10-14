<script setup lang="ts">
import { computed, inject, onMounted, reactive, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { message } from "ant-design-vue";
import type { FormInstance } from "ant-design-vue";
import {
  ApartmentOutlined,
  CloseOutlined,
  SearchOutlined,
} from "@ant-design/icons-vue";
import { useI18n } from "vue-i18n";
import {
  createWorkGroupApi,
  getMemberListApi,
  getWorkGroupDetailApi,
  updateWorkGroupApi,
  type MemberRecordDto,
  type WorkGroupType,
} from "@/api/member-management";
import {
  MAIN_LAYOUT_BREADCRUMB,
  type MainLayoutBreadcrumbSetter,
} from "@/constants/inject";

const MEMBER_PAGE_SIZE = 10;
const SELECTED_PAGE_SIZE = 8;

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const setLayoutPath = inject<MainLayoutBreadcrumbSetter>(
  MAIN_LAYOUT_BREADCRUMB,
);

/** 由路由名称推导页面模式，两条路由共用本组件。 */
const mode = computed(() =>
  route.name === "group-management-create" ? "create" : "edit",
);

/** 编辑模式按路由参数加载分组；非法主键直接进入失败态。 */
const groupId = computed<number | null>(() => {
  if (mode.value === "create") return null;
  const parsed = Number(route.params.id);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
});

const loading = ref(false);
const loadFailed = ref(false);
const submitting = ref(false);
const formRef = ref<FormInstance>();
const availableMembers = ref<MemberRecordDto[]>([]);
const memberKeyword = ref("");
const memberPage = ref(1);
const selectedPage = ref(1);

/** 分组表单；按设计稿不展示分组用途，编辑时沿用分组既有 groupType 提交。 */
const form = reactive({
  name: "",
  memberIds: [] as string[],
});
/** 编辑模式暂存分组既有用途，提交时原样回传，不改变分组类型。 */
const editingGroupType = ref<WorkGroupType | undefined>(undefined);

/** 左栏候选成员按关键字过滤后分页展示。 */
const filteredMembers = computed(() => {
  const word = memberKeyword.value.trim().toLowerCase();
  return word
    ? availableMembers.value.filter((member) =>
        member.userName.toLowerCase().includes(word),
      )
    : availableMembers.value;
});
const pagedMembers = computed(() => {
  const start = (memberPage.value - 1) * MEMBER_PAGE_SIZE;
  return filteredMembers.value.slice(start, start + MEMBER_PAGE_SIZE);
});

/** 右栏已选成员分页展示。 */
const selectedMembers = computed(() =>
  availableMembers.value.filter((member) =>
    form.memberIds.includes(String(member.id)),
  ),
);
const pagedSelectedMembers = computed(() => {
  const start = (selectedPage.value - 1) * SELECTED_PAGE_SIZE;
  return selectedMembers.value.slice(start, start + SELECTED_PAGE_SIZE);
});

/** 当前候选页的成员标识，用于顶部“全选本页”操作。 */
const currentPageKeys = computed(() =>
  pagedMembers.value.map((member) => String(member.id)),
);

/** 重置表单；编辑模式等待详情回填。 */
function formReset(): void {
  Object.assign(form, { name: "", memberIds: [] as string[] });
  editingGroupType.value = undefined;
  memberKeyword.value = "";
  memberPage.value = 1;
  selectedPage.value = 1;
  formRef.value?.clearValidate();
}

/** 返回分组列表页。 */
function handleBack(): void {
  void router.push({ name: "group-management" });
}

/** 加载可选成员；成员来源于后端而非页面静态数据。 */
async function loadCandidateMembers(): Promise<void> {
  try {
    const result = await getMemberListApi({ pageNo: 1, pageSize: 100 });
    availableMembers.value = result.list;
  } catch {
    availableMembers.value = [];
  }
}

/** 编辑模式加载分组详情并回填名称与成员归属。 */
async function load(): Promise<void> {
  if (mode.value === "create" || groupId.value === null) {
    if (mode.value === "edit") loadFailed.value = true;
    return;
  }
  loading.value = true;
  loadFailed.value = false;
  try {
    const detail = await getWorkGroupDetailApi(groupId.value);
    editingGroupType.value = detail.groupType;
    form.name = detail.groupName;
    form.memberIds = detail.members.map((member) => String(member.id));
  } catch {
    loadFailed.value = true;
    message.error(t("memberManagement.feedback.operationFailed"));
  } finally {
    loading.value = false;
  }
}

/** 在已选数量减少后校正页码，避免停留在已经不存在的末页。 */
function normalizeSelectedPage(): void {
  const pageCount = Math.max(
    1,
    Math.ceil(selectedMembers.value.length / SELECTED_PAGE_SIZE),
  );
  selectedPage.value = Math.min(selectedPage.value, pageCount);
}

/** 维护成员选中集合，并同步右侧已选列表的有效页码。 */
function toggleMember(memberId: string, checked: boolean): void {
  form.memberIds = checked
    ? Array.from(new Set([...form.memberIds, memberId]))
    : form.memberIds.filter((id) => id !== memberId);
  normalizeSelectedPage();
}

/** 从右侧已选列表删除成员，即取消该成员的选择状态。 */
function handleRemoveMember(memberId: string): void {
  toggleMember(memberId, false);
}

/** 全选或取消全选当前页成员。 */
function toggleCurrentPage(checked: boolean): void {
  const currentPageKeys = pagedMembers.value.map((member) => String(member.id));
  form.memberIds = checked
    ? Array.from(new Set([...form.memberIds, ...currentPageKeys]))
    : form.memberIds.filter((id) => !currentPageKeys.includes(id));
}

/** 全选全部候选成员。 */
function selectAllMembers(): void {
  form.memberIds = availableMembers.value.map((member) => String(member.id));
}

/** 从已选成员集合中移除单个成员，并同步左侧勾选状态。 */
function removeSelectedMember(memberId: string): void {
  form.memberIds = form.memberIds.filter((id) => id !== memberId);
}

/** 清空已选成员。 */
function clearSelected(): void {
  form.memberIds = [];
  selectedPage.value = 1;
}

/** 校验并提交；新增沿用先创建后补成员的两段式流程，编辑直接调用更新接口。 */
async function handleSubmit(): Promise<void> {
  try {
    await formRef.value?.validate();
  } catch {
    // 校验失败时由表单项展示字段级错误信息。
    return;
  }
  submitting.value = true;
  try {
    const groupName = form.name.trim();
    const memberIds = form.memberIds.map(Number);
    if (mode.value === "create") {
      const saved = await createWorkGroupApi({ groupName });
      if (memberIds.length) {
        await updateWorkGroupApi(saved.id, { groupName, memberIds });
      }
    } else if (groupId.value !== null) {
      await updateWorkGroupApi(groupId.value, {
        groupName,
        groupType: editingGroupType.value,
        memberIds,
      });
    }
    message.success(t("memberManagement.feedback.groupSaved"));
    handleBack();
  } catch (error: unknown) {
    message.error(
      error instanceof Error
        ? error.message
        : t("memberManagement.feedback.operationFailed"),
    );
  } finally {
    submitting.value = false;
  }
}

/** 定制主布局面包屑：分组管理 > 当前页面标题。 */
function syncBreadcrumb(): void {
  setLayoutPath?.(() => [
    { path: "/group-management", title: t("navigation.menus.groupManagement") },
    { path: route.fullPath, title: t(pageTitleKey.value) },
  ]);
}

const pageTitleKey = computed(() =>
  mode.value === "create"
    ? "navigation.pages.groupCreate"
    : "navigation.pages.groupEdit",
);

onMounted(() => {
  syncBreadcrumb();
  formReset();
  void load();
  void loadCandidateMembers();
});

// 两条路由复用同一组件且布局 router-view 未加 key，路由变化时需重新同步。
watch(
  () => route.fullPath,
  () => {
    syncBreadcrumb();
    formReset();
    void load();
  },
);
</script>

<template>
  <main class="group-form-page">
    <a-result
      v-if="loadFailed"
      status="404"
      :title="t('memberManagement.feedback.operationFailed')"
    >
      <template #extra>
        <a-button @click="handleBack">{{
          t("groupManagement.createPage.cancel")
        }}</a-button>
      </template>
    </a-result>
    <template v-else>
      <DmAppFormPageShell>
        <a-spin :spinning="loading">
          <a-form
            ref="formRef"
            class="app-form-page-form"
            :model="form"
            layout="vertical"
            autocomplete="off"
          >
            <a-form-item
              name="name"
              :label="t('groupManagement.createPage.name')"
              :rules="[
                {
                  required: true,
                  message: t('groupManagement.createPage.requiredName'),
                },
              ]"
            >
              <a-input
                v-model:value="form.name"
                :placeholder="t('groupManagement.createPage.namePlaceholder')"
              />
            </a-form-item>
            <a-form-item
              class="gfp-members"
              :label="t('groupManagement.createPage.members')"
            >
              <div class="gfp-pickers">
                <section class="gfp-panel">
                  <header class="gfp-panel-head">
                    <span>{{
                      t("groupManagement.createPage.candidateTitle", {
                        count: filteredMembers.length,
                      })
                    }}</span>
                    <span class="gfp-panel-head-actions">
                      <a-button
                        type="link"
                        size="small"
                        @click="selectAllMembers"
                        >{{
                          t("groupManagement.createPage.selectAllMembers")
                        }}</a-button
                      >
                      <a-button
                        type="link"
                        size="small"
                        @click="toggleCurrentPage(true)"
                        >{{
                          t("groupManagement.createPage.selectCurrentPage")
                        }}</a-button
                      >
                    </span>
                  </header>
                  <div class="gfp-panel-body">
                    <a-input
                      v-model:value="memberKeyword"
                      allow-clear
                      :placeholder="
                        t('groupManagement.createPage.searchPlaceholder')
                      "
                      @change="memberPage = 1"
                    >
                      <template #prefix> <SearchOutlined /> </template>
                    </a-input>
                    <div class="gfp-list">
                      <a-checkbox
                        v-for="member in pagedMembers"
                        :key="member.id"
                        class="gfp-member-item"
                        :checked="form.memberIds.includes(String(member.id))"
                        @change="
                          toggleMember(String(member.id), $event.target.checked)
                        "
                        >{{ member.userName }}</a-checkbox
                      >
                    </div>
                    <div class="gfp-pagination">
                      <span>{{
                        t("groupManagement.createPage.total", {
                          count: filteredMembers.length,
                        })
                      }}</span>
                      <a-pagination
                        :current="memberPage"
                        :page-size="MEMBER_PAGE_SIZE"
                        :total="filteredMembers.length"
                        size="small"
                        :show-size-changer="false"
                        @change="(page: number) => (memberPage = page)"
                      />
                    </div>
                  </div>
                </section>
                <section class="gfp-panel">
                  <header class="gfp-panel-head">
                    <span>{{
                      t("groupManagement.createPage.selectedTitle", {
                        count: selectedMembers.length,
                      })
                    }}</span>
                  </header>
                  <div class="gfp-panel-body">
                    <div class="gfp-selected-head">
                      <span>{{
                        t("groupManagement.createPage.selectedHead")
                      }}</span>
                      <a-button
                        type="link"
                        size="small"
                        @click="clearSelected"
                        >{{ t("groupManagement.createPage.clear") }}</a-button
                      >
                    </div>
                    <div class="gfp-list gfp-selected-list">
                      <div
                        v-for="member in pagedSelectedMembers"
                        :key="member.id"
                        class="gfp-selected-item"
                      >
                        <span class="gfp-selected-name">{{
                          member.userName
                        }}</span>
                        <a-button
                          type="link"
                          danger
                          size="small"
                          class="gfp-remove-member"
                          @click="handleRemoveMember(String(member.id))"
                          >{{
                            t("groupManagement.createPage.remove")
                          }}</a-button
                        >
                      </div>
                    </div>
                    <div class="gfp-pagination">
                      <span>{{
                        t("groupManagement.createPage.total", {
                          count: selectedMembers.length,
                        })
                      }}</span>
                      <a-pagination
                        :current="selectedPage"
                        :page-size="SELECTED_PAGE_SIZE"
                        :total="selectedMembers.length"
                        size="small"
                        :show-size-changer="false"
                        @change="(page: number) => (selectedPage = page)"
                      />
                    </div>
                  </div>
                </section>
              </div>
            </a-form-item>
          </a-form>
        </a-spin>
        <template #actions>
          <a-button
            type="primary"
            :loading="submitting"
            @click="handleSubmit"
            >{{ t("common.confirmAction") }}</a-button
          >
          <a-button :disabled="submitting" @click="handleBack">{{
            t("groupManagement.createPage.cancel")
          }}</a-button>
        </template>
      </DmAppFormPageShell>
    </template>
  </main>
</template>

<style scoped>
.group-form-page {
  height: 100%;
}

.group-form-page :deep(.gfp-members .ant-form-item-control-input-content) {
  width: 100%;
  max-width: none;
}

/* 双栏成员选择器：左候选右已选，翻页控件固定在面板框内底部。 */
.gfp-pickers {
  display: grid;
  grid-template-columns: repeat(2, 400px);
  width: fit-content;
  min-width: 816px;
  max-width: 100%;
  gap: 16px;
  overflow-x: auto;
}

.gfp-panel {
  display: flex;
  flex-direction: column;
  min-width: 400px;
  flex: 0 0 400px;
  width: 400px;
  height: 540px;
  border: 1px solid var(--dm-border-2);
  border-radius: 8px;
  overflow: hidden;
}

.gfp-panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex: 0 0 auto;
  padding: 12px 16px;
  border-bottom: 1px solid var(--dm-border-2);
  font-weight: 600;
}

.gfp-panel-head-actions {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.gfp-panel-body {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
  gap: 8px;
  padding: 12px 16px;
}

.gfp-list {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  min-height: 0;
  overflow-y: auto;
  gap: 4px;
  padding: 4px 0;
}

.gfp-list :deep(.ant-checkbox-wrapper + .ant-checkbox-wrapper) {
  margin-inline-start: 0;
}

.gfp-member-item,
.gfp-selected-item {
  box-sizing: border-box;
  min-height: 32px;
  padding: 0 8px;
}

.gfp-member-item {
  display: flex;
  align-items: center;
}

.gfp-selected-head {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  justify-content: space-between;
  box-sizing: border-box;
  height: 38px;
  min-height: 38px;
  padding: 0 12px;
  background: var(--dm-fill-4);
  border-radius: 4px;
}

.gfp-selected-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  border-radius: 4px;
}

.gfp-selected-item:hover {
  background: var(--dm-item-hover-bg);
}

.gfp-selected-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gfp-remove-member {
  flex: 0 0 auto;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.16s ease;
}

.gfp-selected-item:hover .gfp-remove-member,
.gfp-selected-item:focus-within .gfp-remove-member {
  opacity: 1;
  pointer-events: auto;
}

.gfp-pagination {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  justify-content: space-between;
  margin-top: 8px;
  padding-top: 10px;
  border-top: 1px solid var(--dm-border-2);
  color: var(--dm-text-3);
}

@media (max-width: 960px) {
  .gfp-pickers {
    grid-template-columns: 400px;
    min-width: 400px;
  }
}

@media (max-width: 440px) {
  .gfp-pickers {
    grid-template-columns: minmax(0, 1fr);
    min-width: 0;
  }

  .gfp-panel {
    min-width: 0;
  }
}
</style>
