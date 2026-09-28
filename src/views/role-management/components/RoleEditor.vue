<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";
import { SettingOutlined } from "@ant-design/icons-vue";
import { message, type FormInstance } from "ant-design-vue";
import type { CheckboxValueType } from "ant-design-vue/es/checkbox/interface";
import type { RuleObject } from "ant-design-vue/es/form/interface";
import { useI18n } from "vue-i18n";

import {
  createRoleApi,
  getRolePermissionsApi,
  updateRoleApi,
  type PermissionMenuDto,
  type RoleDto,
} from "@/api/member-management";
import { MemberRoleCode } from "@/constants/member";
import { useMemberStore } from "@/stores/member";
import {
  collectCheckedPermissionIds,
  normalizePermissionSelection,
} from "@/views/role-management/data";

export type RoleEditorMode = "create" | "edit";

const props = defineProps<{
  mode: RoleEditorMode;
  roleId?: number;
}>();
const emit = defineEmits<{ cancel: []; saved: [] }>();
const { t } = useI18n();
const memberStore = useMemberStore();
const formRef = ref<FormInstance>();
const loading = ref(false);
const submitting = ref(false);
const editPermissionGroups = ref<PermissionMenuDto[]>([]);
const editPermissionsLoaded = ref(false);
const form = reactive({ name: "", remark: "", menuIds: [] as number[] });
const isEdit = computed(() => props.mode === "edit");
const roles = computed<RoleDto[]>(() => memberStore.roles);
const permissionGroups = computed(() =>
  isEdit.value ? editPermissionGroups.value : memberStore.permissions,
);
const permissionsReady = computed(
  () =>
    (isEdit.value && editPermissionsLoaded.value) ||
    (!isEdit.value && memberStore.permissionStatus === "initialized"),
);
const titleKey = computed(() =>
  isEdit.value
    ? "roleManagement.editor.editTitle"
    : "roleManagement.editor.createTitle",
);
const submitKey = computed(() =>
  isEdit.value
    ? "roleManagement.editor.actions.save"
    : "roleManagement.editor.actions.create",
);
const rules: Record<string, RuleObject[]> = {
  name: [
    {
      required: true,
      whitespace: true,
      message: t("roleManagement.editor.validation.requiredName"),
      trigger: "blur",
    },
  ],
};

/** 将未知接口异常转换为角色页面可理解的错误提示。 */
function getErrorMessage(error: unknown): string {
  return error instanceof Error && error.message
    ? error.message
    : t("roleManagement.feedback.operationFailed");
}

/** 系统默认管理员不可通过直接编辑地址绕过列表限制。 */
function isSystemAdmin(role: RoleDto): boolean {
  return role.roleCode === MemberRoleCode.SystemAdministrator;
}

/** 加载重名校验所需角色列表，并在编辑模式回填角色与权限。 */
async function loadEditor(): Promise<void> {
  loading.value = true;
  try {
    await memberStore.initialize();
    if (!isEdit.value) {
      await memberStore.initializePermissions();
      return;
    }

    const role = roles.value.find((item) => item.id === props.roleId);
    // 失效角色或系统管理员都不能进入可提交的编辑状态。
    if (!role || isSystemAdmin(role) || props.roleId === undefined) {
      message.error(t("roleManagement.feedback.notFound"));
      emit("cancel");
      return;
    }
    const detail = await getRolePermissionsApi(props.roleId);
    form.name = detail.roleName || role.roleName;
    form.remark = role.description ?? "";
    editPermissionGroups.value = detail.menuTree ?? [];
    form.menuIds = collectCheckedPermissionIds(editPermissionGroups.value);
    editPermissionsLoaded.value = true;
  } catch (error: unknown) {
    message.error(getErrorMessage(error));
  } finally {
    loading.value = false;
  }
}

/** 同步父子菜单勾选状态，并过滤复选框组件可能返回的非数字值。 */
function handlePermissionChange(values: CheckboxValueType[]): void {
  const changedIds = values.filter((value): value is number =>
    Number.isInteger(value),
  );
  form.menuIds = normalizePermissionSelection(
    permissionGroups.value,
    form.menuIds,
    changedIds,
  );
}

