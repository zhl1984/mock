<script setup lang="ts">
import { computed, nextTick, inject, onMounted, reactive, ref } from "vue";
import { onBeforeRouteLeave, useRouter } from "vue-router";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
import { message, type FormInstance } from "ant-design-vue";
import type {
  RuleObject,
  ValidateErrorEntity,
} from "ant-design-vue/es/form/interface";
import { useI18n } from "vue-i18n";

import { createLabelTemplateApi } from "@/api/label-template";

import ProjectTypeSelector from "@/components/ProjectTypeSelector/index.vue";
import { useProjectTypeStore } from "@/stores/project-type";

defineOptions({ name: "LabelTemplateCreatePage" });
const emit = defineEmits<{ created: [] }>();
const router = useRouter();
const setLayoutPath = inject(MAIN_LAYOUT_BREADCRUMB);

const { t } = useI18n();
const projectTypeStore = useProjectTypeStore();
const formRef = ref<FormInstance>();
// 新增草稿独立于类型配置，离开后随页面销毁，不污染列表记录。
const formModel = reactive({ name: "", typeId: "", description: "" });
// 只观察公共组件的缓存状态，候选加载和并发合并由公共组件负责。
const typesLoading = computed(() => projectTypeStore.status === "loading");
const typesLoadFailed = computed(
  () => projectTypeStore.status === "uninitialized",
);
const typesEmpty = computed(
  () =>
    projectTypeStore.status === "initialized" &&
    !projectTypeStore.data.some((category) => category.options.length),
);
// 公共组件约定重新挂载可重试；不用额外类型请求替代其数据机制。
const selectorKey = ref(0);
const submitting = ref(false);
// 创建成功后只允许离开页面，不再重复创建同一份草稿。
const created = ref(false);
/** 未选择时传 undefined，避免空字符串被转换成 0 回显。 */
const selectedTypeId = computed(() =>
  formModel.typeId ? Number(formModel.typeId) : undefined,
);
/** 锁定当前选择，保证保存期间界面状态和已发送数据一致。 */
const typeSelectionLocked = computed(
  () => typesLoading.value || submitting.value,
);

/** 接收公共组件选中值，并立即同步表单必填校验反馈；本页为单选模式，非数字值直接忽略。 */
async function handleTypeSelect(id: number | number[]): Promise<void> {
  // 公共组件支持多选集合，此处收敛为单选 id 后再同步表单。
  if (typeof id !== "number") return;
  if (typeSelectionLocked.value) return;
  if (
    !projectTypeStore.data.some((category) =>
      category.options.some((option) => option.id === id),
    )
  )
    return;
  formModel.typeId = String(id);
  await nextTick();
  // 合法选项已满足类型字段唯一的必填规则，清除先前提交留下的提示。
  formRef.value?.clearValidate("typeId");
}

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

/** 重新挂载公共组件，复用它内置的加载及失败提示。 */
function handleRetryTypes(): void {
  selectorKey.value += 1;
}

/** 失焦校验直接提示；提交期间由提交处理统一提示首错，避免重复弹出。 */
function handleValidate(
  _name: string | number | string[] | number[],
  valid: boolean,
  errors: string[],
): void {
  if (!submitting.value && !valid && errors[0]) message.error(errors[0]);
}

/** 取消返回列表；提交期间禁止离开，避免保存结果与页面状态错位。 */
function handleCancel(): void {
  if (submitting.value) return;
  void router.push({ name: "label-template" });
}

