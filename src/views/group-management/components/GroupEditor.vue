<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";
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
const nameError = ref("");
const currentGroup = ref<WorkGroupDto | null>(null);
const form = reactive({ name: "", memberIds: [] as number[] });
const isEdit = computed(() => props.mode === "edit");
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
  nameError.value = "";
}

/** 在字段下展示统一的分组重名提示。 */
function showDuplicateNameError(): void {
  nameError.value = t("groupManagement.editor.validation.duplicateName");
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
  <section class="group-editor secondary-form-page">
    <div class="ge-scroll secondary-form-body">
      <a-spin :spinning="loading">
        <a-form
          ref="formRef"
          class="ge-form"
          layout="vertical"
          :model="form"
          :rules="rules"
          size="middle"
        >
          <a-form-item
            class="ge-name-item"
            :help="nameError || undefined"
            :label="t('groupManagement.editor.fields.name')"
            name="name"
            :validate-status="nameError ? 'error' : undefined"
          >
            <a-input
              v-model:value="form.name"
              :maxlength="100"
              :placeholder="t('groupManagement.editor.placeholders.name')"
              size="middle"
              @input="handleNameInput"
            />
          </a-form-item>

          <h2 class="ge-members-title font-base font-bold m-0">
            {{ t("groupManagement.editor.fields.members") }}
          </h2>
          <GroupMemberSelector
            v-model="form.memberIds"
            :members="candidateMembers"
          />
        </a-form>
      </a-spin>
    </div>

    <footer class="ge-footer secondary-form-footer">
      <a-button
        size="large"
        :loading="submitting"
        type="primary"
        @click="handleSubmit"
      >
        {{ t(submitKey) }}
      </a-button>
      <a-button size="large" :disabled="submitting" @click="handleCancel">
        {{ t("groupManagement.editor.actions.cancel") }}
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
}

.ge-scroll :deep(.ant-spin-nested-loading),
.ge-scroll :deep(.ant-spin-container) {
  min-height: 100%;
}

.ge-form {
  width: 100%;
  max-width: 816px;
}

.ge-form :deep(.ant-form-item) {
  width: 400px;
  max-width: 100%;
}

.ge-form :deep(.ant-form-item-label > label) {
  color: #1f1f1f;
  font-weight: 600;
}

.ge-name-item {
  margin-bottom: 20px;
}

/* 名称字段与成员选择区均采用 5px 的标签到控件间距。 */
.ge-form :deep(.ant-form-item-label) {
  padding-bottom: 5px;
}

.ge-members-title {
  margin-bottom: 5px;
}

.ge-footer {
  display: flex;
  flex: 0 0 auto;
  gap: 12px;
  border-top: 1px solid var(--dm-border-2);
  background: var(--dm-bg-container);
}

/* 覆盖公共二级表单横向留白，保证正文与页脚四周均为 20px。 */
.group-editor .ge-scroll,
.group-editor .ge-footer {
  padding: 20px;
}

@media (width <= 900px) {
  .ge-form {
    width: 100%;
  }
}
</style>
