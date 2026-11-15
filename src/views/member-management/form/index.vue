<script setup lang="ts">
import { computed, inject, onMounted, ref } from "vue";
import { message } from "ant-design-vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";

import {
  createMemberApi,
  updateMemberApi,
  type CreateMemberInput,
  type MemberRecordDto,
  type UpdateMemberInput,
} from "@/api/member-management";
import {
  MAIN_LAYOUT_BREADCRUMB,
  type MainLayoutBreadcrumbSetter,
} from "@/constants/inject";
import { MemberRoleCode } from "@/constants/member";
import { useMemberStore } from "@/stores/member";
import MemberFormPanel, {
  type MemberFormValues,
} from "@/views/member-management/components/MemberFormPanel.vue";

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const memberStore = useMemberStore();
const setLayoutPath = inject<MainLayoutBreadcrumbSetter>(
  MAIN_LAYOUT_BREADCRUMB,
);
const submitting = ref(false);
const accountError = ref("");
const isEdit = computed(() => route.name === "member-edit");
const memberId = computed(() => Number(route.params.id));
const member = computed<MemberRecordDto | null>(() => {
  if (!isEdit.value || !Number.isInteger(memberId.value)) return null;
  return memberStore.members.find((item) => item.id === memberId.value) ?? null;
});
const formMode = computed(() => (isEdit.value ? "edit" : "create"));

/** 将表单公共字段转换为成员写接口参数。 */
function buildMemberInput(values: MemberFormValues): Omit<
  UpdateMemberInput,
  "email" | "workGroupId"
> & {
  workGroupId?: number;
} {
  return {
    jobDescription: values.remark.trim() || undefined,
    phone: values.phone.trim(),
    roleId: values.roleId ?? 0,
    userName: values.name.trim(),
    ...(values.groupId !== undefined ? { workGroupId: values.groupId } : {}),
  };
}

/** 识别后端账号唯一性错误，将其回显到账号字段。 */
function isDuplicateAccountError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return /(账号|登录名|login).*(重复|存在|duplicate)/i.test(error.message);
}

/** 取消编辑并返回成员列表。 */
function handleCancel(): void {
  void router.push({ name: "member-management" });
}

/** 按页面模式创建或更新成员，成功后刷新共享列表。 */
async function handleSubmit(values: MemberFormValues): Promise<void> {
  if (submitting.value || !values.roleId) return;
  // 商户管理员即使通过直接地址进入，也不得提交编辑请求。
  if (isEdit.value && member.value?.merchantEntryAdmin) return;
  submitting.value = true;
  accountError.value = "";
  try {
    const input = buildMemberInput(values);
    // 编辑路由必须同时具有有效 ID 和列表成员快照；新增模式没有当前成员。
    const currentMember = isEdit.value ? member.value : null;
    if (isEdit.value && (!Number.isInteger(memberId.value) || !currentMember)) {
      throw new Error(t("memberManagement.feedback.memberNotFound"));
    }
    const selectedRole = memberStore.roles.find(
      (role) => role.id === input.roleId,
    );
    // 仅系统管理员本人可以保留系统管理员角色，普通成员与新增成员均不得选择。
    if (
      selectedRole?.roleCode === MemberRoleCode.SystemAdministrator &&
      currentMember?.roleCode !== MemberRoleCode.SystemAdministrator
    ) {
      throw new Error(t("memberManagement.feedback.systemAdminRoleForbidden"));
    }
    if (isEdit.value) {
      await updateMemberApi(memberId.value, {
        ...input,
        email: currentMember?.email || undefined,
        // 系统管理员即使遭遇异常表单事件，也必须保持原角色。
        roleId:
          currentMember?.roleCode === MemberRoleCode.SystemAdministrator
            ? currentMember.roleId
            : input.roleId,
        workGroupId: values.groupId ?? null,
      });
    } else {
      const createInput: CreateMemberInput = {
        ...input,
        email: "",
        loginName: values.account.trim(),
      };
      await createMemberApi(createInput);
    }
    await memberStore.refresh();
    message.success(
      t(
        isEdit.value
          ? "memberManagement.feedback.memberUpdated"
          : "memberManagement.feedback.memberCreated",
      ),
    );
    await router.push({ name: "member-management" });
  } catch (error: unknown) {
    // 账号重复属于可就地修正的字段错误，其他错误使用全局提示。
    if (isDuplicateAccountError(error)) {
      accountError.value = t("memberManagement.form.duplicateAccount");
    } else {
      message.error(
        error instanceof Error
          ? error.message
          : t("memberManagement.feedback.operationFailed"),
      );
    }
  } finally {
    submitting.value = false;
  }
}

/** 加载编辑所需成员快照，并设置二级页面面包屑。 */
onMounted(async () => {
  try {
    await memberStore.initialize();
  } catch {
    message.error(t("memberManagement.feedback.operationFailed"));
  }
  if (isEdit.value && !member.value) {
    message.error(t("memberManagement.feedback.memberNotFound"));
    await router.replace({ name: "member-management" });
    return;
  }
  // 商户管理员不开放编辑页，直接访问时提示并返回成员列表。
  if (isEdit.value && member.value?.merchantEntryAdmin) {
    message.warning(t("memberManagement.feedback.merchantAdminReadonly"));
    await router.replace({ name: "member-management" });
    return;
  }
  const pageTitle = t(
    isEdit.value
      ? "navigation.pages.memberEdit"
      : "navigation.pages.memberCreate",
  );
  setLayoutPath?.(() => [
    {
      path: "/member-management",
      title: t("navigation.menus.memberManagement"),
    },
    { path: route.fullPath, title: pageTitle },
  ]);
});
</script>

<template>
  <main class="member-form-page">
    <MemberFormPanel
      v-model:account-error="accountError"
      :member="member"
      :mode="formMode"
      :submitting="submitting"
      @cancel="handleCancel"
      @submit="handleSubmit"
    />
  </main>
</template>

<style scoped lang="less">
.member-form-page {
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
}
</style>
