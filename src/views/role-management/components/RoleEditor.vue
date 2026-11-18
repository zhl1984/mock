<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";
import { CaretDownOutlined } from "@ant-design/icons-vue";
import { message, type FormInstance } from "ant-design-vue";
import type { CheckboxChangeEvent } from "ant-design-vue/es/checkbox/interface";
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
const nameError = ref("");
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

/** 按用户实际切换的节点同步当前菜单组，保留其他菜单已有选择。 */
function handlePermissionChange(
  permissionId: number,
  event: CheckboxChangeEvent,
): void {
  form.menuIds = normalizePermissionSelection(
    permissionGroups.value,
    form.menuIds,
    permissionId,
    event.target.checked,
  );
}

// 折叠的一级菜单 id 集合：仅控制子菜单显隐，不影响勾选与提交值；默认全部展开。
const collapsedGroupIds = ref<number[]>([]);

/** 切换一级菜单子菜单的折叠态（点击行首三角图标触发）。 */
function handleToggleGroup(groupId: number): void {
  collapsedGroupIds.value = collapsedGroupIds.value.includes(groupId)
    ? collapsedGroupIds.value.filter((id) => id !== groupId)
    : [...collapsedGroupIds.value, groupId];
}

/** 权限分组展示模型：附加折叠状态、图标修饰类与切换回调，模板仅保留简单绑定。 */
const permissionGroupViews = computed(() =>
  permissionGroups.value.map((group) => {
    const collapsed = collapsedGroupIds.value.includes(group.id);
    return {
      id: group.id,
      menuName: group.menuName,
      children: group.children,
      collapsed,
      caretClass: collapsed ? "re-group-caret--collapsed" : "",
      toggle: () => handleToggleGroup(group.id),
    };
  }),
);

/** 名称变化后清除服务端或本地重名错误。 */
function handleNameInput(): void {
  nameError.value = "";
}

/** 在角色名称字段下展示唯一性错误。 */
function showDuplicateNameError(): void {
  nameError.value = t("roleManagement.editor.validation.duplicateName");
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
  <section class="role-editor secondary-form-page">
    <div class="re-scroll secondary-form-body">
      <a-spin :spinning="loading">
        <a-form
          ref="formRef"
          class="re-form"
          layout="vertical"
          :model="form"
          :rules="rules"
          size="middle"
        >
          <a-form-item
            class="re-field"
            :help="nameError || undefined"
            :label="t('roleManagement.editor.fields.name')"
            name="name"
            :validate-status="nameError ? 'error' : undefined"
          >
            <a-input
              v-model:value="form.name"
              :maxlength="100"
              :placeholder="t('roleManagement.editor.placeholders.name')"
              size="middle"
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
              :rows="1"
              size="middle"
            />
          </a-form-item>

          <section class="re-permissions">
            <div class="re-tabs" role="tablist">
              <button
                class="re-tab re-tab--active font-base"
                role="tab"
                type="button"
              >
                {{ t("roleManagement.editor.permissions.function") }}
              </button>
              <button
                class="re-tab font-base"
                disabled
                role="tab"
                type="button"
              >
                {{ t("roleManagement.editor.permissions.data") }}
              </button>
            </div>
            <a-checkbox-group class="re-groups" :value="form.menuIds">
              <div
                v-for="group in permissionGroupViews"
                :key="group.id"
                class="re-group"
              >
                <div class="re-group-header">
                  <!-- 行首三角折叠开关：展开向下、折叠向右，仅控制子菜单显隐。 -->
                  <button
                    v-if="group.children.length"
                    class="re-group-toggle"
                    type="button"
                    :aria-expanded="!group.collapsed"
                    :aria-label="group.menuName"
                    @click="group.toggle"
                  >
                    <CaretDownOutlined
                      class="re-group-caret"
                      :class="group.caretClass"
                    />
                  </button>
                  <a-checkbox
                    class="re-group-parent font-base"
                    :value="group.id"
                    @change="handlePermissionChange(group.id, $event)"
                  >
                    {{ group.menuName }}
                  </a-checkbox>
                </div>
                <div
                  v-if="group.children.length && !group.collapsed"
                  class="re-group-children"
                >
                  <a-checkbox
                    v-for="permission in group.children"
                    :key="permission.id"
                    class="re-permission-item font-base"
                    :value="permission.id"
                    @change="handlePermissionChange(permission.id, $event)"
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

    <footer class="re-footer secondary-form-footer">
      <a-button
        size="large"
        :disabled="!permissionsReady"
        :loading="submitting"
        type="primary"
        @click="handleSubmit"
      >
        {{ t(submitKey) }}
      </a-button>
      <a-button size="large" :disabled="submitting" @click="handleCancel">
        {{ t("roleManagement.editor.actions.cancel") }}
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
}

