<script setup lang="ts">
import { inject, onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import { message } from "ant-design-vue";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
import QualityPlanModal from "../components/QualityPlanModal.vue";
import {
  createQualityPlanApi,
  getQualityPlanErrorMessage,
  type QualityPlanInput,
} from "@/api/quality-plan";
import { useQualityPlanStore } from "@/stores/quality-plan";

const router = useRouter();
const { t } = useI18n();
const setLayoutPath = inject(MAIN_LAYOUT_BREADCRUMB);

// 独立新建页沿用列表权限，面包屑提供返回列表入口。
onMounted(() => {
  setLayoutPath?.(() => [
    { path: "/quality-plan", title: t("navigation.menus.qualityPlan") },
    { path: "/quality-plan/create", title: t("qualityPlan.actions.create") },
  ]);
});

/** 取消或创建成功后返回列表，由列表重新挂载加载数据。 */
function handleBack(): void {
  void router.push({ name: "quality-plan" });
}

const submitting = ref(false);
const qualityPlanStore = useQualityPlanStore();

/** 沿用既有保存接口，失败时保留表单，成功后刷新共享方案集合。 */
async function handleSubmit(input: QualityPlanInput): Promise<void> {
  if (submitting.value) return;
  submitting.value = true;
  try {
    await createQualityPlanApi(input);
  } catch (error) {
    message.error(
      getQualityPlanErrorMessage(error, t("qualityPlan.feedback.submitFailed")),
    );
    submitting.value = false;
    return;
  }
  message.success(t("qualityPlan.feedback.createSuccess"));
  handleBack();
  try {
    await qualityPlanStore.refresh();
  } catch (error) {
    message.error(
      getQualityPlanErrorMessage(
        error,
        t("qualityPlan.loadFailed.description"),
      ),
    );
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <QualityPlanModal
    page
    :open="true"
    mode="create"
    :plan="null"
    :detail-loading="false"
    :submitting="submitting"
    @update:open="handleBack"
    @submit="handleSubmit"
  />
</template>
