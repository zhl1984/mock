<script setup lang="ts">
import { inject, onMounted } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
import LabelTemplateCreateModal from "../components/LabelTemplateCreateModal.vue";
import {
  createLabelTemplateMock,
  type CreateLabelTemplateMockInput,
} from "../mock-data";

const { t } = useI18n();
const router = useRouter();
const setLayoutPath = inject(MAIN_LAYOUT_BREADCRUMB);

// 主布局承载导航，内容区仅展示表单；首级面包屑可返回列表。
onMounted(() => {
  setLayoutPath?.(() => [
    { path: "/label-management", title: t("navigation.menus.labelManagement") },
    {
      path: "/label-management/create",
      title: t("labelManagement.templateCreate.title"),
    },
  ]);
});

/** 创建成功或取消后返回列表，重新挂载时读取持久化模板。 */
function handleBack(): void {
  void router.push({ name: "label-management" });
}

/** 仅在表单校验通过后写入已有 Mock，不改变创建字段及存储协议。 */
async function handleCreated(
  input: CreateLabelTemplateMockInput,
): Promise<void> {
  await createLabelTemplateMock(input);
}
</script>

<template>
  <LabelTemplateCreateModal
    page
    :open="true"
    :persist="handleCreated"
    @update:open="handleBack"
  />
</template>
