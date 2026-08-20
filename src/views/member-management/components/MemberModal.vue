<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import type { FormInstance } from "ant-design-vue";
import { UserAddOutlined, UserOutlined } from "@ant-design/icons-vue";
import {
  getRoleListApi,
  getWorkGroupListApi,
  type RoleDto,
  type WorkGroupDto,
} from "@/api/member-management";
import type { MemberRecord, RoleKey } from "../data";

export interface MemberForm {
  account: string;
  email: string;
  group: string;
  name: string;
  password: string;
  phone: string;
  role: RoleKey;
  responsibility: string;
}

type MemberModalMode = "create" | "detail";

const props = withDefaults(
  defineProps<{
    defaultRole?: RoleKey;
    member?: MemberRecord | null;
    mode?: MemberModalMode;
    open: boolean;
  }>(),
  { defaultRole: "admin", member: null, mode: "create" },
);
const emit = defineEmits<{
  (event: "update:open", value: boolean): void;
  (event: "submit", value: MemberForm): void;
}>();
const { t } = useI18n();
const formRef = ref<FormInstance>();
const roleList = ref<RoleDto[]>([]);
const groupList = ref<WorkGroupDto[]>([]);
const form = reactive<MemberForm>({
  name: "",
  account: "",
  phone: "",
  email: "",
  password: "",
  group: "",
  role: props.defaultRole,
  responsibility: "",
});
const isDetail = computed(() => props.mode === "detail");
const roleOptions = computed(() =>
  roleList.value.map((role) => ({
    value:
      ({ 1: "admin", 2: "manager", 3: "annotator", 4: "reviewer" } as const)[
        role.id
      ] ?? "admin",
    label: role.roleName,
  })),
);
const groupOptions = computed(() =>
  groupList.value.map((group) => ({
    value: group.groupName,
    label: group.groupName,
  })),
);
const selectedGroup = computed<string | undefined>(
  () => form.group || undefined,
);
/** 系统管理员和项目经理不能归属工作分组，其余角色可以选择。 */
const groupDisabled = computed(
  () => isDetail.value || form.role === "admin" || form.role === "manager",
);

/** 将成员数据映射为表单展示值，详情模式使用角色摘要作为职责说明。 */
function fillForm(member: MemberRecord | null): void {
  Object.assign(
    form,
    member
      ? {
          ...member,
          password: "",
          responsibility: t(
            `memberManagement.roles.${member.role}.description`,
          ),
        }
      : {
          name: "",
          account: "",
          phone: "",
          email: "",
          password: "",
          group: "",
          role: props.defaultRole,
          responsibility: "",
        },
  );
}

/** 打开新增弹窗时加载角色和工作分组下拉选项。 */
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

/** 打开弹窗时初始化新增表单或回显当前成员详情。 */
watch(
  () => [props.open, props.member, props.defaultRole] as const,
  ([open, member]) => {
    if (open) {
      fillForm(isDetail.value ? member : null);
      void loadLookups();
    }
  },
  { immediate: true },
);

/** 角色变化后清除管理角色不允许使用的工作分组。 */
watch(
  () => form.role,
  () => {
    if (!isDetail.value && groupDisabled.value) form.group = "";
  },
);

/** 校验新增成员表单并向页面提交；详情模式不允许提交。 */
async function handleSubmit(): Promise<void> {
  if (isDetail.value) return;
  await formRef.value?.validate();
  emit("submit", { ...form });
  emit("update:open", false);
}

/** 关闭弹窗，不修改成员或当前列表状态。 */
function handleClose(): void {
  emit("update:open", false);
}

/** 将下拉框清空状态转换为空字符串，保持提交参数类型稳定。 */
function handleGroupChange(value: string | undefined): void {
  form.group = value ?? "";
}
</script>

