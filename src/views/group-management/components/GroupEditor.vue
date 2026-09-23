<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";
import { ApartmentOutlined } from "@ant-design/icons-vue";
import { message, type FormInstance } from "ant-design-vue";
import type { RuleObject } from "ant-design-vue/es/form/interface";
import { useI18n } from "vue-i18n";

import {
  createWorkGroupApi,
  getWorkGroupDetailApi,
  updateWorkGroupApi,
  type WorkGroupDto,
} from "@/api/member-management";
import { useMemberStore } from "@/stores/member";
import GroupMemberSelector from "@/views/group-management/components/GroupMemberSelector.vue";

export type GroupEditorMode = "create" | "edit";

const MAX_MEMBER_COUNT = 50;
const DEFAULT_GROUP_TYPE = "ANNOTATION" as const;

const props = defineProps<{
  groupId?: number;
  mode: GroupEditorMode;
}>();
const emit = defineEmits<{ cancel: []; saved: [] }>();
const { t } = useI18n();
const store = useMemberStore();
const formRef = ref<FormInstance>();
const loading = ref(false);
const submitting = ref(false);
const currentGroup = ref<WorkGroupDto | null>(null);
const form = reactive({ name: "", memberIds: [] as number[] });
const isEdit = computed(() => props.mode === "edit");
const titleKey = computed(() =>
  isEdit.value
    ? "groupManagement.editor.editTitle"
    : "groupManagement.editor.createTitle",
);
const submitKey = computed(() =>
  isEdit.value
    ? "groupManagement.editor.actions.save"
    : "groupManagement.editor.actions.create",
);
const rules: Record<string, RuleObject[]> = {
  name: [
    {
      required: true,
      whitespace: true,
      message: t("groupManagement.editor.validation.requiredName"),
      trigger: "blur",
    },
  ],
};

/** 编辑时保留本组成员，其他分组成员不能被重新选择。 */
const candidateMembers = computed(() =>
  store.members.filter(
    (member) =>
      member.workGroupId === null || member.workGroupId === props.groupId,
  ),
);

/** 初次进入时加载共享成员数据，并按路由模式初始化表单。 */
async function loadEditor(): Promise<void> {
  loading.value = true;
  try {
    await store.initialize();
    if (!isEdit.value) return;

    const group = store.groups.find((item) => item.id === props.groupId);
    // 直接访问失效编辑地址时返回列表，避免展示无法提交的空白表单。
    if (!group) {
      message.error(t("groupManagement.editor.feedback.notFound"));
      emit("cancel");
      return;
    }
    const detail = await getWorkGroupDetailApi(props.groupId);
    currentGroup.value = { ...group, ...detail };
    form.name = detail.groupName;
    form.memberIds = detail.members
      .map((member) => member.id)
      .slice(0, MAX_MEMBER_COUNT);
  } catch (error: unknown) {
    message.error(getErrorMessage(error));
  } finally {
    loading.value = false;
  }
}

/** 将未知接口异常转换为分组编辑页可理解的错误提示。 */
function getErrorMessage(error: unknown): string {
  return error instanceof Error && error.message
    ? error.message
    : t("groupManagement.editor.feedback.error");
}

/** 名称发生变化后清除服务端重名错误，保留必填规则继续生效。 */
function handleNameInput(): void {
  formRef.value?.setFields([{ name: "name", errors: [] }]);
}

/** 在字段下展示统一的分组重名提示。 */
function showDuplicateNameError(): void {
  formRef.value?.setFields([
    {
      name: "name",
      errors: [t("groupManagement.editor.validation.duplicateName")],
    },
  ]);
}

/** 判断接口消息是否表示分组名称冲突，兼容中英文服务端提示。 */
function isDuplicateNameError(error: unknown): boolean {
  const errorMessage = getErrorMessage(error).toLowerCase();
  return /重复|重名|已存在|duplicate|already exists/.test(errorMessage);
}

