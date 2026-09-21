<script setup lang="ts">
import { computed, inject, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import { message } from "ant-design-vue";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
import QualityPlanModal from "../components/QualityPlanModal.vue";
import {
  getQualityPlanDetailApi,
  updateQualityPlanApi,
  getQualityPlanErrorMessage,
  type QualityPlan,
  type QualityPlanInput,
} from "@/api/quality-plan";
import { useQualityPlanStore } from "@/stores/quality-plan";

const route = useRoute();
const router = useRouter();
const { t } = useI18n();
const setLayoutPath = inject(MAIN_LAYOUT_BREADCRUMB);
const isReadonly = computed(() => route.name === "quality-plan-detail");
const plan = ref<QualityPlan | null>(null);
const loading = ref(true);
const loadError = ref("");
const submitting = ref(false);

/** 详情和编辑共用页面；切换记录或模式时重新加载，忽略过期响应。 */
watch(
  () => route.fullPath,
  async (_path, _previous, onCleanup) => {
    let active = true;
    onCleanup(() => {
      active = false;
    });
    loading.value = true;
    loadError.value = "";
    plan.value = null;
    setLayoutPath?.(() => [
      { path: "/quality-plan", title: t("navigation.menus.qualityPlan") },
      {
        path: route.fullPath,
        title: t(
          isReadonly.value
            ? "qualityPlan.modal.viewTitle"
            : "qualityPlan.modal.editTitle",
        ),
      },
    ]);
    try {
      const id = Number(route.params.id);
      // 地址栏参数无效时直接展示失败态，避免请求不存在的记录。
      if (!Number.isInteger(id) || id <= 0)
        throw new Error(t("qualityPlan.feedback.detailFailed"));
      const detail = await getQualityPlanDetailApi(id);

      if (active) plan.value = detail;
    } catch (error) {
      if (active)
        loadError.value =
          error instanceof Error
            ? error.message
            : t("qualityPlan.feedback.detailFailed");
    } finally {
      if (active) loading.value = false;
    }
  },
  { immediate: true },
);

/** 查看返回、取消编辑或保存成功后回到原列表。 */
function handleBack(): void {
  void router.push({ name: "quality-plan" });
}

const qualityPlanStore = useQualityPlanStore();

/** 沿用原编辑保存与共享集合刷新，失败时保留用户输入。 */
async function handleSubmit(input: QualityPlanInput): Promise<void> {
  if (!plan.value || isReadonly.value || submitting.value) return;
  submitting.value = true;
  try {
    await updateQualityPlanApi(plan.value.id, input);
  } catch (error) {
    message.error(
      getQualityPlanErrorMessage(error, t("qualityPlan.feedback.submitFailed")),
    );
    submitting.value = false;
    return;
  }
  message.success(t("qualityPlan.feedback.updateSuccess"));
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
  <main class="management-detail-page">
    <a-spin v-if="loading" />
    <a-result v-else-if="loadError" status="error" :title="loadError">
      <template #extra>
        <a-button @click="handleBack">{{
          t("qualityPlan.actions.close")
        }}</a-button>
      </template>
    </a-result>
    <QualityPlanModal
      v-else
      page
      :open="true"
      :plan="plan"
      :mode="isReadonly ? 'view' : 'edit'"
      :detail-loading="false"
      :submitting="submitting"
      @update:open="handleBack"
      @submit="handleSubmit"
    />
  </main>
</template>

<style scoped lang="less">
.management-detail-page {
  height: 100%;
}
</style>
