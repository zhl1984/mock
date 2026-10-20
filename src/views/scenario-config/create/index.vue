<script setup lang="ts">
import { computed, inject, reactive, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import { message, type FormInstance } from "ant-design-vue";
import {
  createScenarioDesignApi,
  type ScenarioDesignInput,
} from "@/api/scenario-design";
import {
  MAIN_LAYOUT_BREADCRUMB,
  type MainLayoutBreadcrumbSetter,
} from "@/constants/inject";

const { t } = useI18n();
const router = useRouter();
const scenarioStore = useScenarioStore();
const setLayoutPath = inject<MainLayoutBreadcrumbSetter>(
  MAIN_LAYOUT_BREADCRUMB,
);
setLayoutPath?.(() => [
  { path: "/scenario-config", title: t("navigation.menus.scenarioConfig") },
  {
    path: "/scenario-config/create",
    title: t("scenarioConfig.actions.create"),
  },
]);

const formRef = ref<FormInstance>();
const draft = reactive<ScenarioDesignInput>({ name: "", description: "" });
const submitting = ref(false);
const rules = computed(() => ({
  name: [
    {
      required: true,
      whitespace: true,
      message: t("scenarioConfig.modal.validation.name"),
    },
  ],
}));

/** 返回列表，取消时不写入当前草稿。 */
function handleBack(): void {
  void router.push({ name: "scenario-config" });
}

/** 仅提交名称与描述，校验失败保留表单，成功后返回列表加载新记录。 */
async function handleSubmit(): Promise<void> {
  if (submitting.value) return;
  submitting.value = true;
  try {
    await formRef.value?.validate();
  } catch {
    // 字段错误由 Ant Design 表单展示，不触发创建请求。
    submitting.value = false;
    return;
  }
  try {
    await createScenarioDesignApi({ ...draft });
    message.success(t("scenarioConfig.feedback.saved"));
    handleBack();
  } catch {
    message.error(t("scenarioConfig.feedback.saveFailed"));
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <DmAppFormPageShell class="scenario-create-page">
    <a-form
      ref="formRef"
      :model="draft"
      :rules="rules"
      class="app-form-page-form"
      layout="vertical"
      autocomplete="off"
    >
      <a-form-item name="name" :label="t('scenarioConfig.table.name')">
        <a-input v-model:value="draft.name" />
      </a-form-item>
      <a-form-item
        name="description"
        :label="t('scenarioConfig.table.description')"
      >
        <a-textarea
          v-model:value="draft.description"
          :rows="1"
          class="app-description-textarea"
        />
      </a-form-item>
    </a-form>
    <template #actions>
      <a-button type="primary" :loading="submitting" @click="handleSubmit">{{
        t("common.confirmAction")
      }}</a-button>
      <a-button :disabled="submitting" @click="handleBack">{{
        t("common.cancel")
      }}</a-button>
    </template>
  </DmAppFormPageShell>
</template>