/** 校验并创建模板，POST 成功后直接返回列表，创建人由后端会话确定。 */
async function handleSubmit(): Promise<void> {
  // 类型尚未确定时不能提交；在异步校验前加锁以防同一帧重复点击。
  if (
    created.value ||
    submitting.value ||
    projectTypeStore.status !== "initialized"
  )
    return;
  submitting.value = true;
  try {
    await formRef.value?.validate();
    // 空类型集合不提供创建能力，具体类型合法性仍交给 API 最终校验。
    if (!formModel.typeId || typesEmpty.value) return;
    await createLabelTemplateApi({
      name: formModel.name.trim(),
      typeId: formModel.typeId,
      description: formModel.description,
    });
    message.success(t("labelTemplate.create.feedback.success"));
    created.value = true;
    emit("created");
    await router.push({ name: "label-template" });
  } catch (error: unknown) {
    // 校验只弹出首条错误，字段保留错误状态但不追加占位文字。
    if (error && typeof error === "object" && "errorFields" in error) {
      const validation = error as ValidateErrorEntity<typeof formModel>;
      message.error(
        validation.errorFields[0]?.errors[0] ||
          t("labelTemplate.create.feedback.error"),
      );
    } else {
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

// 首次进入设置完整面包屑；公共组件自行加载候选，新实例自然重置草稿。
onMounted(() => {
  setLayoutPath?.(() => [
    { path: "/label-template", title: t("labelTemplate.title") },
    { path: "/label-template/create", title: t("labelTemplate.create.title") },
  ]);
});
// 覆盖面包屑、菜单及浏览器返回；路由组件卸载时由 Vue Router 自动移除守卫。
onBeforeRouteLeave(() => !submitting.value || created.value);
</script>

<template>
  <div class="label-template-create-page secondary-form-page flex-column">
    <div class="ltc-scroll secondary-form-body flex-1 pd-24">
      <a-form
        ref="formRef"
        class="ltc-form"
        :label-col="{ span: 24 }"
        :model="formModel"
        :rules="rules"
        :wrapper-col="{ span: 24 }"
        layout="vertical"
        size="middle"
        @validate="handleValidate"
      >
        <a-form-item
          :label="t('labelTemplate.create.fields.name')"
          name="name"
          help=""
        >
          <a-input
            v-model:value="formModel.name"
            :maxlength="50"
            :disabled="submitting"
            :placeholder="t('labelTemplate.create.placeholders.name')"
          />
        </a-form-item>
        <a-form-item
          :label="t('labelTemplate.create.fields.type')"
          class="ltc-type-field"
          name="typeId"
          help=""
        >
          <a-empty
            v-if="typesEmpty"
            :description="t('labelTemplate.type.empty')"
          />
          <div
            v-else
            class="ltc-type-selector"
            :inert="typeSelectionLocked"
            :aria-disabled="typeSelectionLocked"
          >
            <ProjectTypeSelector
              :key="selectorKey"
              :model-value="selectedTypeId"
              @update:model-value="handleTypeSelect"
            />
          </div>
          <a-button
            v-if="typesLoadFailed"
            size="small"
            @click="handleRetryTypes"
          >
            {{ t("labelTemplate.actions.retry") }}
          </a-button>
        </a-form-item>
        <a-form-item
          :label="t('labelTemplate.create.fields.description')"
          name="description"
          help=""
        >
          <a-textarea
            v-model:value="formModel.description"
            :auto-size="{ minRows: 3, maxRows: 6 }"
            :disabled="submitting"
            :maxlength="200"
            :placeholder="t('labelTemplate.create.placeholders.description')"
            show-count
          />
        </a-form-item>
      </a-form>
    </div>
    <footer
      class="ltc-actions secondary-form-footer flex gap-12 pd-x-24 pd-y-16"
    >
      <a-button
        type="primary"
        size="large"
        :loading="submitting"
        :disabled="created"
        @click="handleSubmit"
      >
        {{ t("labelTemplate.create.confirm") }}
      </a-button>
      <a-button size="large" :disabled="submitting" @click="handleCancel">
        {{ t("labelTemplate.actions.cancel") }}
      </a-button>
    </footer>
  </div>
</template>

<style scoped lang="less">
/* 二级表单与新建项目使用同类白色面板，主体独立滚动、操作栏固定。 */
.label-template-create-page {
  height: 100%;
  min-height: 0;
  overflow: hidden;
  border-radius: 8px;
  background: var(--dm-bg-container);
}
.ltc-scroll {
  overflow: auto;
}
/* 仅文本字段限制宽度，类型区复用公共组件每行最多四张卡片的布局。 */
.ltc-form :deep(.ant-form-item:not(.ltc-type-field)) {
  width: 400px;
  max-width: 100%;
}
/* 本页按统一设计展示 816px 类型区，不修改公共组件的数据和布局契约。 */
.ltc-type-field {
  width: 816px;
  max-width: 100%;
}
.ltc-type-selector :deep(.ant-tabs-nav-list) {
  width: 100%;
}
/* 六个分类始终均分可用宽度，避免小数像素被 Tabs 误判成溢出。 */
.ltc-type-selector :deep(.ant-tabs-nav-operations) {
  display: none;
}
.ltc-type-selector :deep(.ant-tabs-tab) {
  flex: 1 0 0;
  width: auto;
  min-width: 0;
}
.ltc-type-selector :deep(.pts-options) {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  max-width: none;
  gap: 16px;
}
.ltc-type-selector :deep(.pts-card) {
  width: auto;
  height: auto;
  min-height: 0;
  border-radius: 8px;
}
/* 说明最多两行，完整文案仍由公共组件数据维护。 */
.ltc-type-selector :deep(.pts-card-desc) {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
}
@media (max-width: 900px) {
  .ltc-type-selector :deep(.pts-options) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
/* 浅色下 88% 黑叠加白底对应 #1f1f1f，深色沿用主题正文色。 */
.ltc-form :deep(.ant-form-item-label > label) {
  font-weight: 600;
  color: #1f1f1f;
}
.ltc-actions {
  flex-shrink: 0;
  border-top: 1px solid var(--dm-border);
}
</style>
