import {
  defineComponent,
  h,
  onBeforeUnmount,
  onMounted,
  shallowRef,
} from "vue";
import { useI18n } from "vue-i18n";
import { useRoute } from "vue-router";
import { message } from "ant-design-vue";

import { scenarioIframeApi } from "@/views/scenario-iframe/api";

import type {
  QualityHistoryItem,
  QualityHistoryRecord,
} from "../../templates/qualityComment";
import type { ScenarioRegisterMessageHandler } from "../../type";
import CommonQcHistory from "../common/QcHistory.vue";
import { toQualityHistoryItems } from "../2d/data";

/** 宿主要求历史列表重读记录：样本批注保存成功或重新显示已创建的 iframe 时发送。 */
const QUALITY_HISTORY_REFRESH = "QUALITY_HISTORY_REFRESH";

/** 从路由参数中提取单值 ID，数组参数只采用第一项。 */
function getRouteId(value: unknown): string {
  if (Array.isArray(value)) return String(value[0] ?? "");
  return typeof value === "string" ? value : "";
}

/**
 * 历史点击对应的画布标注。
 * 样本记录和已删除对象只取消选中；对象记录沿用记录上的标注 ID。
 */
export function annotationIdFromHistoryRecord(
  record: QualityHistoryRecord,
): string | null {
  if (record.target.scope !== "OBJECT" || record.objectExists === false) {
    return null;
  }
  return record.annotationId || null;
}

/** 医疗质检历史适配组件：读取当前质检任务记录，并把列表选择交回宿主定位。 */
export const HealthQcHistory = defineComponent({
  name: "HealthQcHistory",
  inheritAttrs: false,
  emits: ["annotation-activate"],
  setup(_, { attrs, emit }) {
    const route = useRoute();
    const { t } = useI18n();
    const items = shallowRef<QualityHistoryItem[]>([]);
    const initialLoading = shallowRef(true);
    const registerMessageHandler = attrs.registerMessageHandler as
      | ScenarioRegisterMessageHandler
      | undefined;

    /** 读取首批质检记录；页面当前无分页控件，因此一次请求最多 100 条。 */
    async function loadData() {
      const taskId = getRouteId(route.params.taskId);
      if (!taskId) {
        initialLoading.value = false;
        return;
      }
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
      } finally {
        initialLoading.value = false;
      }
    }

    /** 面板内再次点击历史入口时重读记录，与宿主要求刷新共用同一加载方法。 */
    function handleRefresh() {
      void loadData();
    }

    /** 对象记录定位对应框；样本记录清空激活，不跳帧。 */
    function handleSelect(record: QualityHistoryRecord) {
      emit("annotation-activate", {
        annotationId: annotationIdFromHistoryRecord(record),
      });
    }

    // 宿主复用已创建的 iframe 时只切换显隐，必须按消息重新读取，避免展示旧记录。
    const unregisterRefresh = registerMessageHandler?.((incoming) => {
      if (
        incoming.source !== "scenario" ||
        incoming.type !== QUALITY_HISTORY_REFRESH
      )
        return;
      void loadData();
    });

    onMounted(() => void loadData());
    onBeforeUnmount(() => unregisterRefresh?.());
    return () =>
      h(CommonQcHistory, {
        ...attrs,
        // 公共面板统一展示加载态，适配层只维护本次查询是否结束。
        loading: initialLoading.value,
        items: items.value,
        groupByReview: true,
        titleKey: "scenarioIframeLayout.reviewComments",
        showSampleComment: true,
        onRefresh: handleRefresh,
        onSelect: handleSelect,
      });
  },
});
