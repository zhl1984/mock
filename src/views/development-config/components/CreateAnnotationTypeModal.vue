<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from "vue";
import { ApartmentOutlined } from "@ant-design/icons-vue";
import type { FormInstance } from "ant-design-vue";
import { useI18n } from "vue-i18n";

type DesignerValue = "ct" | "point-cloud";
type DataTypeValue = "DICOM" | "nuScenes" | "KITTI" | "Waymo TFRecord";

interface CreateAnnotationTypeDraft {
  name: string;
  designer?: DesignerValue;
  dataType?: DataTypeValue;
  description: string;
}

export interface CreateAnnotationTypeForm {
  name: string;
  designer: DesignerValue;
  dataType: DataTypeValue;
  description: string;
}

interface SelectOption<T extends string> {
  label: string;
  value: T;
}

const props = defineProps<{ open: boolean }>();
const emit = defineEmits<{
  (event: "update:open", value: boolean): void;
  (event: "submit", value: CreateAnnotationTypeForm): void;
}>();
const { t } = useI18n();
const formRef = ref<FormInstance>();
const form = reactive<CreateAnnotationTypeDraft>({
  name: "",
  designer: undefined,
  dataType: undefined,
  description: "",
});

// 设计器名称读取语言包，确保切换语言时选项同步更新。
const designerOptions = computed<SelectOption<DesignerValue>[]>(() => [
  {
    label: t("developmentConfig.designer.items.ct.title"),
    value: "ct",
  },
  {
    label: t("developmentConfig.designer.items.pointCloud.title"),
    value: "point-cloud",
  },
]);

// 数据类型严格跟随当前设计器，避免提交不支持的组合。
const dataTypeOptions = computed<SelectOption<DataTypeValue>[]>(() => {
  if (form.designer === "ct") {
    return [{ label: "DICOM", value: "DICOM" }];
  }
  if (form.designer === "point-cloud") {
    return [
      { label: "nuScenes", value: "nuScenes" },
      { label: "KITTI", value: "KITTI" },
      { label: "Waymo TFRecord", value: "Waymo TFRecord" },
    ];
  }
  return [];
});

// 每次打开恢复空白表单，避免上一次未保存的输入残留。
watch(
  () => props.open,
  (open) => {
    if (!open) return;
    Object.assign(form, {
      name: "",
      designer: undefined,
      dataType: undefined,
      description: "",
    });
    void nextTick(() => formRef.value?.clearValidate());
  },
);

/** 切换设计器时清空旧数据类型，防止保留不兼容的数据格式。 */
function handleDesignerChange(): void {
  form.dataType = undefined;
  formRef.value?.clearValidate("dataType");
}

/** 关闭弹窗且不提交当前草稿。 */
function handleCancel(): void {
  emit("update:open", false);
}

/** 校验必填字段并向页面提交完整的新建数据。 */
async function handleSubmit(): Promise<void> {
  await formRef.value?.validate();
  // 校验已保证两个选择值非空，此判断同时收窄提交事件的字段类型。
  if (!form.designer || !form.dataType) return;
  emit("submit", {
    name: form.name,
    designer: form.designer,
    dataType: form.dataType,
    description: form.description,
  });
  emit("update:open", false);
}
</script>

