<script setup lang="ts">
import { computed, inject, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import { message } from "ant-design-vue";

import {
  createQualityPlanApi,
  getQualityPlanDetailApi,
  getQualityPlanErrorMessage,
  updateQualityPlanApi,
  type QualityPlan,
  type QualityPlanInput,
} from "@/api/quality-plan";
import {
  MAIN_LAYOUT_BREADCRUMB,
  type MainLayoutBreadcrumbSetter,
} from "@/constants/inject";
import { useQualityPlanStore } from "@/stores/quality-plan";
import QualityPlanEditor from "@/views/quality-plan/components/QualityPlanEditor.vue";

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const qualityPlanStore = useQualityPlanStore();
const setLayoutPath = inject<MainLayoutBreadcrumbSetter>(
  MAIN_LAYOUT_BREADCRUMB,
);
const detailLoading = ref(false);
const submitting = ref(false);
const plan = ref<QualityPlan | null>(null);
const isEdit = computed(() => route.name === "quality-plan-edit");
const isView = computed(() => route.name === "quality-plan-view");
const planId = computed(() => Number(route.params.id));
const editorMode = computed(() =>
  isView.value ? "view" : isEdit.value ? "edit" : "create",
);

/** 返回质检方案列表。 */
function handleCancel(): void {
  if (!submitting.value) void router.push({ name: "quality-plan" });
}

/** 刷新共享方案集合；刷新失败不回滚已完成的写操作。 */
async function refreshQualityPlanStore(): Promise<void> {
  try {
    await qualityPlanStore.refresh();
  } catch (error) {
    message.error(
      getQualityPlanErrorMessage(
        error,
        t("qualityPlan.loadFailed.description"),
      ),
    );
  }
}

/** 按页面模式创建或更新方案，成功后刷新共享数据并返回列表。 */
async function handleSubmit(input: QualityPlanInput): Promise<void> {
  // 查看模式仅展示详情，即使收到异常提交事件也不允许写入。
  if (isView.value || submitting.value) return;
  submitting.value = true;
  try {
    if (isEdit.value) {
      // 编辑页只允许有效正整数 ID 发起更新，避免错误路由写入未知记录。
      if (!Number.isInteger(planId.value) || planId.value <= 0 || !plan.value) {
        throw new Error(t("qualityPlan.feedback.detailFailed"));
      }
      await updateQualityPlanApi(planId.value, plan.value.versionId, input);
      message.success(t("qualityPlan.feedback.updateSuccess"));
    } else {
      await createQualityPlanApi(input);
      message.success(t("qualityPlan.feedback.createSuccess"));
    }
    await refreshQualityPlanStore();
    await router.push({ name: "quality-plan" });
  } catch (error) {
    message.error(
      getQualityPlanErrorMessage(error, t("qualityPlan.feedback.submitFailed")),
    );
  } finally {
    submitting.value = false;
  }
}

/** 初始化二级页面面包屑，并在查看或编辑模式加载详情。 */
onMounted(async () => {
  const pageTitle = t(
    isView.value
      ? "navigation.pages.qualityPlanView"
      : isEdit.value
        ? "navigation.pages.qualityPlanEdit"
        : "navigation.pages.qualityPlanCreate",
  );
  setLayoutPath?.(() => [
    {
      path: "/quality-plan",
      title: t("navigation.menus.qualityPlan"),
    },
    { path: route.fullPath, title: pageTitle },
  ]);

  if (!isEdit.value && !isView.value) return;
  // 无效路由参数不请求接口，直接提示并返回列表。
  if (!Number.isInteger(planId.value) || planId.value <= 0) {
    message.error(t("qualityPlan.feedback.detailFailed"));
    await router.replace({ name: "quality-plan" });
    return;
  }

  detailLoading.value = true;
  try {
    plan.value = await getQualityPlanDetailApi(planId.value);
  } catch (error) {
    message.error(
      getQualityPlanErrorMessage(error, t("qualityPlan.feedback.detailFailed")),
    );
    await router.replace({ name: "quality-plan" });
  } finally {
    detailLoading.value = false;
  }
});
</script>

<template>
  <main class="quality-plan-form-page">
    <QualityPlanEditor
      :mode="editorMode"
      :plan="plan"
      :detail-loading="detailLoading"
      :submitting="submitting"
      @cancel="handleCancel"
      @submit="handleSubmit"
    />
  </main>
</template>

<style scoped lang="less">
.quality-plan-form-page {
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
}
</style>