<template>
  <a-modal
    :open="props.open"
    width="760px"
    centered
    destroy-on-close
    :class="isDetail ? 'member-detail-modal' : 'add-member-modal'"
    @cancel="handleClose"
  >
    <template #title>
      <div class="member-modal-title">
        <span class="member-modal-title__icon" aria-hidden="true">
          <component :is="isDetail ? UserOutlined : UserAddOutlined" />
        </span>
        <span class="member-modal-title__copy">
          <strong>{{
            t(
              isDetail
                ? "memberManagement.detailModal.title"
                : "memberManagement.modal.title",
            )
          }}</strong>
          <small>{{
            t(
              isDetail
                ? "memberManagement.detailModal.description"
                : "memberManagement.modal.description",
            )
          }}</small>
        </span>
      </div>
    </template>

    <a-form ref="formRef" layout="vertical" :model="form" class="member-form">
      <a-form-item
        :label="t('memberManagement.modal.name')"
        name="name"
        :rules="
          isDetail
            ? undefined
            : [
                {
                  required: true,
                  message: t('memberManagement.modal.requiredName'),
                },
              ]
        "
      >
        <a-input
          v-model:value="form.name"
          size="large"
          :disabled="isDetail"
          :placeholder="t('memberManagement.modal.namePlaceholder')"
        />
      </a-form-item>
      <a-form-item
        :label="t('memberManagement.modal.account')"
        name="account"
        :rules="
          isDetail
            ? undefined
            : [
                {
                  required: true,
                  message: t('memberManagement.modal.requiredAccount'),
                },
              ]
        "
      >
        <a-input
          v-model:value="form.account"
          size="large"
          :disabled="isDetail"
          :placeholder="t('memberManagement.modal.accountPlaceholder')"
        />
      </a-form-item>
      <a-form-item :label="t('memberManagement.modal.phone')" name="phone">
        <a-input
          v-model:value="form.phone"
          size="large"
          :disabled="isDetail"
          :placeholder="t('memberManagement.modal.phonePlaceholder')"
        />
      </a-form-item>
      <a-form-item
        :label="t('memberManagement.modal.email')"
        name="email"
        :rules="
          isDetail
            ? undefined
            : [
                {
                  type: 'email',
                  message: t('memberManagement.modal.requiredEmail'),
                },
              ]
        "
      >
        <a-input
          v-model:value="form.email"
          size="large"
          :disabled="isDetail"
          :placeholder="t('memberManagement.modal.emailPlaceholder')"
        />
      </a-form-item>
      <a-form-item
        :label="t('memberManagement.modal.password')"
        name="password"
        :rules="
          isDetail
            ? undefined
            : [
                {
                  required: true,
                  min: 8,
                  message: t('memberManagement.modal.requiredPassword'),
                },
              ]
        "
      >
        <a-input-password
          v-model:value="form.password"
          size="large"
          :disabled="isDetail"
          autocomplete="new-password"
          :placeholder="t('memberManagement.modal.passwordPlaceholder')"
        />
      </a-form-item>
      <a-form-item :label="t('memberManagement.modal.group')">
        <a-select
          :value="selectedGroup"
          @change="handleGroupChange"
          allow-clear
          size="large"
          :disabled="groupDisabled"
          :placeholder="
            t(
              groupDisabled
                ? 'memberManagement.modal.groupUnavailable'
                : 'memberManagement.modal.groupPlaceholder',
            )
          "
          :options="groupOptions"
          class="full-width"
        />
      </a-form-item>
      <a-form-item
        :label="t('memberManagement.modal.role')"
        name="role"
        class="form-full"
        :rules="
          isDetail
            ? undefined
            : [
                {
                  required: true,
                  message: t('memberManagement.modal.requiredRole'),
                },
              ]
        "
      >
        <a-select
          v-model:value="form.role"
          size="large"
          :disabled="isDetail"
          :options="roleOptions"
          class="full-width"
        />
      </a-form-item>
      <a-form-item
        :label="t('memberManagement.modal.responsibility')"
        class="form-full"
      >
        <a-textarea
          v-model:value="form.responsibility"
          :rows="4"
          :disabled="isDetail"
          :placeholder="t('memberManagement.modal.responsibilityPlaceholder')"
        />
      </a-form-item>
    </a-form>

    <template #footer>
      <a-button
        v-if="isDetail"
        type="primary"
        size="large"
        @click="handleClose"
      >
        {{ t("memberManagement.detailModal.close") }}
      </a-button>
      <template v-else>
        <a-button size="large" @click="handleClose">{{
          t("memberManagement.modal.cancel")
        }}</a-button>
        <a-button type="primary" size="large" @click="handleSubmit">{{
          t("memberManagement.modal.confirm")
        }}</a-button>
      </template>
    </template>
  </a-modal>
</template>

<style scoped lang="less">
.member-modal-title {
  display: flex;
  gap: 14px;
  align-items: center;
}
.member-modal-title__icon {
  display: grid;
  width: 42px;
  height: 42px;
  flex: 0 0 auto;
  place-items: center;
  border-radius: 0.1rem;
  background: #edf3ff;
  color: #4f6fe2;
  font-size: 0.2rem;
}
.member-modal-title__copy strong,
.member-modal-title__copy small {
  display: block;
}
.member-modal-title__copy strong {
  color: var(--dm-text);
  font-size: 0.2rem;
  line-height: 1.3;
}
.member-modal-title__copy small {
  margin-top: 4px;
  color: var(--dm-text-2);
  font-size: 0.13rem;
  font-weight: 400;
}
.member-form {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 16px;
  padding-top: 12px;
}
.form-full {
  grid-column: 1 / -1;
}
.full-width {
  width: 100%;
}
.member-form :deep(.ant-form-item) {
  margin-bottom: 16px;
}
.member-form :deep(.ant-form-item-label > label) {
  font-weight: 600;
}
.member-form :deep(.ant-input[disabled]),
.member-form :deep(.ant-input-affix-wrapper-disabled),
.member-form :deep(.ant-select-disabled .ant-select-selector),
.member-form :deep(.ant-input-textarea textarea[disabled]) {
  color: var(--dm-text-2);
  background: #f5f7fa;
}
.member-form :deep(.ant-select-disabled .ant-select-selection-placeholder) {
  color: var(--dm-text-3);
  opacity: 1;
}
@media (max-width: 720px) {
  .member-form {
    grid-template-columns: 1fr;
  }
  .form-full {
    grid-column: auto;
  }
}
</style>
