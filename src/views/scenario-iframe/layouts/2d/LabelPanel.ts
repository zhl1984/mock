import {
  defineAsyncComponent,
  defineComponent,
  h,
  onMounted,
  ref,
  shallowRef,
} from "vue";
import { useI18n } from "vue-i18n";
import { useRoute } from "vue-router";
import { message } from "ant-design-vue";

import type { DynamicFormField } from "@/dynamic-form/types";
import { scenarioIframeApi } from "@/views/scenario-iframe/api";

import type {
  ScenarioLabelPanelLabel,
  ScenarioLabelPanelObject,
} from "../../type";
import {
  toGlobalLabelPanelObjects,
  toLabelPanelLabels,
  toLabelSchemas,
} from "./data";

/** 公共标签面板按需加载，2D 适配层只负责加载和转换真实业务数据。 */
const CommonLabelPanel = defineAsyncComponent(
  () => import("../common/LabelPanel.vue"),
);

/** 从路由参数中提取单值 ID，数组参数只采用第一项。 */
function getRouteId(value: unknown): string {
  if (Array.isArray(value)) return String(value[0] ?? "");
  return typeof value === "string" ? value : "";
}

/** 2D 标签面板适配组件：加载真实标签配置并消费宿主同步的标注对象。 */
export const TwoDLabelPanel = defineComponent({
  name: "TwoDLabelPanel",
  // 适配层自行透传 attrs，关闭自动继承避免事件监听被重复绑定。
  inheritAttrs: false,
  setup(_, { attrs }) {
    const route = useRoute();
    const { t } = useI18n();
    const labels = shallowRef<ScenarioLabelPanelLabel[]>([]);
    const globalObjects = shallowRef<ScenarioLabelPanelObject[]>([]);
    const schemasByLabel = shallowRef<Record<number, DynamicFormField[]>>({});
    const loaded = ref(false);

    /** 只读取标签配置；标注对象由宿主已有查询通过 ANNOTATIONS_SYNC 下发。 */
    async function loadData() {
      const taskId = getRouteId(route.params.taskId);
      if (!taskId) return;
      try {
        const config = await scenarioIframeApi.getLabelConfig(taskId);
        labels.value = toLabelPanelLabels(
          config,
          t("scenarioIframeLayout.globalLabels"),
        );
        globalObjects.value = toGlobalLabelPanelObjects(config);
        schemasByLabel.value = toLabelSchemas(config);
      } catch (error) {
        labels.value = [];
        globalObjects.value = [];
        schemasByLabel.value = {};
        message.error(
          error instanceof Error
            ? error.message
            : t("scenarioIframeLayout.loadFailed"),
        );
      } finally {
        // 子面板挂载后会发送 LABEL_PANEL_READY，此时标签配置已结束加载。
        loaded.value = true;
      }
    }

    onMounted(() => void loadData());
    return () => {
      if (!loaded.value) return h("div");
      return h(CommonLabelPanel, {
        ...attrs,
        labels: labels.value,
        objects: globalObjects.value,
        schemasByLabel: schemasByLabel.value,
      });
    };
  },
});