.re-scroll :deep(.ant-spin-nested-loading),
.re-scroll :deep(.ant-spin-container) {
  min-height: 100%;
}

.re-form {
  width: 100%;
  max-width: 400px;
}

.re-form > .re-field {
  width: 400px;
  max-width: 100%;
}

.re-form :deep(.ant-form-item-label > label) {
  color: #1f1f1f;
  font-weight: 600;
}

.re-field {
  width: 100%;
  margin-bottom: 20px;
}

.re-tabs {
  display: flex;
  height: 48px;
  border-bottom: 1px solid var(--dm-border-2);
}

.re-tab {
  position: relative;
  flex: 1;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--dm-text-4);
}

.re-tab:disabled {
  cursor: not-allowed;
}

.re-tab--active {
  color: var(--dm-primary);
  font-weight: 400;
}

.re-tab--active::after {
  position: absolute;
  right: 0;
  bottom: -1px;
  left: 0;
  height: 2px;
  background: var(--dm-primary);
  content: "";
}

.re-groups {
  display: block;
  width: 100%;
  margin-top: 16px;
}

.re-group {
  margin-bottom: 0;
}

/* 分组行：行首三角折叠开关与分组勾选框同行排列。 */
.re-group-header {
  display: flex;
  min-height: 36px;
  align-items: center;
  gap: 8px;
}

/* 三角折叠开关：透明无边框按钮，承载点击与无障碍状态。 */
.re-group-toggle {
  display: inline-flex;
  width: 16px;
  flex: 0 0 16px;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--dm-text);
  cursor: pointer;
}

/* 三角图标：折叠时逆时针旋转 90° 指向右侧，过渡保持平滑。 */
.re-group-caret {
  color: var(--dm-text-3);
  font-size: 12px;
  transition: transform 0.18s ease;
}

.re-group-caret--collapsed {
  transform: rotate(-90deg);
}

.re-group-children {
  display: grid;
  padding-left: 36px;
  gap: 0 12px;
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.re-group-parent,
.re-permission-item {
  min-width: 0;
  min-height: 36px;
  align-items: center;
}

.re-group-parent :deep(.ant-checkbox + span),
.re-permission-item :deep(.ant-checkbox + span) {
  overflow-wrap: anywhere;
}

.re-footer {
  display: flex;
  flex: 0 0 auto;
  gap: 12px;
  border-top: 1px solid var(--dm-border-2);
  background: var(--dm-bg-container);
}

/* 页面留白与描述高度按本模块设计稿覆盖公共表单默认值。 */
.role-editor .re-scroll,
.role-editor .re-footer {
  padding: 20px;
}

.re-form :deep(.ant-form-item-label) {
  padding-bottom: 5px;
}

.role-editor :deep(textarea.ant-input.ant-input) {
  height: 32px;
  min-height: 32px;
}

.re-group-parent {
  font-weight: 600;
}

@media (width <= 520px) {
  .re-form {
    width: 100%;
  }

  .re-group-children {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (width <= 380px) {
  .re-group-children {
    padding-left: 32px;
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
