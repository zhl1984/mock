<script setup lang="ts">
import { computed, inject, onMounted, reactive, ref } from "vue";
import type { FormInstance } from "ant-design-vue";
import { message } from "ant-design-vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import {
  createAnnotationTypeApi,
  getAnnotationDesignerListApi,
  updateAnnotationTypeApi,
  type AnnotationDesigner,
} from "@/api/development-config";
import { useAnnotationTypeStore } from "@/stores/annotation-type";
import {
  MAIN_LAYOUT_BREADCRUMB,
  type MainLayoutBreadcrumbSetter,
} from "@/constants/inject";

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const store = useAnnotationTypeStore();
const setLayoutPath = inject<MainLayoutBreadcrumbSetter>(
  MAIN_LAYOUT_BREADCRUMB,
);
const formRef = ref<FormInstance>();
const designers = ref<AnnotationDesigner[]>([]);
const submitting = ref(false);
const loading = ref(false);
const isEdit = computed(() => route.name === "annotation-type-edit");
const form = reactive<{
  name: string;
  designer?: number;
  dataType?: string;
  description: string;
}>({ name: "", description: "" });
const designerOptions = computed(() =>
  designers.value.map((item) => ({
    label: item.designerName,
    value: item.designerId,
  })),
);
const dataTypeOptions = computed(() => {
  const formats =
    designers.value.find((item) => item.designerId === form.designer)
      ?.inputFormats ?? "";
  return formats
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean)
    .map((value) => ({ label: value, value }));
});

/** 返回开发配置列表，提交期间禁止重复返回。 */
function handleCancel(): void {
  if (!submitting.value) void router.push({ name: "development-config" });
}
/** 加载设计器和编辑详情，保证编辑页只使用接口最新数据。 */
async function loadPage(): Promise<void> {
  loading.value = true;
  try {
    designers.value = await getAnnotationDesignerListApi({ status: "ENABLED" });
    if (isEdit.value) {
      await store.initialize();
      const detail = store.annotationTypes.find(
        (item) => item.annotationTypeId === Number(route.params.id),
      );
      if (!detail)
        throw new Error(
          t("developmentConfig.annotationType.feedback.operationFailed"),
        );
      Object.assign(form, {
        name: detail.annotationTypeName,
        designer: detail.designerId,
        dataType: detail.dataFormat,
        description: detail.annotationTypeDesc ?? "",
      });
    }
  } catch (error: unknown) {
    message.error(
      error instanceof Error
        ? error.message
        : t("developmentConfig.annotationType.feedback.operationFailed"),
    );
  } finally {
    loading.value = false;
  }
}
/** 校验并提交标注类型，成功后刷新共享集合再返回列表。 */
async function handleSubmit(): Promise<void> {
  if (submitting.value) return;
  await formRef.value?.validate();
  if (!form.designer || !form.dataType) return;
  submitting.value = true;
  try {
    const input = {
      annotationTypeName: form.name,
      annotationTypeDesc: form.description || undefined,
      designerId: form.designer,
      dataFormat: form.dataType,
    };
    if (isEdit.value)
      await updateAnnotationTypeApi(Number(route.params.id), input);
    else await createAnnotationTypeApi(input);
    await store.refresh();
    message.success(
      t(
        `developmentConfig.annotationType.feedback.${isEdit.value ? "updated" : "created"}`,
      ),
    );
    await router.push({ name: "development-config" });
  } catch (error: unknown) {
    message.error(
      error instanceof Error
        ? error.message
        : t("developmentConfig.annotationType.feedback.operationFailed"),
    );
  } finally {
    submitting.value = false;
  }
}
onMounted(() => {
  setLayoutPath?.(() => [
    {
      path: "/development-config",
      title: t("navigation.menus.developmentConfig"),
    },
    {
      path: route.fullPath,
      title: t(
        isEdit.value
          ? "developmentConfig.annotationType.editModal.title"
          : "developmentConfig.annotationType.createModal.title",
      ),
    },
  ]);
  void loadPage();
});
</script>
<template>
  <main class="annotation-type-form-page">
    <section class="atf-panel secondary-form-page">
      <div class="atf-scroll secondary-form-body">
        <a-spin :spinning="loading"
          ><a-form
            ref="formRef"
            :model="form"
            class="atf-form"
            layout="vertical"
            size="middle"
            ><a-form-item
              name="name"
              :label="t('developmentConfig.annotationType.createModal.name')"
              :rules="[
                {
                  required: true,
                  message: t(
                    'developmentConfig.annotationType.createModal.requiredName',
                  ),
                },
              ]"
              ><a-input
                v-model:value="form.name"
                :disabled="submitting"
                size="middle" /></a-form-item
            ><a-form-item
              name="designer"
              :label="
                t('developmentConfig.annotationType.createModal.designer')
              "
              :rules="[
                {
                  required: true,
                  message: t(
                    'developmentConfig.annotationType.createModal.requiredDesigner',
                  ),
                },
              ]"
              ><a-select
                v-model:value="form.designer"
                :options="designerOptions"
                :disabled="submitting"
                size="middle"
                @change="form.dataType = undefined" /></a-form-item
            ><a-form-item
              name="dataType"
              :label="
                t('developmentConfig.annotationType.createModal.dataType')
              "
              :rules="[
                {
                  required: true,
                  message: t(
                    'developmentConfig.annotationType.createModal.requiredDataType',
                  ),
                },
              ]"
              ><a-select
                v-model:value="form.dataType"
                :options="dataTypeOptions"
                :disabled="!form.designer || submitting"
                size="middle" /></a-form-item
            ><a-form-item
              :label="
                t(
                  'developmentConfig.annotationType.createModal.descriptionLabel',
                )
              "
              ><a-textarea
                v-model:value="form.description"
                :disabled="submitting"
                :rows="4" /></a-form-item></a-form
        ></a-spin>
      </div>
      <footer class="atf-footer secondary-form-footer">
        <a-button
          type="primary"
          size="large"
          :loading="submitting"
          @click="handleSubmit"
          >{{
            t("developmentConfig.annotationType.createModal.save")
          }}</a-button
        >
        <a-button size="large" :disabled="submitting" @click="handleCancel">{{
          t("developmentConfig.annotationType.createModal.cancel")
        }}</a-button>
      </footer>
    </section>
  </main>
</template>
<style scoped lang="less">
.annotation-type-form-page {
  width: 100%;
  height: 100%;
  min-height: 0;
}
.atf-panel {
  display: flex;
  width: 100%;
  height: 100%;
  flex-direction: column;
  overflow: hidden;
  border-radius: 8px;
  background: var(--dm-bg-container);
}
.atf-scroll {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 24px;
}
.atf-form {
  width: min(66.66%, 720px);
}
.atf-footer {
  display: flex;
  gap: 12px;
  padding: 18px 24px;
  border-top: 1px solid var(--dm-border-2);
  background: var(--dm-bg-container);
}
@media (max-width: 900px) {
  .atf-form {
    width: min(100%, 720px);
  }
}
</style>