/** 名称变化后清除服务端或本地重名错误。 */
function handleNameInput(): void {
  formRef.value?.setFields([{ name: "name", errors: [] }]);
}

/** 在角色名称字段下展示唯一性错误。 */
function showDuplicateNameError(): void {
  formRef.value?.setFields([
    {
      name: "name",
      errors: [t("roleManagement.editor.validation.duplicateName")],
    },
  ]);
}

/** 判断接口消息是否表示角色名称冲突，兼容中英文服务端提示。 */
function isDuplicateNameError(error: unknown): boolean {
  return /重复|重名|已存在|duplicate|already exists/i.test(
    getErrorMessage(error),
  );
}

/** 校验角色名称并按新增或编辑模式保存完整权限集合。 */
async function handleSubmit(): Promise<void> {
  if (submitting.value) return;
  try {
    await formRef.value?.validate();
    const normalizedName = form.name.trim().toLowerCase();
    const duplicated = roles.value.some(
      (role) =>
        role.id !== props.roleId &&
        role.roleName.trim().toLowerCase() === normalizedName,
    );
    // 客户端已有同名角色时就地提示，服务端仍负责最终唯一性校验。
    if (duplicated) {
      showDuplicateNameError();
      return;
    }

    submitting.value = true;
    const input = {
      roleName: form.name.trim(),
      description: form.remark.trim() || undefined,
      menuIds: [...new Set(form.menuIds)],
    };
    if (isEdit.value && props.roleId !== undefined) {
      await updateRoleApi(props.roleId, input);
    } else {
      await createRoleApi(input);
    }
    await memberStore.refresh();
    message.success(t("roleManagement.feedback.saved"));
    emit("saved");
  } catch (error: unknown) {
    // 表单校验错误已展示在字段下，不再叠加全局提示。
    if (error && typeof error === "object" && "errorFields" in error) return;
    if (isDuplicateNameError(error)) {
      showDuplicateNameError();
      return;
    }
    message.error(getErrorMessage(error));
  } finally {
    submitting.value = false;
  }
}

/** 提交期间锁定取消入口，避免保存完成后发生竞态跳转。 */
function handleCancel(): void {
  if (!submitting.value) emit("cancel");
}

onMounted(() => void loadEditor());
</script>

<template>
  <section class="role-editor">
    <div class="re-scroll">
      <a-spin :spinning="loading">
        <header class="re-header">
          <DmAppFormHeader :mode="isEdit ? 'update' : 'create'">
            <template #icon><SettingOutlined /></template>
            <template #title>{{ t(titleKey) }}</template>
            <template #subtitle>
              {{ t("roleManagement.editor.description") }}
            </template>
          </DmAppFormHeader>
        </header>

        <a-form
          ref="formRef"
          class="re-form"
          layout="vertical"
          :model="form"
          :rules="rules"
        >
          <a-form-item
            class="re-field"
            :label="t('roleManagement.editor.fields.name')"
            name="name"
          >
            <a-input
              v-model:value="form.name"
              :maxlength="100"
              :placeholder="t('roleManagement.editor.placeholders.name')"
              size="large"
              @input="handleNameInput"
            />
          </a-form-item>
          <a-form-item
            class="re-field"
            :label="t('roleManagement.editor.fields.remark')"
          >
            <a-textarea
              v-model:value="form.remark"
              :maxlength="500"
              :placeholder="t('roleManagement.editor.placeholders.remark')"
              :rows="3"
            />
          </a-form-item>

          <section class="re-permissions">
            <div class="re-tabs" role="tablist">
              <button
                class="re-tab re-tab--active font-md"
                role="tab"
                type="button"
              >
                {{ t("roleManagement.editor.permissions.function") }}
              </button>
              <button class="re-tab font-md" disabled role="tab" type="button">
                {{ t("roleManagement.editor.permissions.data") }}
              </button>
            </div>
            <p class="re-permission-hint font-base">
              {{ t("roleManagement.editor.permissions.hint") }}
            </p>
            <a-checkbox-group
              class="re-groups"
              :value="form.menuIds"
              @change="handlePermissionChange"
            >
              <div
                v-for="group in permissionGroups"
                :key="group.id"
                class="re-group"
              >
                <a-checkbox class="re-group-parent font-base" :value="group.id">
                  {{ group.menuName }}
                </a-checkbox>
                <div v-if="group.children.length" class="re-group-children">
                  <a-checkbox
                    v-for="permission in group.children"
                    :key="permission.id"
                    class="re-permission-item font-base"
                    :value="permission.id"
                  >
                    {{ permission.menuName }}
                  </a-checkbox>
                </div>
              </div>
            </a-checkbox-group>
            <a-empty
              v-if="permissionsReady && permissionGroups.length === 0"
              :description="t('roleManagement.editor.permissions.empty')"
              :image="false"
            />
          </section>
        </a-form>
      </a-spin>
    </div>

    <footer class="re-footer">
      <a-button :disabled="submitting" size="large" @click="handleCancel">
        {{ t("roleManagement.editor.actions.cancel") }}
      </a-button>
      <a-button
        :disabled="!permissionsReady"
        :loading="submitting"
        size="large"
        type="primary"
        @click="handleSubmit"
      >
        {{ t(submitKey) }}
      </a-button>
    </footer>
  </section>
