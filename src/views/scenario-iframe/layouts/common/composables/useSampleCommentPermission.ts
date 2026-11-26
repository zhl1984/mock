import { computed, onBeforeUnmount, ref, shallowRef, watch } from "vue";
import { message } from "ant-design-vue";
import { i18n } from "@/locales";
import { scenarioIframeApi } from "@/views/scenario-iframe/api";
import type { ScenarioRegisterMessageHandler } from "../../../type";

const REWORK_REVIEW_STATUS = "REWORK_REVIEW";
const SAMPLE_STATUS_CHANGE = "SAMPLE_STATUS_CHANGE";
type SampleStatus = { itemId: string | number; itemStatus?: string };
type SampleRoute = {
  params: Record<string, unknown>;
  query: Record<string, unknown>;
};

/** 路由数组参数按第一项读取，数字/字符串身份统一后再比较。 */
function routeId(value: unknown): string {
  const first = Array.isArray(value) ? value[0] : value;
  return typeof first === "string" || typeof first === "number"
    ? String(first)
    : "";
}

/** 2D 质检按当前样本状态限制批注，其他入口保持原权限。 */
export function useSampleCommentPermission(
  route: SampleRoute,
  registerMessageHandler?: ScenarioRegisterMessageHandler,
) {
  const samples = shallowRef<SampleStatus[]>([]);
  const loading = ref(false);
  let serial = 0;
  const applies = computed(
    () =>
      routeId(route.params.scenarioType) === "2d" &&
      route.query.taskMode === "QUALITY",
  );
  const canComment = computed(() => {
    if (!applies.value) return true;
    const sample = samples.value.find(
      (item) => String(item.itemId) === routeId(route.params.itemId),
    );
    // 宿主显式进入当前样本的批注编辑态后，仍要求样本已加载且路由允许编辑。
    const editingReviewedComments =
      route.query.reviewCommentEdit === "1" && route.query.itemMode === "1";
    return (
      !loading.value &&
      !!sample &&
      (editingReviewedComments || sample.itemStatus !== REWORK_REVIEW_STATUS)
    );
  });

  watch(
    () => [applies.value, routeId(route.params.taskId)],
    async () => {
      const current = ++serial;
      samples.value = [];
      loading.value = false;
      if (!applies.value) return;
      loading.value = true;
      try {
        const task = await scenarioIframeApi.getTaskInfo(
          routeId(route.params.taskId),
        );
        // 切任务后的迟到响应不能改变当前权限。
        if (current === serial) samples.value = task.samples;
      } catch (error) {
        if (current === serial)
          message.error(
            error instanceof Error
              ? error.message
              : i18n.global.t("scenarioQuality.sampleUnavailable"),
          );
      } finally {
        if (current === serial) loading.value = false;
      }
    },
    { immediate: true },
  );

  const unregister =
    routeId(route.params.scenarioType) === "2d"
      ? registerMessageHandler?.((event) => {
          if (!applies.value) return;
          if (
            event.source !== "scenario" ||
            event.type !== SAMPLE_STATUS_CHANGE
          )
            return;
          const payload = event.payload;
          if (!payload || typeof payload !== "object" || Array.isArray(payload))
            return;
          const status = payload as Record<string, unknown>;
          // 只接收当前任务、当前样本的驳回确认，不推测其他业务状态。
          if (
            routeId(status.taskId) !== routeId(route.params.taskId) ||
            routeId(status.itemId) !== routeId(route.params.itemId) ||
            status.itemStatus !== REWORK_REVIEW_STATUS
          )
            return;
          // 使已发出的任务查询失效，防止旧响应重新打开批注权限。
          serial += 1;
          loading.value = false;
          const itemId = routeId(status.itemId);
          samples.value = [
            ...samples.value.filter((item) => String(item.itemId) !== itemId),
            { itemId, itemStatus: REWORK_REVIEW_STATUS },
          ];
        })
      : undefined;
  onBeforeUnmount(() => {
    serial += 1;
    unregister?.();
  });
  return { canComment };
}
