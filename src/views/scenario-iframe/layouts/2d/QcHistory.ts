import {
  defineAsyncComponent,
  defineComponent,
  h,
  onMounted,
  shallowRef,
} from "vue";
import { useI18n } from "vue-i18n";
import { useRoute } from "vue-router";
import { message } from "ant-design-vue";

import { scenarioIframeApi } from "@/views/scenario-iframe/api";

import type { QualityHistoryItem } from "../../templates/qualityComment";
import { toQualityHistoryItems } from "./data";

/** 公共历史布局按需加载，2D 适配层注入真实质检记录。 */
const CommonQcHistory = defineAsyncComponent(
  () => import("../common/QcHistory.vue"),
);

/** 从路由参数中提取单值 ID，数组参数只采用第一项。 */
function getRouteId(value: unknown): string {
  if (Array.isArray(value)) return String(value[0] ?? "");
  return typeof value === "string" ? value : "";
}

/** 2D 质检历史适配组件：读取当前质检任务记录并转换为模板模型。 */
export const TwoDQcHistory = defineComponent({
  name: "TwoDQcHistory",
  inheritAttrs: false,
  setup(_, { attrs }) {
    const route = useRoute();
    const { t } = useI18n();
    const items = shallowRef<QualityHistoryItem[]>([]);

    /** 读取首批质检记录；页面当前无分页控件，因此一次请求最多 100 条。 */
    async function loadData() {
      const taskId = getRouteId(route.params.taskId);
      if (!taskId) return;
      try {
        const result = await scenarioIframeApi.getQualityRecords(taskId, {
          pageNo: 1,
          pageSize: 100,
        });
        items.value = toQualityHistoryItems(result.list, t);
      } catch (error) {
        items.value = [];
        message.error(
          error instanceof Error
            ? error.message
            : t("scenarioIframeLayout.loadFailed"),
        );
      }
    }

    onMounted(() => void loadData());
    return () =>
      h(CommonQcHistory, {
        ...attrs,
        items: items.value,
        // 2D 审核批注按同一批审核合并成卡片，其他工作台接入时可自行决定。
        groupByReview: true,
        titleKey: "scenarioIframeLayout.reviewComments",
      });
  },
});