</template>

<style scoped lang="less">
.role-editor {
  display: flex;
  width: 100%;
  height: 100%;
  min-height: 0;
  flex-direction: column;
  overflow: hidden;
  border-radius: 8px;
  background: var(--dm-bg-container);
}

.re-scroll {
  min-height: 0;
  flex: 1;
  overflow-y: auto;
  padding: 20px;
}

.re-scroll :deep(.ant-spin-nested-loading),
.re-scroll :deep(.ant-spin-container) {
  min-height: 100%;
}

.re-header {
  padding-bottom: 8px;
}

.re-header :deep(.afh-icon) {
  width: 48px;
  height: 48px;
}

.re-form {
  width: min(1236px, 100%);
  padding-top: 12px;
}

.re-form :deep(.ant-form-item-label > label) {
  font-weight: 500;
}

.re-field {
  width: min(536px, 100%);
  margin-bottom: 20px;
}

.re-tabs {
  display: flex;
  gap: 48px;
  border-bottom: 1px solid var(--dm-border-secondary);
}

.re-tab {
  position: relative;
  padding: 0 0 12px;
  border: 0;
  background: transparent;
  color: var(--dm-text-4);
}

.re-tab:disabled {
  cursor: not-allowed;
}

.re-tab--active {
  color: var(--dm-primary);
  font-weight: 600;
}

.re-tab--active::after {
  position: absolute;
  right: 0;
  bottom: -1px;
  left: 0;
  height: 3px;
  background: var(--dm-primary);
  content: "";
}

.re-permission-hint {
  margin: 16px 0 12px;
  color: var(--dm-text-3);
}

.re-groups {
  display: block;
  width: min(900px, 100%);
}

.re-group {
  margin-bottom: 12px;
}

.re-group-children {
  display: grid;
  margin-top: 8px;
  padding-left: 48px;
  gap: 8px 16px;
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.re-group-parent,
.re-permission-item {
  min-width: 0;
}

.re-group-parent :deep(.ant-checkbox + span),
.re-permission-item :deep(.ant-checkbox + span) {
  overflow-wrap: anywhere;
}

.re-footer {
  display: flex;
  flex: 0 0 auto;
  gap: 12px;
  padding: 20px;
  border-top: 1px solid var(--dm-border-2);
  background: var(--dm-bg-container);
}

.re-footer :deep(.ant-btn) {
  min-width: 128px;
}

@media (width <= 768px) {
  .re-group-children {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (width <= 520px) {
  .re-group-children {
    padding-left: 32px;
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
