<script setup lang="ts">
import { computed, inject, onMounted, reactive, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { message } from "ant-design-vue";
import type { FormInstance } from "ant-design-vue";
import { UserOutlined } from "@ant-design/icons-vue";
import { useI18n } from "vue-i18n";
import {
  createMemberApi,
  getRoleListApi,
  getWorkGroupListApi,
  type RoleDto,
  type WorkGroupDto,
} from "@/api/member-management";
import { useMemberStore } from "@/stores/member";
import {
  MAIN_LAYOUT_BREADCRUMB,
  type MainLayoutBreadcrumbSetter,
} from "@/constants/inject";

/** 表单页模式：新增、编辑共用同一页面组件。 */
type FormPageMode = "create" | "edit";

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const store = useMemberStore();
const setLayoutPath = inject<MainLayoutBreadcrumbSetter>(
  MAIN_LAYOUT_BREADCRUMB,
);

/** 由路由名称推导页面模式，两条路由共用本组件。 */
const mode = computed<FormPageMode>(() =>
  route.name === "member-management-create" ? "create" : "edit",
);

/** 编辑模式按路由参数定位成员；非法主键直接进入失败态。 */
const memberId = computed<number | null>(() => {
  if (mode.value === "create") return null;
  const parsed = Number(route.params.id);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
});

const loading = ref(false);
const loadFailed = ref(false);
const submitting = ref(false);
const formRef = ref<FormInstance>();
const roleList = ref<RoleDto[]>([]);
const groupList = ref<WorkGroupDto[]>([]);

/** 成员表单；按设计稿不采集密码与邮箱，默认值策略待后端确认。 */
const form = reactive({
  account: "",
  roleId: undefined as number | undefined,
  name: "",
  phone: "",
  groupId: undefined as number | undefined,
  remark: "",
});

/** 表单校验规则按设计稿还原；账号唯一性由后端校验。 */
const rules = computed(() => ({
  account: [
    {
      required: true,
      message: t("memberManagement.createPage.requiredAccount"),
    },
    {
      pattern: /^[a-zA-Z][a-zA-Z0-9_-]{2,31}$/,
      message: t("memberManagement.createPage.accountPattern"),
    },
  ],
  roleId: [
    { required: true, message: t("memberManagement.createPage.requiredRole") },
  ],
  name: [
    { required: true, message: t("memberManagement.createPage.requiredName") },
  ],
  phone: [
    { required: true, message: t("memberManagement.createPage.requiredPhone") },
  ],
}));

const roleOptions = computed(() =>
  roleList.value.map((role) => ({ value: role.id, label: role.roleName })),
);
const groupOptions = computed(() =>
  groupList.value.map((group) => ({ value: group.id, label: group.groupName })),
);

/** 编辑模式登录账号创建后不可修改（生产既有规则）。 */
const accountDisabled = computed(() => mode.value === "edit");

/** 卡片头部复用增删改查通用图标体系。 */
const headerMode = computed(() =>
  mode.value === "create" ? ("create" as const) : ("update" as const),
);

/** 面包屑第二级与页头标题按模式取对应文案。 */
const pageTitleKey = computed(() =>
  mode.value === "create"
    ? "navigation.pages.memberCreate"
    : "navigation.pages.memberEdit",
);

/** 重置表单；新增模式字段全部留空。 */
function formReset(): void {
  Object.assign(form, {
    account: "",
    roleId: undefined,
    name: "",
    phone: "",
    groupId: undefined,
    remark: "",
  });
  formRef.value?.clearValidate();
}

/** 返回成员列表页。 */
function handleBack(): void {
  void router.push({ name: "member-management" });
}

/** 加载角色与工作分组下拉选项。 */
async function loadLookups(): Promise<void> {
  try {
    const [roles, groups] = await Promise.all([
      getRoleListApi(),
      getWorkGroupListApi(),
    ]);
    roleList.value = roles;
    groupList.value = groups;
  } catch {
    roleList.value = [];
    groupList.value = [];
  }
}

/** 编辑模式从共享 Store 定位成员；后端暂未提供成员详情接口。 */
async function load(): Promise<void> {
  if (mode.value === "create") return;
  if (memberId.value === null) {
    loadFailed.value = true;
    return;
  }
  loading.value = true;
  loadFailed.value = false;
  try {
    await store.initialize();
    const member =
      store.members.find((item) => item.id === memberId.value) ?? null;
    if (!member) {
      loadFailed.value = true;
      return;
    }
    Object.assign(form, {
      account: member.loginName,
      roleId: member.roleId,
      name: member.userName,
      phone: member.phone,
      groupId: member.workGroupId ?? undefined,
      remark: member.jobDescription ?? "",
    });
  } finally {
    loading.value = false;
  }
}

/** 校验并提交；新增调用创建接口，编辑暂因缺少更新接口给出明确提示。 */
async function handleSubmit(): Promise<void> {
  try {
    await formRef.value?.validate();
  } catch {
    // 校验失败时由表单项展示字段级错误信息。
    return;
  }
  if (mode.value === "edit") {
    // TODO: 后端暂未提供成员更新接口，接口就绪后在此提交表单数据。
    message.warning(t("memberManagement.feedback.actionUnavailable"));
    return;
  }
  submitting.value = true;
  try {
    await createMemberApi({
      loginName: form.account.trim(),
      roleId: form.roleId as number,
      userName: form.name.trim(),
      phone: form.phone.trim(),
      // 备注映射至既有职责说明字段；分组、邮箱与密码留空时省略请求字段。
      jobDescription: form.remark.trim() || undefined,
      ...(form.groupId !== undefined ? { workGroupId: form.groupId } : {}),
    });
    message.success(t("memberManagement.feedback.memberCreated"));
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

onMounted(() => {
  // 二级页面自行定制主布局面包屑：成员管理 > 新增/编辑成员。
  setLayoutPath?.(() => [
    {
      path: "/member-management",
      title: t("navigation.menus.memberManagement"),
    },
    { path: route.fullPath, title: t(pageTitleKey.value) },
  ]);
  formReset();
  void load();
  void loadLookups();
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

/** 定制主布局面包屑：成员管理 > 当前页面标题。 */
function syncBreadcrumb(): void {
  setLayoutPath?.(() => [
    {
      path: "/member-management",
      title: t("navigation.menus.memberManagement"),
    },
    { path: route.fullPath, title: t(pageTitleKey.value) },
  ]);
}
</script>

<template>
  <main class="member-form-page">
    <a-result
      v-if="loadFailed"
      status="404"
      :title="t('memberManagement.feedback.operationFailed')"
    >
      <template #extra>
        <a-button @click="handleBack">{{
          t("memberManagement.createPage.cancel")
        }}</a-button>
      </template>
    </a-result>
    <template v-else>
      <DmAppFormPageShell>
        <a-spin :spinning="loading">
          <DmAppFormHeader :mode="headerMode">
            <template #icon>
              <UserOutlined />
            </template>
            <template #title>{{
              mode === "create"
                ? t("memberManagement.createPage.title")
                : t("navigation.pages.memberEdit")
            }}</template>
            <template #subtitle>{{
              mode === "create"
                ? t("memberManagement.createPage.subtitle")
                : t("memberManagement.createPage.editSubtitle")
            }}</template>
          </DmAppFormHeader>
          <a-form
            ref="formRef"
            class="app-form-page-form"
            :model="form"
            :rules="rules"
            layout="vertical"
            autocomplete="off"
          >
            <a-form-item
              name="account"
              :label="t('memberManagement.createPage.account')"
              required
            >
              <a-input
                v-model:value="form.account"
                :disabled="accountDisabled"
                autocomplete="off"
                :placeholder="
                  t('memberManagement.createPage.accountPlaceholder')
                "
              />
            </a-form-item>
            <a-form-item
              name="roleId"
              :label="t('memberManagement.createPage.role')"
              required
            >
              <a-select
                v-model:value="form.roleId"
                :options="roleOptions"
                :placeholder="t('memberManagement.createPage.requiredRole')"
              />
            </a-form-item>
            <a-form-item
              name="name"
              :label="t('memberManagement.createPage.name')"
              required
            >
              <a-input
                v-model:value="form.name"
                :placeholder="t('memberManagement.createPage.namePlaceholder')"
              />
            </a-form-item>
            <a-form-item
              name="phone"
              :label="t('memberManagement.createPage.phone')"
              required
            >
              <a-input
                v-model:value="form.phone"
                :placeholder="t('memberManagement.createPage.phonePlaceholder')"
              />
            </a-form-item>
            <a-form-item
              name="groupId"
              :label="t('memberManagement.createPage.group')"
            >
              <a-select
                v-model:value="form.groupId"
                allow-clear
                :options="groupOptions"
                :placeholder="t('memberManagement.createPage.groupPlaceholder')"
              />
            </a-form-item>
            <a-form-item
              name="remark"
              :label="t('memberManagement.createPage.remark')"
            >
              <a-textarea
                v-model:value="form.remark"
                :rows="3"
                :placeholder="t('memberManagement.createPage.remarkPlaceholder')"
              />
            </a-form-item>
          </a-form>
        </a-spin>
        <template #actions>
          <a-button :disabled="submitting" @click="handleBack">{{
            t("memberManagement.createPage.cancel")
          }}</a-button>
          <a-button type="primary" :loading="submitting" @click="handleSubmit">{{
            mode === "create"
              ? t("memberManagement.createPage.submit")
              : t("memberManagement.createPage.save")
          }}</a-button>
        </template>
      </DmAppFormPageShell>
    </template>
  </main>
</template>

<style scoped>
.member-form-page {
  height: 100%;
}
</style>
