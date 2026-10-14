<script setup lang="ts">
import { onBeforeUnmount, reactive, ref, shallowRef, watch } from "vue";
import { PlusOutlined } from "@ant-design/icons-vue";
import { message, type FormInstance } from "ant-design-vue";
import type { RuleObject } from "ant-design-vue/es/form/interface";
import { useI18n } from "vue-i18n";

import {
  createLabelTemplateApi,
  getLabelTemplateTypesApi,
  type LabelTemplateRecord,
  type LabelTemplateTypeGroup,
} from "@/api/label-template";
import { useUserStore } from "@/stores/user";

import TemplateTypeSelect from "./TemplateTypeSelect.vue";

defineOptions({ name: "CreateTemplateModal" });

const props = defineProps<{ open: boolean }>();
const emit = defineEmits<{
  "update:open": [open: boolean];
  saved: [record: LabelTemplateRecord];
}>();

const { t } = useI18n();
const userStore = useUserStore();
const formRef = ref<FormInstance>();
// 新增草稿独立于类型配置，取消后整份清空，不污染列表记录。
const formModel = reactive({ name: "", typeId: "", description: "" });
// 接口返回配置以整批替换维护，不为类型描述建立深层响应式代理。
const typeGroups = shallowRef<LabelTemplateTypeGroup[]>([]);
const typesLoading = ref(false);
const typesError = ref("");
const submitting = ref(false);
// 请求编号隔离重试和重开弹窗的响应，避免旧分类覆盖本次候选。
let typesRequestId = 0;

const rules: Record<keyof typeof formModel, RuleObject[]> = {
  name: [
    {
      required: true,
      whitespace: true,
      trigger: "blur",
      message: t("labelTemplate.create.validation.name"),
    },
    { max: 50, message: t("labelTemplate.editor.errors.nameTooLong") },
  ],
  typeId: [
    {
      required: true,
      trigger: "change",
      message: t("labelTemplate.create.validation.type"),
    },
  ],
  description: [
    { max: 200, message: t("labelTemplate.errors.descriptionTooLong") },
  ],
};

/** 取消或重开时丢弃草稿与校验提示。 */
function resetForm(): void {
  formModel.name = "";
  formModel.typeId = "";
  formModel.description = "";
  formRef.value?.clearValidate();
}

/** 加载类型配置；接口未就绪时保留重试入口，不提供伪造选项。 */
async function loadTypes(): Promise<void> {
  const requestId = ++typesRequestId;
  typesLoading.value = true;
  typesError.value = "";
  try {
    const groups = await getLabelTemplateTypesApi();
    // 关闭、重新打开或重试后，上一请求不再有权更新界面。
    if (requestId === typesRequestId) typeGroups.value = groups;
  } catch (error: unknown) {
    if (requestId !== typesRequestId) return;
    typeGroups.value = [];
    typesError.value =
      error instanceof Error && error.message
        ? error.message
        : t("labelTemplate.feedback.typeLoadFailed");
  } finally {
    if (requestId === typesRequestId) typesLoading.value = false;
  }
}

/** 关闭弹窗；提交期间禁止关闭，避免异步保存结果与草稿状态错位。 */
function handleCancel(): void {
  if (submitting.value) return;
  emit("update:open", false);
  resetForm();
}

/** 校验新增模板并提交当前登录用户作为创建人。 */
async function handleSubmit(): Promise<void> {
  // 类型尚未确定时不能提交；在异步校验前加锁以防同一帧重复点击。
  if (submitting.value || typesLoading.value || typesError.value) return;
  submitting.value = true;
  try {
    await formRef.value?.validate();
    // 空类型集合不提供创建能力，具体类型合法性仍交给 API 最终校验。
    if (!formModel.typeId || !typeGroups.value.length) return;
    // 创建人只来自真实用户资料；缺失时让 API 报错，不补虚构姓名。
    const creatorName = userStore.user?.userName ?? "";
    const saved = await createLabelTemplateApi(
      {
        name: formModel.name.trim(),
        typeId: formModel.typeId,
        description: formModel.description,
      },
      creatorName,
    );
    message.success(t("labelTemplate.create.feedback.success"));
    emit("saved", saved);
    emit("update:open", false);
    resetForm();
  } catch (error: unknown) {
    // 字段校验错误已由表单展示，接口错误保留草稿并提示用户重试。
    if (!(error && typeof error === "object" && "errorFields" in error)) {
      message.error(
        error instanceof Error && error.message
          ? error.message
          : t("labelTemplate.create.feedback.error"),
      );
    }
  } finally {
    submitting.value = false;
  }
}

// 每次打开刷新类型；关闭使旧请求失效，Vue 在组件卸载时自动移除监听。
watch(
  () => props.open,
  (open) => {
    if (open) {
      resetForm();
      typeGroups.value = [];
      void loadTypes();
    } else if (!submitting.value) {
      typesRequestId += 1;
      typesLoading.value = false;
      resetForm();
    }
  },
  { immediate: true },
);
// 卸载后不再接受类型请求的异步响应。
onBeforeUnmount(() => {
  typesRequestId += 1;
});
</script>

<template>
  <a-modal
    :cancel-text="t('labelTemplate.actions.cancel')"
    :confirm-loading="submitting"
    :cancel-button-props="{ disabled: submitting }"
    :closable="!submitting"
    :keyboard="!submitting"
    :mask-closable="!submitting"
    :ok-text="t('labelTemplate.create.confirm')"
    :open="open"
    :width="720"
    wrap-class-name="form-modal create-template-modal"
    centered
    @cancel="handleCancel"
    @ok="handleSubmit"
  >
    <template #title>
      <DmAppFormHeader mode="create">
        <template #icon><PlusOutlined /></template>
        <template #title>{{ t("labelTemplate.create.title") }}</template>
      </DmAppFormHeader>
    </template>

    <a-alert
      v-if="typesError"
      :message="typesError"
      class="ctm-alert"
      type="error"
    >
      <template #action>
        <a-button size="small" @click="loadTypes">
          {{ t("labelTemplate.actions.retry") }}
        </a-button>
      </template>
    </a-alert>

    <a-spin :spinning="typesLoading">
      <a-form
        ref="formRef"
        :label-col="{ span: 24 }"
        :model="formModel"
        :rules="rules"
        :wrapper-col="{ span: 24 }"
        layout="vertical"
        size="middle"
      >
        <a-form-item :label="t('labelTemplate.create.fields.name')" name="name">
          <a-input
            v-model:value="formModel.name"
            :maxlength="50"
            :disabled="submitting"
            :placeholder="t('labelTemplate.create.placeholders.name')"
          />
        </a-form-item>
        <a-form-item
          :label="t('labelTemplate.create.fields.type')"
          name="typeId"
        >
          <TemplateTypeSelect
            v-model:value="formModel.typeId"
            :disabled="typesLoading || Boolean(typesError) || submitting"
            :groups="typeGroups"
          />
        </a-form-item>
        <a-form-item
          :label="t('labelTemplate.create.fields.description')"
          name="description"
        >
          <a-textarea
            v-model:value="formModel.description"
            :auto-size="{ minRows: 1, maxRows: 3 }"
            :disabled="submitting"
            :maxlength="200"
            :placeholder="t('labelTemplate.create.placeholders.description')"
            show-count
          />
        </a-form-item>
      </a-form>
    </a-spin>
  </a-modal>
</template>

<style scoped lang="less">
.ctm-alert {
  margin-bottom: 16px;
}
</style>