<template>
  <a-modal
    :open="props.open"
    :ok-text="t('developmentConfig.annotationType.createModal.save')"
    :cancel-text="t('developmentConfig.annotationType.createModal.cancel')"
    width="720px"
    centered
    destroy-on-close
    class="create-annotation-type-modal"
    @ok="handleSubmit"
    @cancel="handleCancel"
  >
    <template #title>
      <!-- 弹窗标题同时说明标注类型与设计器、数据类型的绑定关系。 -->
      <div class="create-modal-title">
        <span class="create-modal-title__icon" aria-hidden="true">
          <ApartmentOutlined />
        </span>
        <div>
          <strong>{{
            t("developmentConfig.annotationType.createModal.title")
          }}</strong>
          <span>{{
            t("developmentConfig.annotationType.createModal.description")
          }}</span>
        </div>
      </div>
    </template>

    <a-form
      ref="formRef"
      :model="form"
      class="create-annotation-type-form"
      layout="vertical"
    >
      <a-form-item
        :label="t('developmentConfig.annotationType.createModal.name')"
        :rules="[
          {
            required: true,
            message: t(
              'developmentConfig.annotationType.createModal.requiredName',
            ),
          },
        ]"
        name="name"
      >
        <a-input
          v-model:value="form.name"
          :placeholder="
            t('developmentConfig.annotationType.createModal.namePlaceholder')
          "
          size="large"
        />
      </a-form-item>

      <a-form-item
        :label="t('developmentConfig.annotationType.createModal.designer')"
        :rules="[
          {
            required: true,
            message: t(
              'developmentConfig.annotationType.createModal.requiredDesigner',
            ),
          },
        ]"
        name="designer"
      >
        <a-select
          v-model:value="form.designer"
          :options="designerOptions"
          :placeholder="
            t(
              'developmentConfig.annotationType.createModal.designerPlaceholder',
            )
          "
          size="large"
          @change="handleDesignerChange"
        />
      </a-form-item>

      <a-form-item
        :label="t('developmentConfig.annotationType.createModal.dataType')"
        :rules="[
          {
            required: true,
            message: t(
              'developmentConfig.annotationType.createModal.requiredDataType',
            ),
          },
        ]"
        name="dataType"
      >
        <a-select
          v-model:value="form.dataType"
          :disabled="!form.designer"
          :options="dataTypeOptions"
          :placeholder="
            form.designer
              ? t(
                  'developmentConfig.annotationType.createModal.dataTypePlaceholder',
                )
              : t(
                  'developmentConfig.annotationType.createModal.selectDesignerFirst',
                )
          "
          size="large"
        />
      </a-form-item>

      <a-form-item
        :label="
          t('developmentConfig.annotationType.createModal.descriptionLabel')
        "
        name="description"
      >
        <a-textarea
          v-model:value="form.description"
          :placeholder="
            t(
              'developmentConfig.annotationType.createModal.descriptionPlaceholder',
            )
          "
          :rows="4"
        />
      </a-form-item>
    </a-form>
  </a-modal>
</template>

<style scoped lang="less">
/* 唯一弹窗类限定全局覆盖，确保传送到 body 后样式仍然生效。 */
:global(.create-annotation-type-modal .ant-modal-content) {
  overflow: hidden;
  padding: 0;
  border-radius: 0.12rem;
}

:global(.create-annotation-type-modal .ant-modal-header) {
  margin: 0;
  padding: 28px 40px 22px;
  border-bottom: 1px solid var(--dm-border-2);
}

:global(.create-annotation-type-modal .ant-modal-body) {
  max-height: calc(100vh - 260px);
  overflow-y: auto;
  padding: 26px 40px 8px;
}

:global(.create-annotation-type-modal .ant-modal-footer) {
  margin: 0;
  padding: 16px 40px 26px;
  border-top: 1px solid var(--dm-border-2);
}

.create-modal-title {
  display: flex;
  gap: 16px;
  align-items: flex-start;
  padding-right: 24px;
}

.create-modal-title__icon {
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
  width: 42px;
  height: 42px;
  border-radius: 0.08rem;
  background: var(--dm-info-bg);
  color: var(--dm-link);
  font-size: 0.2rem;
}

.create-modal-title strong,
.create-modal-title span {
  display: block;
}

.create-modal-title strong {
  color: var(--dm-text);
  font-size: 0.22rem;
  line-height: 1.4;
}

.create-modal-title span {
  margin-top: 4px;
  color: var(--dm-text-3);
  font-size: 0.13rem;
  font-weight: 400;
  line-height: 1.5;
}

.create-annotation-type-form :deep(.ant-form-item) {
  margin-bottom: 20px;
}

.create-annotation-type-form :deep(.ant-form-item-label > label) {
  font-weight: 600;
}

/* 窄屏压缩弹窗内边距，为表单字段保留可用宽度。 */
@media (max-width: 720px) {
  :global(.create-annotation-type-modal .ant-modal-header),
  :global(.create-annotation-type-modal .ant-modal-body),
  :global(.create-annotation-type-modal .ant-modal-footer) {
    padding-right: 20px;
    padding-left: 20px;
  }
}
</style>