/** 校验并按新增或编辑模式保存完整成员集合。 */
async function handleSubmit(): Promise<void> {
  if (submitting.value) return;
  try {
    await formRef.value?.validate();
    const normalizedName = form.name.trim().toLowerCase();
    const duplicated = store.groups.some(
      (group) =>
        group.id !== props.groupId &&
        group.groupName.trim().toLowerCase() === normalizedName,
    );
    // 客户端已有同名数据时直接展示字段错误，服务端仍负责最终唯一性校验。
    if (duplicated) {
      showDuplicateNameError();
      return;
    }

    submitting.value = true;
    const groupType = currentGroup.value?.groupType ?? DEFAULT_GROUP_TYPE;
    const description = currentGroup.value?.description;
    if (isEdit.value && props.groupId !== undefined) {
      await updateWorkGroupApi(props.groupId, {
        description,
        groupName: form.name.trim(),
        groupType,
        memberIds: [...form.memberIds],
      });
    } else {
      const saved = await createWorkGroupApi({
        groupName: form.name.trim(),
        groupType,
      });
      // 创建接口不接收成员集合，创建成功后使用编辑接口完成成员归属。
      if (form.memberIds.length > 0) {
        await updateWorkGroupApi(saved.id, {
          groupName: form.name.trim(),
          groupType,
          memberIds: [...form.memberIds],
        });
      }
    }
    await store.refresh();
    message.success(t("groupManagement.editor.feedback.saved"));
    emit("saved");
  } catch (error: unknown) {
    // Ant Design 表单校验失败已在字段下展示，不再重复弹出全局提示。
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

/** 提交期间锁定取消入口，避免接口返回后跳转到错误页面。 */
function handleCancel(): void {
  if (!submitting.value) emit("cancel");
}

onMounted(() => void loadEditor());
</script>

<template>
  <section class="group-editor">
    <div class="ge-scroll">
      <a-spin :spinning="loading">
        <header class="ge-header">
          <DmAppFormHeader :mode="isEdit ? 'update' : 'create'">
            <template #icon><ApartmentOutlined /></template>
            <template #title>{{ t(titleKey) }}</template>
            <template #subtitle>
              {{ t("groupManagement.editor.description") }}
            </template>
          </DmAppFormHeader>
        </header>

        <a-form
          ref="formRef"
          class="ge-form"
          layout="vertical"
          :model="form"
          :rules="rules"
        >
          <a-form-item
            class="ge-name-item"
            :label="t('groupManagement.editor.fields.name')"
            name="name"
          >
            <a-input
              v-model:value="form.name"
              :maxlength="100"
              :placeholder="t('groupManagement.editor.placeholders.name')"
              size="large"
              @input="handleNameInput"
            />
          </a-form-item>

          <GroupMemberSelector
            v-model="form.memberIds"
            :members="candidateMembers"
          />
        </a-form>
      </a-spin>
    </div>

    <footer class="ge-footer">
      <a-button :disabled="submitting" size="large" @click="handleCancel">
        {{ t("groupManagement.editor.actions.cancel") }}
      </a-button>
      <a-button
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
.group-editor {
  display: flex;
  width: 100%;
  height: 100%;
  min-height: 0;
  flex-direction: column;
  overflow: hidden;
  border-radius: 8px;
  background: var(--dm-bg-container);
}

.ge-scroll {
  min-height: 0;
  flex: 1;
  overflow-y: auto;
  padding: 20px;
}

.ge-scroll :deep(.ant-spin-nested-loading),
.ge-scroll :deep(.ant-spin-container) {
  min-height: 100%;
}

.ge-header {
  padding-bottom: 8px;
}

.ge-header :deep(.afh-icon) {
  width: 48px;
  height: 48px;
}

.ge-form {
  width: min(1236px, 100%);
  padding-top: 12px;
}

.ge-form :deep(.ant-form-item-label > label) {
  font-weight: 500;
}

.ge-name-item {
  margin-bottom: 24px;
}

.ge-footer {
  display: flex;
  flex: 0 0 auto;
  gap: 12px;
  padding: 20px;
  border-top: 1px solid var(--dm-border-secondary);
  background: var(--dm-bg-container);
}

.ge-footer :deep(.ant-btn) {
  min-width: 128px;
}
</style>
