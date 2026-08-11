<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";

import { FolderOutlined } from "@ant-design/icons-vue";
import { message, type FormInstance } from "ant-design-vue";
import type { RuleObject } from "ant-design-vue/es/form/interface";
import { useI18n } from "vue-i18n";

import { createLabelTreeNodeApi, type LabelGroupTreeNode } from "@/api/label";
import { useLabelStore } from "@/stores/label";

import {
  buildCreateLabelGroupInput,
  buildGroupCascaderOptions,
  type CreateLabelGroupFormValues,
  resolveLabelGroupPath,
} from "./create-label-group";

defineOptions({ name: "CreateLabelGroupModal" });

const props = defineProps<{
  createGroupVisible: boolean;
  nodeId: string | number | null;
}>();

const emit = defineEmits<{
  created: [node: LabelGroupTreeNode];
  "update:createGroupVisible": [visible: boolean];
}>();

const { t } = useI18n();
const labelStore = useLabelStore();
const formRef = ref<FormInstance>();
const submitting = ref(false);
const formModel = reactive<CreateLabelGroupFormValues>({
  description: "",
  name: "",
  parentPath: [],
});
const groupOptions = computed(() =>
  buildGroupCascaderOptions(
    labelStore.tree,
    t("labelManagement.createGroup.noParent"),
  ),
);

const rules: Record<keyof CreateLabelGroupFormValues, RuleObject[]> = {
  description: [],
  name: [
    {
      message: t("labelManagement.createGroup.validation.name"),
      required: true,
      trigger: "blur",
      whitespace: true,
    },
  ],
  parentPath: [
    {
      message: t("labelManagement.createGroup.validation.parent"),
      required: true,
      trigger: "change",
      type: "array",
    },
  ],
};

/** 根据当前节点解析新增分组的默认父级，标签使用直接父分组。 */
function resolveDefaultParentPath(): Array<string | number> {
  return resolveLabelGroupPath(props.nodeId, labelStore.mapping);
}

/** 使用当前树选择初始化表单，保证每次打开都不会沿用上一次输入。 */
function resetForm(): void {
  formModel.description = "";
  formModel.name = "";
  formModel.parentPath = resolveDefaultParentPath();
  formRef.value?.clearValidate();
}

/** 关闭弹窗；提交期间禁止取消，避免请求完成后出现状态错位。 */
function handleCancel(): void {
  if (submitting.value) {
    return;
  }

  emit("update:createGroupVisible", false);
  resetForm();
}

/** 校验并创建分组，刷新共享 store 后通知树面板同步自身 UI 状态。 */
async function handleSubmit(): Promise<void> {
  if (submitting.value) {
    return;
  }

  try {
    await formRef.value?.validate();
    submitting.value = true;
    const created = await createLabelTreeNodeApi(
      buildCreateLabelGroupInput(formModel),
    );

    // 创建参数固定为 group，此分支保护未来 API 类型或实现发生偏移的边界。
    if (created.type !== "group") {
      throw new Error("Expected created label group");
    }

    await labelStore.refresh();
    message.success(t("labelManagement.createGroup.feedback.success"));
    emit("created", created);
    emit("update:createGroupVisible", false);
    resetForm();
  } catch (error: unknown) {
    // 表单错误由字段自身展示，仅 API 或返回类型异常需要全局反馈。
    if (!(error && typeof error === "object" && "errorFields" in error)) {
      message.error(t("labelManagement.createGroup.feedback.error"));
    }
  } finally {
    submitting.value = false;
  }
}

watch(
  [() => props.createGroupVisible, () => labelStore.mapping],
  ([visible]) => {
    // 弹窗可能早于 store 初始化完成，映射更新后需重新解析默认父级。
    if (visible) {
      resetForm();
    }
  },
  { immediate: true },
);
</script>

<template>
  <a-modal
    :cancel-text="t('labelManagement.createGroup.actions.cancel')"
    :confirm-loading="submitting"
    :mask-closable="!submitting"
    :ok-text="t('labelManagement.createGroup.actions.submit')"
    :open="createGroupVisible"
    :width="720"
    wrap-class-name="create-label-group-modal"
    @cancel="handleCancel"
    @ok="handleSubmit"
  >
    <template #title>
      <div class="clgm-heading">
        <span class="clgm-icon" aria-hidden="true">
          <FolderOutlined />
        </span>
        <span>
          <span class="clgm-title font-lg">
            {{ t("labelManagement.createGroup.title") }}
          </span>
          <span class="clgm-subtitle font-sm">
            {{ t("labelManagement.createGroup.description") }}
          </span>
        </span>
      </div>
    </template>

    <a-form
      ref="formRef"
      :label-col="{ span: 24 }"
      :model="formModel"
      :rules="rules"
      :wrapper-col="{ span: 24 }"
      layout="vertical"
    >
      <a-form-item
        :label="t('labelManagement.createGroup.fields.name')"
        name="name"
      >
        <a-input
          v-model:value="formModel.name"
          :maxlength="100"
          :placeholder="t('labelManagement.createGroup.placeholders.name')"
        />
      </a-form-item>

      <a-form-item
        :label="t('labelManagement.createGroup.fields.description')"
        name="description"
      >
        <a-textarea
          v-model:value="formModel.description"
          :auto-size="{ minRows: 4, maxRows: 6 }"
          :maxlength="500"
          :placeholder="
            t('labelManagement.createGroup.placeholders.description')
          "
        />
      </a-form-item>

      <a-form-item
        :label="t('labelManagement.createGroup.fields.parent')"
        name="parentPath"
      >
        <a-cascader
          v-model:value="formModel.parentPath"
          :allow-clear="false"
          change-on-select
          :options="groupOptions"
          :placeholder="t('labelManagement.createGroup.placeholders.parent')"
          show-search
        />
      </a-form-item>
    </a-form>
  </a-modal>
</template>

<style scoped lang="less">
.clgm-heading {
  display: flex;
  align-items: center;
  gap: 14px;
}

.clgm-icon {
  display: grid;
  width: 42px;
  height: 42px;
  place-items: center;
  flex-shrink: 0;
  border-radius: 10px;
  color: var(--dm-primary);
  background: var(--dm-primary-bg);
  font-size: 20px;
}

.clgm-title,
.clgm-subtitle {
  display: block;
}

.clgm-title {
  color: var(--dm-text);
  font-weight: 600;
}

.clgm-subtitle {
  margin-top: 4px;
  color: var(--dm-text-3);
  font-weight: 400;
}

:global(.create-label-group-modal .ant-modal-content) {
  overflow: hidden;
  border-radius: 16px;
}

:global(.create-label-group-modal .ant-modal-header) {
  margin: 0;
  padding-bottom: 20px;
  border-bottom: 1px solid var(--dm-border-2);
}

:global(.create-label-group-modal .ant-modal-body) {
  padding-top: 24px;
}
</style>
