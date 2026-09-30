<script setup lang="ts">
import { ref, watch } from "vue";
import {
  onBeforeRouteLeave,
  onBeforeRouteUpdate,
  useRoute,
  useRouter,
} from "vue-router";
import { useI18n } from "vue-i18n";
import { message } from "ant-design-vue";
import {
  createQualityPlanApi,
  getQualityPlanDetailApi,
  getQualityPlanErrorMessage,
  updateQualityPlanApi,
  type QualityPlan,
  type QualityPlanInput,
} from "@/api/quality-plan";
import QualityPlanForm from "../components/QualityPlanForm.vue";

const props = defineProps<{ mode: "create" | "view" | "edit" }>();
const emit = defineEmits<{ saved: [mode: "create" | "edit"] }>();
const route = useRoute();
const router = useRouter();
const { t } = useI18n();
const plan = ref<QualityPlan | null>(null);
const detailLoading = ref(false);
const submitting = ref(false);

/** 返回明确的列表地址，直达子页时也不会误退到其他业务页面。 */
function returnToPlans(): void {
  void router.replace({ name: "quality-plan" });
}

/** 路由复用时重新取详情；切换模式、ID 或卸载后丢弃上一轮响应。 */
watch(
  () => [props.mode, route.params.id] as const,
  async ([mode, rawId], _previous, onCleanup) => {
    let active = true;
    onCleanup(() => {
      active = false;
    });
    plan.value = null;
    detailLoading.value = mode !== "create";
    // 新建始终从默认草稿开始，不借用上一条方案的详情。
    if (mode === "create") return;

    const id =
      typeof rawId === "string" && /^\d+$/.test(rawId) ? Number(rawId) : NaN;
    try {
      // 非法地址不能发送详情请求，更不能降级为创建方案。
      if (!Number.isSafeInteger(id) || id <= 0) {
        throw new Error(t("qualityPlan.feedback.detailFailed"));
      }
      const detail = await getQualityPlanDetailApi(id);
      if (active) plan.value = detail;
    } catch (error) {
      if (!active) return;
      message.error(
        getQualityPlanErrorMessage(
          error,
          t("qualityPlan.feedback.detailFailed"),
        ),
      );
      returnToPlans();
    } finally {
      if (active) detailLoading.value = false;
    }
  },
  { immediate: true },
);

/** 提交完成前阻止路由切换，与原弹窗提交期间禁止关闭的规则一致。 */
onBeforeRouteLeave(() => !submitting.value);
onBeforeRouteUpdate(() => !submitting.value);

/** 取消只负责导航，列表实例保留查询条件且不触发保存刷新。 */
function handleCancel(): void {
  if (!submitting.value) returnToPlans();
}

/** 使用原业务 API 保存，成功事件交由父列表统一处理分页和缓存刷新。 */
async function handleSubmit(input: QualityPlanInput): Promise<void> {
  if (submitting.value || detailLoading.value || props.mode === "view") return;
  const mode = props.mode;
  const id = plan.value?.id;
  // 编辑必须已取得详情，避免加载失败或时序切换时误调创建接口。
  if (mode === "edit" && !id) return;
  submitting.value = true;
  let saved = false;
  try {
    if (mode === "edit" && id) {
      await updateQualityPlanApi(id, input);
      message.success(t("qualityPlan.feedback.updateSuccess"));
    } else {
      await createQualityPlanApi(input);
      message.success(t("qualityPlan.feedback.createSuccess"));
    }
    emit("saved", mode);
    saved = true;
  } catch (error) {
    // 不替换详情或重置子表单，用户可以保留原输入继续修正。
    message.error(
      getQualityPlanErrorMessage(error, t("qualityPlan.feedback.submitFailed")),
    );
  } finally {
    submitting.value = false;
  }
  // 解除提交锁后再导航，避免自身路由守卫拦截成功返回。
  if (saved) returnToPlans();
}
</script>

<template>
  <QualityPlanForm
    :mode="mode"
    :plan="plan"
    :detail-loading="detailLoading"
    :submitting="submitting"
    @cancel="handleCancel"
    @submit="handleSubmit"
  />
</template>
